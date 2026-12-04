import { randomUUID, timingSafeEqual, randomBytes, createHash } from 'node:crypto';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { adminApp } from './adminApp';
import type { Identity } from './identity';

const db = () => getFirestore(adminApp());
const FLW_CLIENT_ID = process.env.FLW_CLIENT_ID ?? '';
const FLW_CLIENT_SECRET = process.env.FLW_CLIENT_SECRET ?? '';
const FLW_ENCRYPTION_KEY = process.env.FLW_ENCRYPTION_KEY ?? '';
const FLW_ENVIRONMENT = (process.env.FLW_ENVIRONMENT ?? 'sandbox').toLowerCase();
const FLW_WEBHOOK_HASH = process.env.FLW_WEBHOOK_HASH ?? '';
const APP_ORIGIN = (process.env.APP_ORIGIN ?? '').replace(/\/$/, '');
const CURRENCY = (process.env.PREMIUM_CURRENCY ?? 'USD').toUpperCase();
const WEEKLY_AMOUNT = Number(process.env.PREMIUM_WEEKLY_AMOUNT ?? 2);
const MONTHLY_AMOUNT = Number(process.env.PREMIUM_MONTHLY_AMOUNT ?? 5);
const WEEKLY_DAYS = 7;
const MONTHLY_DAYS = 30;
type PremiumUnit = 'week' | 'month';
const unitDetails = (unit: PremiumUnit) => unit === 'week' ? { amount: WEEKLY_AMOUNT, days: WEEKLY_DAYS, label: 'Weekly' } : { amount: MONTHLY_AMOUNT, days: MONTHLY_DAYS, label: 'Monthly' };
const parseUnit = (v: unknown): PremiumUnit => v === 'week' ? 'week' : 'month';
const durationDays = (unit: PremiumUnit, count: number) => unitDetails(unit).days * count;
const api = FLW_ENVIRONMENT === 'production' ? 'https://f4bexperience.flutterwave.com' : 'https://developersandbox-api.flutterwave.com';
function validAppOrigin() { try { const u = new URL(APP_ORIGIN); return u.origin === APP_ORIGIN && u.protocol === 'https:'; } catch { return false; } }

const validEncryptionKey = () => { try { return Buffer.from(FLW_ENCRYPTION_KEY,'base64').length===32; } catch { return false; } };
const safeEq = (a: string, b: string) => { const aa = Buffer.from(a); const bb = Buffer.from(b); return aa.length === bb.length && timingSafeEqual(aa, bb); };
const json = async (r: Response) => r.json().catch(() => ({})) as Promise<Record<string, any>>;

let tokenCache = '', tokenExpiry = 0;
async function accessToken() {
  if (tokenCache && tokenExpiry > Date.now() + 30_000) return tokenCache;
  const response = await fetch('https://idp.flutterwave.com/realms/flutterwave/protocol/openid-connect/token', { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:new URLSearchParams({client_id:FLW_CLIENT_ID,client_secret:FLW_CLIENT_SECRET,grant_type:'client_credentials'}), signal:AbortSignal.timeout(15_000) });
  const data = await json(response); if (!response.ok || typeof data.access_token !== 'string') throw new Error('Flutterwave v4 authentication failed. Check environment-matched Client ID and Client Secret.');
  tokenCache=data.access_token; tokenExpiry=Date.now()+Math.max(60,Number(data.expires_in)||600)*1000; return tokenCache;
}
export function billingConfig() { return { plans: { weekly: { amount: WEEKLY_AMOUNT, currency: CURRENCY, days: WEEKLY_DAYS }, monthly: { amount: MONTHLY_AMOUNT, currency: CURRENCY, days: MONTHLY_DAYS } }, configured: !!FLW_CLIENT_ID && !!FLW_CLIENT_SECRET && validEncryptionKey() && !!FLW_WEBHOOK_HASH && ['sandbox','production'].includes(FLW_ENVIRONMENT) && validAppOrigin() && Number.isFinite(WEEKLY_AMOUNT) && WEEKLY_AMOUNT > 0 && Number.isFinite(MONTHLY_AMOUNT) && MONTHLY_AMOUNT > 0 && /^[A-Z]{3}$/.test(CURRENCY), apiVersion:'v4' }; }
function assertConfigured() { if (!billingConfig().configured) throw new Error('Billing requires Flutterwave v4 Client ID, Client Secret, encryption key, webhook hash, app origin, valid pricing and Firebase Admin credentials.'); }
async function flw(path: string, init?: RequestInit) { const token=await accessToken(); const res = await fetch(`${api}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Trace-Id':randomUUID(), 'X-Idempotency-Key':randomUUID(), ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(20_000) }); const body = await json(res); if (!res.ok || body.status === 'failed') throw new Error(typeof body.error?.message==='string'?body.error.message:typeof body.message === 'string' ? body.message : 'Flutterwave v4 request failed.'); return body; }
const validChargeId = (v:unknown) => /^chg_[A-Za-z0-9_-]{4,80}$/.test(String(v??''));
const validRef = (v:unknown) => /^[A-Za-z0-9-]{6,42}$/.test(String(v??''));
const safeText = (v:unknown,n=160) => String(v??'').trim().slice(0,n);
// Token claim is in epoch SECONDS (what the app and billingStatus read); `untilMs` is epoch milliseconds.
const claimToMs = (v: unknown) => { const n = Number(v ?? 0); return !n ? 0 : n > 1e11 ? n : n * 1000; }; // tolerate claims written in ms
function premiumClaims(untilMs: number) { return { premium: true, pothubPro: true, pothubPlan: 'pro', plan: 'pro', pothubProUntil: Math.floor(untilMs / 1000) }; }
async function activate(uid: string, txRef: string, txId: string, amount: number, currency: string) {
  const now = Date.now(); const ref = db().doc(`billingTransactions/${txRef}`); const userRef = db().doc(`billingUsers/${uid}`);
  await db().runTransaction(async t => { const snap = await t.get(ref); const billingUser = await t.get(userRef); const d = snap.data(); if (!d || d.uid !== uid) throw new Error('Payment record could not be verified.'); if (d.status === 'verified') return; const existingUntil = billingUser.data()?.premiumUntil instanceof Timestamp ? (billingUser.data()?.premiumUntil as Timestamp).toMillis() : 0; const base = Math.max(now, existingUntil); const days = Math.max(1, Math.min(365, Number(d.days) || 30)); const until = base + days * 86400000; t.update(ref, { status: 'verified', transactionId: txId, verifiedAmount: amount, verifiedCurrency: currency, verifiedAt: Timestamp.fromMillis(now), premiumUntil: Timestamp.fromMillis(until), premiumPlan: d.plan === 'week' ? 'week' : 'month', premiumDays: days, expiresAt: FieldValue.delete() }); t.set(userRef, { plan: 'pro', premiumUntil: Timestamp.fromMillis(until), updatedAt: Timestamp.fromMillis(now) }, { merge: true }); });
  const fresh = await ref.get(); const txData = fresh.data(); if (txData?.status !== 'verified' || txData?.uid !== uid) throw new Error('Payment record could not be verified.');
  const fallbackDays = Math.max(1, Math.min(365, Number(txData.premiumDays ?? txData.days) || 30)); const until = txData.premiumUntil instanceof Timestamp ? txData.premiumUntil.toMillis() : now + fallbackDays * 86400000;
  const user = await getAuth(adminApp()).getUser(uid); const existingClaimUntil = claimToMs(user.customClaims?.pothubProUntil); await getAuth(adminApp()).setCustomUserClaims(uid, { ...(user.customClaims ?? {}), ...premiumClaims(Math.max(until, existingClaimUntil)) });
  return { premium: true, premiumUntil: new Date(until).toISOString() };
}
async function verifyAndActivate(uid: string, chargeId: string | undefined, reference: string) {
  assertConfigured(); if(!validRef(reference)) throw new Error('Invalid payment reference.');
  const snap=await db().doc(`billingTransactions/${reference}`).get(), expected=snap.data(); if(!expected||expected.uid!==uid) throw new Error('Payment record not found for this account.');
  const id=String(chargeId||expected.chargeId||''); if(!validChargeId(id)) throw new Error('Flutterwave charge ID is missing or invalid.');
  const body=await flw(`/charges/${encodeURIComponent(id)}`), data=body.data??{};
  if(String(data.reference??'')!==reference) throw new Error('Charge reference does not match.');
  if(String(data.currency).toUpperCase()!==String(expected.currency??CURRENCY).toUpperCase()||Number(data.amount)<Number(expected.amount)) throw new Error('Payment amount or currency does not match the expected charge.');
  if(data.status!=='succeeded')return {premium:false,pending:true,chargeId:id,reference,status:String(data.status??'pending')};
  return activate(uid,reference,id,Number(data.amount),String(data.currency).toUpperCase());
}
export async function startCheckout(who: Identity, requested?: unknown) {
  assertConfigured(); const req=(requested&&typeof requested==='object'?requested:{}) as any; const unit:PremiumUnit=parseUnit(req.unit),count=Math.max(1,Math.min(unit==='week'?52:24,Math.floor(Number(req.count)||1))),details=unitDetails(unit),total=details.amount*count,days=durationDays(unit,count);
  if(!who.email||!who.emailVerified) throw new Error('Verify your email address before purchasing Premium.');
  const card=req.card||{},customer=req.customer||{}; for(const k of ['nonce','encrypted_card_number','encrypted_expiry_month','encrypted_expiry_year','encrypted_cvv']) if(typeof card[k]!=='string'||!card[k]) throw new Error('Secure card details are incomplete.');
  if(!/^[A-Za-z0-9]{12}$/.test(card.nonce)) throw new Error('Invalid card encryption nonce.');
  const name=safeText(customer.name,100).split(/\s+/).filter(Boolean),phone=safeText(customer.phone,24).replace(/\D/g,''),dialCode=safeText(customer.country_code||'234',3).replace(/\D/g,'');
  const address={city:safeText(customer.city,80),country:safeText(customer.country||'NG',2).toUpperCase(),line1:safeText(customer.line1??customer.address,120),line2:'',postal_code:safeText(customer.postal_code,20),state:safeText(customer.state,80)};
  if(name.length<2||phone.length<7||dialCode.length<1||!address.city||!address.line1||!address.state||!address.postal_code||!/^[A-Z]{2}$/.test(address.country)) throw new Error('Enter cardholder name, phone and complete billing address.');
  const reference=`PH-${randomUUID()}`,now=Date.now(),tx=db().doc(`billingTransactions/${reference}`);
  await tx.create({uid:who.uid,email:who.email,reference,plan:unit,unit,count,days,unitAmount:details.amount,amount:total,currency:CURRENCY,status:'pending',provider:'flutterwave-v4',createdAt:Timestamp.fromMillis(now),expiresAt:Timestamp.fromMillis(now+45*60_000)});
  try {
    const result=await flw('/orchestration/direct-charges',{method:'POST',body:JSON.stringify({amount:total,currency:CURRENCY,reference,redirect_url:`${APP_ORIGIN}/#/billing?payment=return&reference=${encodeURIComponent(reference)}`,description:`Pothub Premium ${count} ${unit}${count===1?'':'s'} access (${days} days)`,customer:{email:who.email,name:{first:name[0],last:name.slice(1).join(' ').slice(0,50)},phone:{country_code:dialCode,number:phone.replace(/^0/,'').slice(-10)},address},payment_method:{type:'card',card:{nonce:card.nonce,encrypted_card_number:card.encrypted_card_number,encrypted_expiry_month:card.encrypted_expiry_month,encrypted_expiry_year:card.encrypted_expiry_year,encrypted_cvv:card.encrypted_cvv}}})});
    const d=result.data??{},chargeId=String(d.id??'');if(!validChargeId(chargeId))throw new Error('Flutterwave v4 did not return a valid charge ID.');await tx.update({chargeId,providerStatus:d.status||'pending'});
    const next=d.next_action??{},redirect=next.redirect_url?.url;
    if(redirect){const u=new URL(String(redirect));if(u.protocol!=='https:')throw new Error('Flutterwave returned an unsafe redirect.');return {redirectUrl:u.href,chargeId,reference,amount:total,currency:CURRENCY,days};}
    if(d.status==='succeeded')return {...await verifyAndActivate(who.uid,chargeId,reference),chargeId,reference};
    if(['requires_pin','requires_otp','requires_additional_fields'].includes(String(next.type)))return {chargeId,reference,authRequired:next.type,authFields:next.requires_additional_fields?.fields||[]};
    if(d.status==='pending')return {chargeId,reference,pending:true,status:'pending',message:'Payment is pending. Verify its status again shortly.'};throw new Error('Payment is pending without a supported authorization step. Check Flutterwave and retry status verification.');
  } catch(e) { await tx.update({status:'failed',failedAt:Timestamp.fromMillis(Date.now()),failureMessage:safeText(e instanceof Error?e.message:'Payment failed',300)}).catch(()=>{}); throw e; }
}
export async function authorizeCheckout(who:Identity, body:any) {
  assertConfigured();const chargeId=String(body?.chargeId??'');if(!validChargeId(chargeId))throw new Error('Invalid charge ID.');
  const query=await db().collection('billingTransactions').where('chargeId','==',chargeId).limit(1).get();if(query.empty)throw new Error('Payment record not found.');const tx=query.docs[0],d=tx.data();if(d.uid!==who.uid)throw new Error('Charge belongs to another account.');
  const type=String(body.type??''),authorization:any={};
  if(type==='otp'){const code=String(body.code??'');if(!/^\d{4,8}$/.test(code))throw new Error('Enter the 4–8 digit bank OTP.');authorization.type='otp';authorization.otp={code};}
  else if(type==='pin'){const nonce=String(body.nonce??''),encrypted_pin=String(body.encrypted_pin??'');if(!/^[A-Za-z0-9]{12}$/.test(nonce)||!encrypted_pin)throw new Error('Secure PIN data is invalid.');authorization.type='pin';authorization.pin={nonce,encrypted_pin};}
  else if(type==='avs'){const a=body.address??{};authorization.type='avs';authorization.avs={address:{city:safeText(a.city,80),country:safeText(a.country||'NG',2).toUpperCase(),line1:safeText(a.line1,120),line2:safeText(a.line2,120),postal_code:safeText(a.postal_code,20),state:safeText(a.state,80)}};}
  else throw new Error('Unsupported authorization type.');
  const result=await flw(`/charges/${encodeURIComponent(chargeId)}`,{method:'PUT',body:JSON.stringify({authorization})}),data=result.data??{},next=data.next_action??{};await tx.ref.update({providerStatus:data.status||'pending',lastAuthorizationAt:Timestamp.fromMillis(Date.now())});
  if(data.status==='succeeded')return {...await verifyAndActivate(who.uid,chargeId,String(d.reference)),chargeId,reference:d.reference};
  if(next.redirect_url?.url){const u=new URL(String(next.redirect_url.url));if(u.protocol!=='https:')throw new Error('Unsafe authorization redirect.');return {redirectUrl:u.href,chargeId,reference:d.reference};}
  if(['requires_pin','requires_otp','requires_additional_fields'].includes(String(next.type)))return {chargeId,reference:d.reference,authRequired:next.type,authFields:next.requires_additional_fields?.fields||[]};
  return {chargeId,reference:d.reference,pending:true,message:'Authorization submitted. Refresh status shortly.'};
}
export async function verifyCheckout(who: Identity, body: { chargeId?: unknown; reference?: unknown; transactionId?: unknown; txRef?: unknown }) { return verifyAndActivate(who.uid,String(body.chargeId??body.transactionId??''),String(body.reference??body.txRef??'')); }
const makeRecoveryCode = () => randomBytes(8).toString('hex').toUpperCase().match(/.{1,4}/g)!.join('-');
const hashRecoveryCode = (code: string) => createHash('sha256').update(code.replace(/[^A-Z0-9]/gi,'').toUpperCase()).digest('hex');
export async function createPremiumRecoveryCode(who: Identity) {
  const userRef=db().doc(`billingUsers/${who.uid}`), snap=await userRef.get(), d=snap.data(), until=d?.premiumUntil instanceof Timestamp?d.premiumUntil.toMillis():0;
  if(d?.plan!=='pro'||until<=Date.now()) throw new Error('Only an active Premium account can generate a transfer code.');
  const code=makeRecoveryCode(), now=Date.now();
  await db().doc(`premiumRecovery/${who.uid}`).set({uid:who.uid,codeHash:hashRecoveryCode(code),premiumUntil:Timestamp.fromMillis(until),createdAt:Timestamp.fromMillis(now),status:'available'});
  return {code,premiumUntil:new Date(until).toISOString(),plan:'Premium',message:'Keep this code private. It can be redeemed only once; generating a new code invalidates the previous one.'};
}
export async function claimPremiumRecoveryCode(who: Identity, rawCode: unknown) {
  const code=String(rawCode??'').trim().toUpperCase(); if(!/^[A-F0-9]{4}(?:-[A-F0-9]{4}){3}$/.test(code)) throw new Error('Enter a valid transfer code.');
  const hash=hashRecoveryCode(code), now=Date.now(), query=await db().collection('premiumRecovery').where('codeHash','==',hash).limit(1).get();
  if(query.empty) throw new Error('Transfer code is invalid, expired, or already used.');
  const sourceRef=query.docs[0].ref, sourceUid=query.docs[0].data().uid; if(sourceUid===who.uid) throw new Error('Use this code on a different account.');
  const recipientRef=db().doc(`billingUsers/${who.uid}`), oldBillingRef=db().doc(`billingUsers/${sourceUid}`); let until=0;
  await db().runTransaction(async t=>{const source=await t.get(sourceRef),recipient=await t.get(recipientRef); await t.get(oldBillingRef); const d=source.data(), expiry=d?.premiumUntil instanceof Timestamp?d.premiumUntil.toMillis():0; if(!d||d.codeHash!==hash||d.status!=='available'||expiry<=now||d.uid===who.uid) throw new Error('Transfer code is invalid, expired, or already used.'); const existing=recipient.data()?.premiumUntil instanceof Timestamp?recipient.data().premiumUntil.toMillis():0; until=Math.max(expiry,existing); t.update(sourceRef,{status:'claimed',claimedBy:who.uid,claimedAt:Timestamp.fromMillis(now)}); t.set(recipientRef,{plan:'pro',premiumUntil:Timestamp.fromMillis(until),updatedAt:Timestamp.fromMillis(now),recoveredFrom:sourceUid},{merge:true}); t.set(oldBillingRef,{plan:'free',premiumUntil:Timestamp.fromMillis(now),updatedAt:Timestamp.fromMillis(now),transferredTo:who.uid},{merge:true}); });
  const auth=getAuth(adminApp()), oldUser=await auth.getUser(sourceUid), oldClaims={...(oldUser.customClaims??{})}; for(const k of ['premium','pothubPro','pothubPlan','plan','pothubProUntil']) delete oldClaims[k]; await auth.setCustomUserClaims(sourceUid,oldClaims); const newUser=await auth.getUser(who.uid); await auth.setCustomUserClaims(who.uid,{...(newUser.customClaims??{}),...premiumClaims(until)});
  return {premium:true,premiumUntil:new Date(until).toISOString(),plan:'Premium',message:'Premium transferred successfully. The original account can no longer use this transferred access.'};
}
export async function billingStatus(who: Identity) { const snap = await db().doc(`billingUsers/${who.uid}`).get(); const d = snap.data(); const until = d?.premiumUntil instanceof Timestamp ? d.premiumUntil.toMillis() : 0; const active = d?.plan === 'pro' && until > Date.now(); let claimActive = false; let claimUntil = 0; try { const user = await getAuth(adminApp()).getUser(who.uid); const claims = user.customClaims ?? {}; claimUntil = claimToMs(claims.pothubProUntil); claimActive = (claims.premium === true || claims.pothubPro === true || claims.plan === 'pro' || claims.pothubPlan === 'pro') && (!claimUntil || claimUntil > Date.now()); } catch { /* Billing record remains authoritative. */ } const premium = d ? active : claimActive; const expiry = d ? active ? until : null : claimActive ? claimUntil || null : null; return { plan: premium ? 'pro' : 'free', premium, premiumUntil: expiry ? new Date(expiry).toISOString() : null, plans: billingConfig().plans, configured: billingConfig().configured, apiVersion:'v4' }; }
export async function handleWebhook(body: Record<string, any>, signature: string | undefined) {
  assertConfigured(); if (!FLW_WEBHOOK_HASH || !signature || !safeEq(signature, FLW_WEBHOOK_HASH)) throw new Error('Invalid webhook signature.');
  const data=body.data??{},id=String(data.id??''),reference=String(data.reference??data.tx_ref??'');if(!validRef(reference)||!validChargeId(id))return {ignored:true};
  const snap=await db().doc(`billingTransactions/${reference}`).get(),d=snap.data();if(!d||d.status==='verified'||!['succeeded','successful'].includes(String(data.status??'')))return {ignored:true};
  return verifyAndActivate(String(d.uid),id,reference);
}
