const $ = s => document.querySelector(s);
const STORE='career-dashboard-tracking-v1';
const state={jobs:[],saved:{},filter:'all',query:'',sort:'priority',loaded:false};
const safeUrl=v=>{try{let u=new URL(v);return ['https:','http:'].includes(u.protocol)?u.href:null}catch{return null}};
const asText=v=>v==null?'':String(v);
const date=v=>v?new Date(v).toLocaleDateString('en-CA',{year:'numeric',month:'short',day:'numeric'}):'Unknown';
const formatSalary=j=>{const a=j.salary_minimum,b=j.salary_maximum,c=j.salary_currency||'';if(a==null&&b==null)return 'Salary not published';return c+' '+[a,b].filter(v=>v!=null).map(v=>Number(v).toLocaleString('en-CA')).join('–')};
const clean=x=>{try{return JSON.parse(localStorage.getItem(STORE)||'{}')}catch{return {}}};
state.saved=clean();
function status(id){return state.saved[id]?.status||'new'}
function persist(id,change){state.saved[id]={...state.saved[id],...change,updatedAt:new Date().toISOString()};localStorage.setItem(STORE,JSON.stringify(state.saved));render()}
function derive(raw){const included=[...(raw.verified_listings||[]),...(raw.eligibility_review||[]),...(raw.pending_evaluation||[]),...(raw.locally_ranked_opportunities||[]),...(raw.new_opportunities||[]),...(raw.recommendations||[])];const map=new Map();for(const j of included){const key=asText(j.id||j.posting_url||j.application_url);if(!key)continue;const current=map.get(key)||{};map.set(key,{...current,...j,id:key});}return [...map.values()];}
function priority(j){const s=asText(j.local_priority).toLowerCase();return s.includes('high')?3:s.includes('medium')?2:s.includes('low')?1:0;}
function elt(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=asText(txt);return n}
function makeButton(label,handler,cls=''){const n=elt('button',cls,label);n.type='button';n.addEventListener('click',handler);return n}
function render(){const list=$('#job-list');list.replaceChildren();const counts={total:state.jobs.length,saved:0,applied:0,interview:0};for(const j of state.jobs){const s=status(j.id);if(s==='saved')counts.saved++;if(s==='applied')counts.applied++;if(s==='interview')counts.interview++;}
for(const [k,v] of Object.entries(counts))$('#stat-'+k).textContent=v.toLocaleString();
const q=state.query.trim().toLowerCase();let jobs=state.jobs.filter(j=>{const s=status(j.id);if(state.filter==='saved'&&s!=='saved')return false;if(state.filter==='applied'&&s!=='applied'&&s!=='interview')return false;if(state.filter==='new'&&(s==='dismissed'||s==='applied'||s==='interview'))return false;if(state.filter==='dismissed'&&s!=='dismissed')return false;if(q&&!([j.title,j.employer,j.location_raw,j.local_priority].join(' ').toLowerCase().includes(q)))return false;return true});
jobs.sort((a,b)=>state.sort==='recent'?asText(b.first_seen_at).localeCompare(asText(a.first_seen_at)):priority(b)-priority(a)||asText(a.employer).localeCompare(asText(b.employer)));
$('#result-count').textContent=jobs.length+' '+(jobs.length===1?'role':'roles');
if(!jobs.length){const e=elt('div','empty','No roles match these filters. Try another view or load a fresh private report.');list.append(e);return;}
for(const j of jobs){const article=elt('article','job-card');const header=elt('div','job-header');const left=elt('div');left.append(elt('p','employer',j.employer||'Employer unknown'),elt('h3','job-title',j.title||'Untitled role'));header.append(left);
const tag=elt('span','state-tag',status(j.id));header.append(tag);article.append(header);
const meta=elt('div','job-meta');for(const s of [j.location_raw||'Location unspecified',formatSalary(j),j.local_priority?'Priority: '+j.local_priority:null,j.last_successful_verification_at?'Verified '+date(j.last_successful_verification_at):null].filter(Boolean))meta.append(elt('span','meta-pill',s));article.append(meta);
if(j.reason||j.reasons||j.qualification_evidence){const detail=elt('p','job-detail',[j.reason,Array.isArray(j.reasons)?j.reasons.join(', '):null,Array.isArray(j.qualification_evidence)?j.qualification_evidence.slice(0,2).join(' · '):null].filter(Boolean).join(' · '));article.append(detail);}
const footer=elt('div','job-actions');
const url=safeUrl(j.application_url||j.posting_url);if(url){const link=elt('a','apply-link','View posting');link.href=url;link.target='_blank';link.rel='noopener noreferrer';footer.append(link);}
footer.append(makeButton('Save',()=>persist(j.id,{status:'saved'}),'action'),makeButton('Applied',()=>persist(j.id,{status:'applied'}),'action'),makeButton('Interview',()=>persist(j.id,{status:'interview'}),'action'),makeButton('Dismiss',()=>persist(j.id,{status:'dismissed'}),'action subtle'));article.append(footer);
const note=elt('label','note-label','Personal notes');const input=elt('textarea','note-input');input.rows=2;input.placeholder='Add interview dates, contacts, or next steps (saved in this browser)';input.value=state.saved[j.id]?.notes||'';input.addEventListener('change',()=>persist(j.id,{notes:input.value}));note.append(input);article.append(note);list.append(article);}
}
function loadData(raw){if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Expected a report JSON object.');state.jobs=derive(raw);state.loaded=true;$('#data-status').textContent='Report: '+date(raw.generated_at)+(state.jobs.length?' · '+state.jobs.length+' roles loaded':' · No eligible roles');$('#coverage').textContent=raw.coverage_counts?Object.entries(raw.coverage_counts).map(([k,v])=>k+': '+v).join(' · '):'Coverage not included in report';render()}
const TOKEN_STORE='career-dashboard-web-token-v1';
function rememberedToken(){try{return localStorage.getItem(TOKEN_STORE)||''}catch{return ''}}
function forgetToken(){try{localStorage.removeItem(TOKEN_STORE)}catch{}}
let token=rememberedToken(), generation=0, busy=false;
$('#remember-device').checked=Boolean(token);
async function startup(){
 if(!token){$('#data-status').textContent='Connect to your private GitHub report to begin.';render();return;}
 if(busy)return;
 const current=++generation, credential=token;
 busy=true;
 $('#data-status').textContent='Retrieving private report…';
 try{
 const response=await fetch('https://api.github.com/repos/AnnabelleClarkLepard/Career-Dashboard/contents/private-dashboard/latest-report.json',{headers:{Authorization:'Bearer '+credential,Accept:'application/vnd.github.raw+json'},cache:'no-store',redirect:'error'});
 if(current!==generation)return;
 if(response.status===401){forgetToken();token='';$('#remember-device').checked=false;throw Error('Token expired or invalid. Enter a new token.');}
 if(!response.ok)throw Error(response.status===404?'Report not found or token lacks access. Check repository permissions.':'GitHub returned '+response.status);
 const report=await response.json();
 if(current!==generation)return;
 loadData(report);
 if($('#remember-device').checked){try{localStorage.setItem(TOKEN_STORE,credential)}catch{$('#data-status').textContent+=' · Browser storage unavailable; token not remembered.';}}
 else forgetToken();
 $('#data-status').textContent+=' · Synced '+new Date().toLocaleTimeString();
 }catch(e){if(current===generation){$('#data-status').textContent='Private refresh failed: '+e.message;render();}}
 finally{if(current===generation)busy=false;}
}
$('#connect').addEventListener('submit',e=>{e.preventDefault();generation++;busy=false;forgetToken();token=$('#github-token').value.trim();$('#github-token').value='';startup()});
$('#remember-device').addEventListener('change',()=>{if(!$('#remember-device').checked)forgetToken();else if(token)startup()});
$('#refresh').addEventListener('click',startup);
$('#disconnect').addEventListener('click',()=>{generation++;busy=false;token='';forgetToken();$('#remember-device').checked=false;state.jobs=[];$('#coverage').textContent='';startup()});
window.addEventListener('storage',e=>{if(e.key===TOKEN_STORE&&!e.newValue&&token){generation++;busy=false;token='';$('#remember-device').checked=false;state.jobs=[];$('#coverage').textContent='';startup()}});
setInterval(()=>{if(token)startup()},300000);
$('#search').addEventListener('input',e=>{state.query=e.target.value;render()});
$('#view').addEventListener('change',e=>{state.filter=e.target.value;render()});
$('#sort').addEventListener('change',e=>{state.sort=e.target.value;render()});
$('#import').addEventListener('change',async e=>{try{const f=e.target.files?.[0];if(!f)return;loadData(JSON.parse(await f.text()));$('#import-error').textContent='';}catch(err){$('#import-error').textContent='Could not read report: '+err.message;}finally{e.target.value=''}});
$('#export').addEventListener('click',()=>{const payload=JSON.stringify({exported_at:new Date().toISOString(),tracking:state.saved},null,2);const u=URL.createObjectURL(new Blob([payload],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='career-dashboard-tracking.json';a.click();URL.revokeObjectURL(u)});
$('#import-tracking').addEventListener('change',async e=>{try{const f=e.target.files?.[0];if(!f)return;const input=JSON.parse(await f.text());if(!input.tracking||typeof input.tracking!=='object'||Array.isArray(input.tracking))throw Error('Invalid tracking backup');state.saved={...state.saved,...input.tracking};localStorage.setItem(STORE,JSON.stringify(state.saved));$('#import-error').textContent='Tracking backup imported.';render()}catch(err){$('#import-error').textContent='Import error: '+err.message}finally{e.target.value=''}});
startup();