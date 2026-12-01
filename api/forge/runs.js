import { applyCors, limited, reply } from '../_lib/http.js';
import { verifyIdToken } from '../_lib/auth.js';
import { reconcileFreeBuilds, freeBuildQuota } from '../_lib/firebase-admin.js';
const fail=(req,res,status,error)=>reply(req,res,status,{error});
const pro=(who)=>{const c=who?.claims||{};const until=Number(c.pothubProUntil||0);const end=until>1e11?until:until*1000;return (c.premium===true||c.pothubPro===true||c.plan==='pro'||c.pothubPlan==='pro')&&(!end||end>Date.now());};
const owns=(run,uid)=>String(run.display_title||run.name||'').startsWith(`Forge ${uid} ·`);
export default async function handler(req,res){
 if(req.method==='OPTIONS'){applyCors(req,res);res.statusCode=204;return res.end();}
 if(req.method!=='GET')return fail(req,res,405,'GET only.');
 try{
  const who=await verifyIdToken(req.headers.authorization);if(!who)return fail(req,res,401,'Sign in again to view cloud builds.');
  if(limited(`forge-runs:${who.uid}`,20))return fail(req,res,429,'Build history refresh limit reached. Wait a minute and retry.');
  const repo=String(process.env.POTHUB_FORGE_REPOSITORY||'').trim(),token=String(process.env.POTHUB_FORGE_GITHUB_TOKEN||'').trim();
  if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||!token)return fail(req,res,503,'Forge is not configured on the server. In Vercel, set POTHUB_FORGE_REPOSITORY (owner/name) and POTHUB_FORGE_GITHUB_TOKEN (Actions: write), then redeploy.');
  const r=await fetch(`https://api.github.com/repos/${repo}/actions/workflows/pothub-forge-free-worker.yml/runs?per_page=100`,{headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(8000)});
  if(!r.ok)return fail(req,res,502,`GitHub could not load Forge runs (${r.status}).`);
  const j=await r.json(),rows=j.workflow_runs||[],premium=pro(who);let quota={successful:0,active:0,remaining:5,limit:5};
  if(!premium){try{quota=await reconcileFreeBuilds(who.uid,rows);}catch(e){return fail(req,res,503,e?.message||'Free build quota storage is unavailable.');}}
  const visible=premium?rows:rows.filter(x=>owns(x,who.uid));
  return reply(req,res,200,{repository:repo,premium,freeBuildLimit:quota.limit,freeBuildsUsed:quota.successful,freeBuildsActive:quota.active,freeBuildsRemaining:quota.remaining,runs:visible.map(x=>({id:x.id,title:x.display_title||x.name||`Build #${x.run_number}`,status:x.status,conclusion:x.conclusion,url:x.html_url,createdAt:x.created_at,branch:x.head_branch,runNumber:x.run_number,attempt:x.run_attempt}))});
 }catch(e){return fail(req,res,502,e?.name==='TimeoutError'?'Forge build history timed out. Retry.':'Could not load Forge build history.');}
}
