// Vercel-hosted Flutterwave v4 OAuth + direct-card charge integration. Card data is encrypted in the browser; no recurring payment plan is used.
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
function validEncryptionKey() { try { return Buffer.from(String(process.env.FLW_ENCRYPTION_KEY||''),'base64').length===32; } catch { return false; } }
function missing() { const m=[]; for (const k of ['FLW_CLIENT_ID','FLW_CLIENT_SECRET','FLW_ENCRYPTION_KEY','FLW_WEBHOOK_HASH']) if(!process.env[k]) m.push(k); if(process.env.FLW_ENCRYPTION_KEY&&!validEncryptionKey()) m.push('FLW_ENCRYPTION_KEY (must be a base64 32-byte AES-256 key)'); if(process.env.FLW_ENVIRONMENT&&!['sandbox','production'].includes(String(process.env.FLW_ENVIRONMENT).toLowerCase())) m.push('FLW_ENVIRONMENT (sandbox or production)'); if(!appOrigin()) m.push('APP_ORIGIN'); if(!validAccount()) m.push('FIREBASE_SERVICE_ACCOUNT'); if(!/^[A-Z]{3}$/.test(currency())) m.push('PREMIUM_CURRENCY'); for(const p of ['weekly','monthly']) if(!Number.isFinite(unitAmount(p==='weekly'?'week':'month'))||unitAmount(p==='weekly'?'week':'month')<=0) m.push(p==='weekly'?'PREMIUM_WEEKLY_AMOUNT':'PREMIUM_MONTHLY_AMOUNT'); return m; }
function configured() { return missing().length===0; }
function durationDays(unit,count){return unitDays(unit)*count;}
function plans() { return { weekly: { amount: unitAmount('week'), currency: currency(), days: 7 }, monthly: { amount: unitAmount('month'), currency: currency(), days: 30 } }; }
function assertConfig() { if (!configured()) throw new Error('Premium billing is not fully configured. Add FLW_CLIENT_ID, FLW_CLIENT_SECRET, FLW_ENCRYPTION_KEY, FLW_WEBHOOK_HASH, APP_ORIGIN, Firebase Admin credentials, and valid pricing in Vercel.'); }
const equal = (a,b) => { const x=Buffer.from(String(a||'')), y=Buffer.from(String(b||'')); return x.length>0 && x.length===y.length && timingSafeEqual(x,y); };
const envName = () => String(process.env.FLW_ENVIRONMENT || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';
const flwBase = () => envName() === 'production' ? 'https://f4bexperience.flutterwave.com' : 'https://developersandbox-api.flutterwave.com';
let cachedToken = '', cachedTokenUntil = 0;
async function accessToken() {
  if (cachedToken && cachedTokenUntil > Date.now() + 30000) return cachedToken;
  const response = await fetch('https://idp.flutterwave.com/realms/flutterwave/protocol/openid-connect/token', { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:new URLSearchParams({client_id:process.env.FLW_CLIENT_ID,client_secret:process.env.FLW_CLIENT_SECRET,grant_type:'client_credentials'}), signal:AbortSignal.timeout(15000) });
  const data = await response.json().catch(()=>({}));
  if (!response.ok || !data.access_token) throw new Error('Flutterwave v4 authentication failed. Check the environment-matched Client ID and Client Secret.');
  cachedToken=String(data.access_token); cachedTokenUntil=Date.now()+Math.max(60,Number(data.expires_in)||600)*1000; return cachedToken;
}
async function flutter(path, init={}) {
  const token=await accessToken(), trace=randomUUID(), idem=randomUUID();
  const r=await fetch(`${flwBase()}${path}`,{...init,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json','X-Trace-Id':trace,'X-Idempotency-Key':idem,...(init.headers||{})},signal:AbortSignal.timeout(20000)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||j.status==='failed') throw new Error(j.error?.message||j.message||`Flutterwave v4 request failed (${r.status}).`);
  return j;
}
const validChargeId = (id) => /^chg_[A-Za-z0-9_-]{4,80}$/.test(String(id||''));
const validReference = (ref) => /^[A-Za-z0-9-]{6,42}$/.test(String(ref||''));
const safeText = (v, max=160) => String(v||'').trim().slice(0,max);
async function activate(uid, ref, id, paid, paidCurrency) { const store=db(), txref=store.doc(`billingTransactions/${ref}`), userref=store.doc(`billingUsers/${uid}`); const now=Date.now(); let until=0; await store.runTransaction(async t=>{ const txs=await t.get(txref), us=await t.get(userref); const d=txs.data(); if(!d||d.uid!==uid) throw new Error('Payment reference does not belong to this account.'); if(d.status==='verified'){ until=d.premiumUntil instanceof Timestamp?d.premiumUntil.toMillis():0; return; } const existing=us.data()?.premiumUntil instanceof Timestamp?us.data().premiumUntil.toMillis():0; const daysCount=Math.max(1,Math.min(365,Number(d.days)||30)); until=Math.max(now,existing)+daysCount*86400000; t.update(txref,{status:'verified',transactionId:String(id),verifiedAmount:Number(paid),verifiedCurrency:String(paidCurrency),verifiedAt:Timestamp.fromMillis(now),premiumUntil:Timestamp.fromMillis(until)}); t.set(userref,{plan:'pro',premiumUntil:Timestamp.fromMillis(until),updatedAt:Timestamp.fromMillis(now)},{merge:true}); }); if(!until) throw new Error('Verified payment record is incomplete.'); const auth=getAuth(admin()), user=await auth.getUser(uid), old=Number(user.customClaims?.pothubProUntil||0), oldMs=old>1e11?old:old*1000, finalUntil=Math.max(until,oldMs); await auth.setCustomUserClaims(uid,{...(user.customClaims||{}),premium:true,pothubPro:true,pothubPlan:'pro',plan:'pro',pothubProUntil:Math.floor(finalUntil/1000)}); return {premium:true,premiumUntil:new Date(finalUntil).toISOString()}; }
async function verifyPayment(uid, chargeId, ref) {
  if(!validReference(ref||'')) throw new Error('Payment reference is invalid.');
  const snap=await db().doc(`billingTransactions/${ref}`).get(), expected=snap.data();
  if(!expected||expected.uid!==uid) throw new Error('Payment record was not found for this account.');
  const id=String(chargeId||expected.chargeId||''); if(!validChargeId(id)) throw new Error('Flutterwave charge ID is missing or invalid.');
  const result=await flutter(`/charges/${encodeURIComponent(id)}`), d=result.data||{};
  if(String(d.reference||'')!==ref) throw new Error('Payment reference did not match the charge.');
  if(String(d.currency).toUpperCase()!==String(expected.currency).toUpperCase()||Number(d.amount)<Number(expected.amount)) throw new Error('Flutterwave charge amount or currency does not match the expected payment.');
  if(d.status!=='succeeded') return {premium:false,pending:true,chargeId:id,reference:ref,status:String(d.status||'pending')};
  return activate(uid,ref,id,Number(d.amount),String(d.currency).toUpperCase());
}
async function checkout(req, who, requested) {
  assertConfig(); if(!who.email||who.emailVerified!==true) throw new Error('Verify your account email before purchasing Premium.');
  const unit=requested?.unit==='week'?'week':'month', count=Math.max(1,Math.min(unit==='week'?52:24,Math.floor(Number(requested?.count)||1))), price=unitAmount(unit)*count, days=durationDays(unit,count), ref=`PH-${randomUUID()}`;
  const card=requested?.card||{}, customer=requested?.customer||{};
  for(const k of ['nonce','encrypted_card_number','encrypted_expiry_month','encrypted_expiry_year','encrypted_cvv']) if(typeof card[k]!=='string'||!card[k].trim()) throw new Error('Secure card details are incomplete. Re-enter your card details.');
  if(!/^[A-Za-z0-9]{12}$/.test(card.nonce)) throw new Error('Card encryption nonce is invalid. Please retry.');
  const name=safeText(customer.name,100).split(/\s+/).filter(Boolean), phone=safeText(customer.phone,24).replace(/[^0-9]/g,''), dialCode=safeText(customer.country_code||'234',3).replace(/[^0-9]/g,'');
  const address={city:safeText(customer.city,80),country:safeText(customer.country||'NG',2).toUpperCase(),line1:safeText(customer.line1,120),line2:safeText(customer.line2,120),postal_code:safeText(customer.postal_code,20),state:safeText(customer.state,80)};
  if(name.length<2||phone.length<7||dialCode.length<1||!address.city||!address.line1||!address.state||!address.postal_code||!/^[A-Z]{2}$/.test(address.country)) throw new Error('Enter the cardholder name, phone, and complete billing address.');
  const doc=db().doc(`billingTransactions/${ref}`); await doc.create({uid:who.uid,email:who.email,reference:ref,plan:unit,unit,count,days,unitAmount:unitAmount(unit),amount:price,currency:currency(),status:'pending',provider:'flutterwave-v4',createdAt:Timestamp.fromMillis(Date.now()),expiresAt:Timestamp.fromMillis(Date.now()+45*60000)});
  try {
    const r=await flutter('/orchestration/direct-charges',{method:'POST',body:JSON.stringify({amount:price,currency:currency(),reference:ref,redirect_url:`${appOrigin()}/#/billing?payment=return&reference=${encodeURIComponent(ref)}`,description:`Pothub Premium ${count} ${unit}${count===1?'':'s'} access (${days} days)`,customer:{email:who.email,name:{first:name[0],last:name.slice(1).join(' ').slice(0,50)},phone:{country_code:dialCode,number:phone.replace(/^0/,'').slice(-10)},address},payment_method:{type:'card',card:{nonce:card.nonce,encrypted_card_number:card.encrypted_card_number,encrypted_expiry_month:card.encrypted_expiry_month,encrypted_expiry_year:card.encrypted_expiry_year,encrypted_cvv:card.encrypted_cvv}}})});
    const d=r.data||{}, chargeId=String(d.id||''); if(!validChargeId(chargeId)) throw new Error('Flutterwave v4 did not return a valid charge ID.');
    await doc.update({chargeId,providerStatus:d.status||'pending',providerReference:d.reference||ref});
    const action=d.next_action||{}, actionType=String(action.type||'');
    const redirect=action.redirect_url?.url;
    if(redirect){ const u=new URL(String(redirect)); if(u.protocol!=='https:') throw new Error('Flutterwave returned an unsafe payment redirect.'); await doc.update({checkoutUrl:u.href}); return {redirectUrl:u.href,chargeId,reference:ref,amount:price,currency:currency(),unit,count,days}; }
    if(d.status==='succeeded') return {...await verifyPayment(who.uid,chargeId,ref),chargeId,reference:ref};
    if(['requires_pin','requires_otp','requires_additional_fields'].includes(actionType)) return {chargeId,reference:ref,authRequired:actionType,authFields:action.requires_additional_fields?.fields||[],amount:price,currency:currency(),unit,count,days};
    if(d.status==='pending') return {chargeId,reference:ref,pending:true,status:'pending',message:'Payment is pending. Verify its status again shortly.'}; throw new Error('Flutterwave created the charge but did not provide a supported authorization step. Check the transaction in Flutterwave and retry if it is still pending.');
  } catch(e) { await doc.update({status:'failed',failedAt:Timestamp.fromMillis(Date.now()),failureMessage:safeText(e?.message,300)}).catch(()=>{}); throw e; }
}
async function authorizeCharge(uid, chargeId, raw) {
  assertConfig(); if(!validChargeId(chargeId)) throw new Error('Charge ID is invalid.');
  const query=await db().collection('billingTransactions').where('chargeId','==',chargeId).limit(1).get(); if(query.empty) throw new Error('Payment record was not found.');
  const doc=query.docs[0], record=doc.data(); if(record.uid!==uid) throw new Error('This charge belongs to a different account.');
  const type=String(raw?.type||''), authorization={};
  if(type==='otp'){ const code=String(raw?.code||''); if(!/^\d{4,8}$/.test(code)) throw new Error('Enter the 4–8 digit bank OTP.'); authorization.type='otp'; authorization.otp={code}; }
  else if(type==='pin'){ const nonce=String(raw?.nonce||''), encryptedPin=String(raw?.encrypted_pin||''); if(!/^[A-Za-z0-9]{12}$/.test(nonce)||!encryptedPin) throw new Error('Secure PIN data is invalid.'); authorization.type='pin'; authorization.pin={nonce,encrypted_pin:encryptedPin}; }
  else if(type==='avs'){ const a=raw?.address||{}; authorization.type='avs'; authorization.avs={address:{city:safeText(a.city,80),country:safeText(a.country||'NG',2).toUpperCase(),line1:safeText(a.line1,120),line2:safeText(a.line2,120),postal_code:safeText(a.postal_code,20),state:safeText(a.state,80)}}; }
  else throw new Error('Unsupported payment authorization type.');
  const r=await flutter(`/charges/${encodeURIComponent(chargeId)}`,{method:'PUT',body:JSON.stringify({authorization})}), d=r.data||{}, action=d.next_action||{};
  await doc.ref.update({providerStatus:d.status||'pending',lastAuthorizationAt:Timestamp.fromMillis(Date.now())});
  if(d.status==='succeeded') return {...await verifyPayment(uid,chargeId,record.reference),chargeId,reference:record.reference};
  if(action.redirect_url?.url){const u=new URL(String(action.redirect_url.url));if(u.protocol!=='https:')throw new Error('Flutterwave returned an unsafe redirect.');return {redirectUrl:u.href,chargeId,reference:record.reference};}
  if(action.type==='requires_otp'||action.type==='requires_pin'||action.type==='requires_additional_fields') return {chargeId,reference:record.reference,authRequired:action.type,authFields:action.requires_additional_fields?.fields||[]};
  return {chargeId,reference:record.reference,pending:true,message:'Authorization was submitted. Payment is not yet confirmed; refresh status shortly.'};
}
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
async function billingStatus(who, req) { const s=await db().doc(`billingUsers/${who.uid}`).get(), d=s.data(), end=d?.premiumUntil instanceof Timestamp?d.premiumUntil.toMillis():0, active=d?.plan==='pro'&&end>Date.now(); let claim=false, claimEnd=0; try { const u=await getAuth(admin()).getUser(who.uid), c=u.customClaims||{}, n=Number(c.pothubProUntil||0); claimEnd=n>1e11?n:n*1000; claim=(c.premium===true||c.pothubPro===true||c.plan==='pro'||c.pothubPlan==='pro')&&(!claimEnd||claimEnd>Date.now()); } catch {} const premium=s.exists?active:claim, expiry=s.exists?active?end:null:claim?claimEnd||null:null; return {plan:premium?'pro':'free',premium,premiumUntil:expiry?new Date(expiry).toISOString():null,plans:plans(),configured:configured(),missing:missing(),encryptionKey:process.env.FLW_ENCRYPTION_KEY||'',apiVersion:'v4'}; }
export const config = { maxDuration: 30 };
export default async function handler(req,res) { if(req.method==='OPTIONS') return reply(req,res,204,{}); const action=String(req.query?.action||''); try { if(action==='webhook'&&req.method==='POST'){ assertConfig(req); const b=bodyOf(req), sig=req.headers['verif-hash']; if(!sig||!equal(sig,process.env.FLW_WEBHOOK_HASH)) return reply(req,res,401,{error:'Invalid webhook signature.'}); const d=b.data||{}, id=String(d.id||''), ref=String(d.reference||d.tx_ref||''); if(ref&&validChargeId(id)){ const tx=await db().doc(`billingTransactions/${ref}`).get(), record=tx.data(); if(record&&record.status!=='verified'&&['succeeded','successful'].includes(String(d.status||''))) await verifyPayment(String(record.uid),id,ref); } return reply(req,res,200,{received:true}); }
 if(action==='config'&&req.method==='GET') return reply(req,res,200,{plans:plans(),configured:configured(),missing:missing(),apiVersion:'v4'});
 const who=await identify(req); if(!who||who.guest||!who.uid) return reply(req,res,401,{error:'Sign in to manage Premium.'}); if(limited(`billing:${action}:${who.uid}`,action==='checkout'?4:action==='verify'?10:action==='authorize'?8:60)) return reply(req,res,429,{error:'Too many billing requests. Wait a moment and retry.'});
 if(action==='status'&&req.method==='GET') return reply(req,res,200,await billingStatus(who,req));
 if(action==='checkout'&&req.method==='POST') return reply(req,res,200,await checkout(req,who,bodyOf(req)));
 if(action==='authorize'&&req.method==='POST'){const b=bodyOf(req);return reply(req,res,200,await authorizeCharge(who.uid,b.chargeId,b));}
 if(action==='verify'&&req.method==='POST'){assertConfig();const b=bodyOf(req);return reply(req,res,200,await verifyPayment(who.uid,b.chargeId||b.transactionId,typeof b.reference==='string'?b.reference:typeof b.txRef==='string'?b.txRef:undefined));}
 if(action==='recovery-create'&&req.method==='POST') return reply(req,res,200,await createRecoveryCode(who,req));
 if(action==='recovery-claim'&&req.method==='POST') return reply(req,res,200,await claimRecoveryCode(who,req,bodyOf(req).code));
 return reply(req,res,404,{error:'not found'});
 } catch(e) { return reply(req,res,400,{error:e instanceof Error?e.message:'Billing request failed.'}); } }
