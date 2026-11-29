// Vercel-hosted, server-only Flutterwave checkout and payment verification.
// Flutterwave v3 uses FLW_SECRET_KEY; FLW_CLIENT_ID is not required for hosted checkout.
import { randomUUID, timingSafeEqual, randomBytes, createHash } from 'node:crypto';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { identify } from '../_lib/auth.js';
import { bodyOf, limited, reply } from '../_lib/http.js';
const currency = () => String(process.env.PREMIUM_CURRENCY || 'USD').toUpperCase();
const unitAmount = (unit) => Number(unit === 'week' ? process.env.PREMIUM_WEEKLY_AMOUNT ?? 2 : process.env.PREMIUM_MONTHLY_AMOUNT ?? 5);
const unitDays = (unit) => unit === 'week' ? 7 : 30;
const duration = (unit, count) => unitDays(unit) * count;
const account = () => { const s = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_JSON || ''; if (!s) return null; try { return JSON.parse(s); } catch { try { return JSON.parse(Buffer.from(s, 'base64').toString('utf8')); } catch { return null; } } };
function validAccount() { const sa=account(); return !!sa && typeof sa.project_id==='string' && typeof sa.client_email==='string' && typeof sa.private_key==='string' && sa.private_key.includes('PRIVATE KEY'); }
function admin() { if (getApps().length) return getApps()[0]; const sa = account(); if (!validAccount()) throw new Error('Firebase Admin service account is missing or invalid. Add FIREBASE_SERVICE_ACCOUNT to Vercel.'); return initializeApp({ credential: cert(sa), projectId: sa.project_id || process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID }); }
const db = () => getFirestore(admin());
function appOrigin() { const v = String(process.env.APP_ORIGIN || '').replace(/\/$/, ''); try { const u = new URL(v); return u.protocol === 'https:' && u.origin === v ? v : ''; } catch { return ''; } }
function missing() { const m=[]; if(!process.env.FLW_SECRET_KEY) m.push('FLW_SECRET_KEY'); if(!process.env.FLW_WEBHOOK_HASH) m.push('FLW_WEBHOOK_HASH'); if(!appOrigin()) m.push('APP_ORIGIN'); if(!validAccount()) m.push('FIREBASE_SERVICE_ACCOUNT'); if(!/^[A-Z]{3}$/.test(currency())) m.push('PREMIUM_CURRENCY'); for(const p of ['weekly','monthly']) if(!Number.isFinite(unitAmount(p==='weekly'?'week':'month'))||unitAmount(p==='weekly'?'week':'month')<=0) m.push(p==='weekly'?'PREMIUM_WEEKLY_AMOUNT':'PREMIUM_MONTHLY_AMOUNT'); return m; }
function configured() { return missing().length===0; }
function durationDays(unit,count){return unitDays(unit)*count;}
function plans() { return { weekly: { amount: unitAmount('week'), currency: currency(), days: 7 }, monthly: { amount: unitAmount('month'), currency: currency(), days: 30 } }; }
function assertConfig(req) { if (!configured()) throw new Error('Premium checkout is not fully configured. Check FLW_SECRET_KEY, FLW_WEBHOOK_HASH, APP_ORIGIN, FIREBASE_SERVICE_ACCOUNT and Premium pricing in Vercel.'); }
const equal = (a,b) => { const x=Buffer.from(String(a||'')), y=Buffer.from(String(b||'')); return x.length>0 && x.length===y.length && timingSafeEqual(x,y); };
async function flutter(path, init={}) { const r=await fetch(`https://api.flutterwave.com/v3${path}`,{...init,headers:{Authorization:`Bearer ${process.env.FLW_SECRET_KEY}`,'Content-Type':'application/json',...(init.headers||{})},signal:AbortSignal.timeout(18000)}); const j=await r.json().catch(()=>({})); if(!r.ok||j.status!=='success') throw new Error(j.message||`Flutterwave request failed (${r.status}).`); return j; }
const validId = (id) => /^\d{5,20}$/.test(String(id||''));
async function activate(uid, ref, id, paid, paidCurrency) { const store=db(), txref=store.doc(`billingTransactions/${ref}`), userref=store.doc(`billingUsers/${uid}`); const now=Date.now(); let until=0; await store.runTransaction(async t=>{ const txs=await t.get(txref), us=await t.get(userref); const d=txs.data(); if(!d||d.uid!==uid) throw new Error('Payment reference does not belong to this account.'); if(d.status==='verified'){ until=d.premiumUntil instanceof Timestamp?d.premiumUntil.toMillis():0; return; } const existing=us.data()?.premiumUntil instanceof Timestamp?us.data().premiumUntil.toMillis():0; const daysCount=Math.max(1,Math.min(365,Number(d.days)||30)); until=Math.max(now,existing)+daysCount*86400000; t.update(txref,{status:'verified',transactionId:String(id),verifiedAmount:Number(paid),verifiedCurrency:String(paidCurrency),verifiedAt:Timestamp.fromMillis(now),premiumUntil:Timestamp.fromMillis(until)}); t.set(userref,{plan:'pro',premiumUntil:Timestamp.fromMillis(until),updatedAt:Timestamp.fromMillis(now)},{merge:true}); }); if(!until) throw new Error('Verified payment record is incomplete.'); const auth=getAuth(admin()), user=await auth.getUser(uid), old=Number(user.customClaims?.pothubProUntil||0), oldMs=old>1e11?old:old*1000, finalUntil=Math.max(until,oldMs); await auth.setCustomUserClaims(uid,{...(user.customClaims||{}),premium:true,pothubPro:true,pothubPlan:'pro',plan:'pro',pothubProUntil:Math.floor(finalUntil/1000)}); return {premium:true,premiumUntil:new Date(finalUntil).toISOString()}; }
async function verifyPayment(uid, id, ref) { if(!validId(id)) throw new Error('Flutterwave transaction ID is invalid.'); const result=await flutter(`/transactions/${encodeURIComponent(String(id))}/verify`), d=result.data||{}, actualRef=String(d.tx_ref||''); if(!actualRef||(ref&&actualRef!==ref)) throw new Error('Payment reference did not match the checkout.'); const snap=await db().doc(`billingTransactions/${actualRef}`).get(), expected=snap.data(); if(!expected||expected.uid!==uid) throw new Error('Payment record was not found for this account.'); if(d.status!=='successful'||String(d.currency).toUpperCase()!==String(expected.currency).toUpperCase()||Number(d.amount)<Number(expected.amount)) throw new Error('Flutterwave has not confirmed the expected successful payment amount and currency.'); return activate(uid,actualRef,id,Number(d.amount),String(d.currency).toUpperCase()); }
async function checkout(req, who, requested) { assertConfig(req); if(!who.email||who.emailVerified!==true) throw new Error('Verify your account email before purchasing Premium.'); const unit=requested?.unit==='week'?'week':'month', count=Math.max(1,Math.min(unit==='week'?52:24,Math.floor(Number(requested?.count)||1))), price=unitAmount(unit)*count, duration=durationDays(unit,count), plan=unit, ref=`PH-${randomUUID()}`, doc=db().doc(`billingTransactions/${ref}`); await doc.create({uid:who.uid,email:who.email,plan,unit,count,days:duration,unitAmount:unitAmount(unit),amount:price,currency:currency(),status:'pending',createdAt:Timestamp.fromMillis(Date.now()),expiresAt:Timestamp.fromMillis(Date.now()+45*60000)}); try { const r=await flutter('/payments',{method:'POST',body:JSON.stringify({tx_ref:ref,amount:price,currency:currency(),redirect_url:`${appOrigin()}/#/billing?payment=return`,customer:{email:who.email},customizations:{title:'Pothub Pro',description:`Pothub Pro ${count} ${unit}${count===1?'':'s'} access for ${duration} days`},configuration:{session_duration:30,max_retry_attempt:3},payment_options:'card,banktransfer,ussd'})}); const link=r.data?.link, u=new URL(String(link||'')); if(u.protocol!=='https:'||u.hostname!=='checkout.flutterwave.com') throw new Error('Flutterwave did not return a valid hosted checkout link.'); await doc.update({checkoutUrl:link}); return {checkoutUrl:link,txRef:ref,amount:price,currency:currency(),plan,unit,count,days:duration}; } catch(e) { await doc.update({status:'failed',failedAt:Timestamp.fromMillis(Date.now())}).catch(()=>{}); throw e; } }
const recoveryCode = () => randomBytes(8).toString('hex').toUpperCase().match(/.{1,4}/g).join('-');
const recoveryHash = (code) => createHash('sha256').update(String(code).replace(/[^A-Z0-9]/gi,'').toUpperCase()).digest('hex');
async function createRecoveryCode(who, req) {
  const store=db(), userRef=store.doc(`billingUsers/${who.uid}`), auth=getAuth(admin());
  const billing=await userRef.get(); let end=billing.data()?.premiumUntil instanceof Timestamp?billing.data().premiumUntil.toMillis():0;
  if (!(billing.data()?.plan==='pro' && end>Date.now())) { const u=await auth.getUser(who.uid), c=u.customClaims||{}, claimEnd=Number(c.pothubProUntil||0), claimMs=claimEnd>1e11?claimEnd:claimEnd*1000; if((c.premium===true||c.pothubPro===true||c.plan==='pro'||c.pothubPlan==='pro')&&claimMs>Date.now()) end=claimMs; }
  if (end<=Date.now()) throw new Error('Only an active Premium account can generate a transfer code.');
  const code=recoveryCode(), hash=recoveryHash(code), now=Date.now();
  await store.doc(`premiumRecovery/${who.uid}`).set({uid:who.uid,codeHash:hash,premiumUntil:Timestamp.fromMillis(end),createdAt:Timestamp.fromMillis(now),status:'available'});
  return {code,premiumUntil:new Date(end).toISOString(),plan:'Premium',message:'Keep this code private. It can be redeemed only once; generating a new code invalidates the previous one.'};
}
async function claimRecoveryCode(who, req, rawCode) {
  const code=String(rawCode||'').trim().toUpperCase();
  if(!/^[A-F0-9]{4}(?:-[A-F0-9]{4}){3}$/.test(code)) throw new Error('Enter a valid transfer code.');
  const store=db(), hash=recoveryHash(code), now=Date.now();
  // Generation records are indexed by hash; the per-owner pointer is copied to this immutable lookup.
  const query=await store.collection('premiumRecovery').where('codeHash','==',hash).limit(1).get();
  if(query.empty) throw new Error('Transfer code is invalid, expired, or already used.');
  const sourceRef=query.docs[0].ref, sourceData=query.docs[0].data(), oldUid=sourceData.uid;
  if(oldUid===who.uid) throw new Error('This transfer code belongs to your current account. Use it on a different account.');
  const recipientRef=store.doc(`billingUsers/${who.uid}`), oldBillingRef=store.doc(`billingUsers/${oldUid}`);
  let until=0;
  await store.runTransaction(async t=>{
    const source=await t.get(sourceRef), recipient=await t.get(recipientRef), oldBilling=await t.get(oldBillingRef);
    const d=source.data(), expiry=d?.premiumUntil instanceof Timestamp?d.premiumUntil.toMillis():0;
    if(!d||d.codeHash!==hash||d.status!=='available'||expiry<=now) throw new Error('Transfer code is invalid, expired, or already used.');
    if(d.uid===who.uid) throw new Error('This transfer code belongs to your current account.');
    const recipientEnd=recipient.data()?.premiumUntil instanceof Timestamp?recipient.data().premiumUntil.toMillis():0;
    // Transfer the exact original expiry. Existing recipient access is preserved only if later.
    until=Math.max(expiry,recipientEnd);
    t.update(sourceRef,{status:'claimed',claimedBy:who.uid,claimedAt:Timestamp.fromMillis(now)});
    t.set(recipientRef,{plan:'pro',premiumUntil:Timestamp.fromMillis(until),updatedAt:Timestamp.fromMillis(now),recoveredFrom:oldUid},{merge:true});
    t.set(oldBillingRef,{plan:'free',premiumUntil:Timestamp.fromMillis(now),updatedAt:Timestamp.fromMillis(now),transferredTo:who.uid},{merge:true});
  });
  // Clear source entitlement claims and set recipient claims. Firestore billing records are authoritative.
  const auth=getAuth(admin());
  const oldUser=await auth.getUser(oldUid); const oldClaims={...(oldUser.customClaims||{})}; for(const k of ['premium','pothubPro','pothubPlan','plan','pothubProUntil']) delete oldClaims[k]; await auth.setCustomUserClaims(oldUid,oldClaims);
  const newUser=await auth.getUser(who.uid); await auth.setCustomUserClaims(who.uid,{...(newUser.customClaims||{}),premium:true,pothubPro:true,pothubPlan:'pro',plan:'pro',pothubProUntil:Math.floor(until/1000)});
  return {premium:true,premiumUntil:new Date(until).toISOString(),plan:'Premium',message:'Premium transferred successfully. The original account can no longer use this transferred access.'};
}
async function billingStatus(who, req) { assertConfig(req); const s=await db().doc(`billingUsers/${who.uid}`).get(), d=s.data(), end=d?.premiumUntil instanceof Timestamp?d.premiumUntil.toMillis():0, active=d?.plan==='pro'&&end>Date.now(); let claim=false, claimEnd=0; try { const u=await getAuth(admin()).getUser(who.uid), c=u.customClaims||{}, n=Number(c.pothubProUntil||0); claimEnd=n>1e11?n:n*1000; claim=(c.premium===true||c.pothubPro===true||c.plan==='pro'||c.pothubPlan==='pro')&&(!claimEnd||claimEnd>Date.now()); } catch {} const premium=s.exists?active:claim, expiry=s.exists?active?end:null:claim?claimEnd||null:null; return {plan:premium?'pro':'free',premium,premiumUntil:expiry?new Date(expiry).toISOString():null,plans:plans(),configured:configured()}; }
export const config = { maxDuration: 30 };
export default async function handler(req,res) { if(req.method==='OPTIONS') return reply(req,res,204,{}); const action=String(req.query?.action||''); try { if(action==='webhook'&&req.method==='POST'){ assertConfig(req); const b=bodyOf(req), sig=req.headers['verif-hash']; if(!sig||!equal(sig,process.env.FLW_WEBHOOK_HASH)) return reply(req,res,401,{error:'Invalid webhook signature.'}); const d=b.data||{}, id=String(d.id||''), ref=String(d.tx_ref||''); if(b.event==='charge.completed'&&d.status==='successful'&&validId(id)&&ref){ const tx=await db().doc(`billingTransactions/${ref}`).get(), record=tx.data(); if(record&&record.status!=='verified') await verifyPayment(String(record.uid),id,ref); } return reply(req,res,200,{received:true}); }
 if(action==='config'&&req.method==='GET') return reply(req,res,200,{plans:plans(),configured:configured(),missing:missing()});
 const who=await identify(req); if(!who||who.guest||!who.uid) return reply(req,res,401,{error:'Sign in to manage Premium.'}); if(limited(`billing:${action}:${who.uid}`,action==='checkout'?4:action==='verify'?10:60)) return reply(req,res,429,{error:'Too many billing requests. Wait a moment and retry.'});
 if(action==='status'&&req.method==='GET') { if(!configured()) return reply(req,res,200,{plan:'free',premium:false,premiumUntil:null,plans:plans(),configured:false,missing:missing()}); return reply(req,res,200,await billingStatus(who,req)); }
 if(action==='checkout'&&req.method==='POST') return reply(req,res,200,await checkout(req,who,bodyOf(req).plan));
 if(action==='verify'&&req.method==='POST'){assertConfig(req);const b=bodyOf(req);return reply(req,res,200,await verifyPayment(who.uid,b.transactionId,typeof b.txRef==='string'?b.txRef:undefined));}
 if(action==='recovery-create'&&req.method==='POST') return reply(req,res,200,await createRecoveryCode(who,req));
 if(action==='recovery-claim'&&req.method==='POST') return reply(req,res,200,await claimRecoveryCode(who,req,bodyOf(req).code));
 return reply(req,res,404,{error:'not found'});
 } catch(e) { return reply(req,res,400,{error:e instanceof Error?e.message:'Billing request failed.'}); } }
