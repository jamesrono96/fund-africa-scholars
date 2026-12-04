/* Admin dashboard. API remains inactive until a development backend is configured. */
(() => {
"use strict";
const API_BASE=window.FAS_API_BASE||"https://api.fundafricascholars.com";
const $=id=>document.getElementById(id);
const loginPanel=$("login-panel"),adminPanel=$("admin-panel"),form=$("scholarship-form");
let records=[];
let usersOffset=0,auditOffset=0;
const pageSize=25;
function membershipText(u){
 // The server decides entitlement (payment verified, not refunded, not expired); this only words it.
 const e=u.membership_entitlement;
 if(!u.membership_status)return "No membership";
 const names={monthly:"Monthly Premium",annual:"Annual Premium",lifetime:"Lifetime (legacy, no longer offered)"};
 const plan=names[u.membership_type]||("Unrecognised plan: "+u.membership_type);
 const day=String((e&&e.expires_at)||u.membership_ends_at||"").slice(0,10);
 if(!e)return plan+" · Unverified · entitlement could not be confirmed";
 switch(e.state){
  case "active":return plan+" · Active · paid and verified · expires "+day;
  case "active_legacy":return plan+" · Active · paid and verified · no expiry";
  case "expired":return plan+" · Inactive · expired"+(day?" "+day:"");
  case "not_started":return plan+" · Inactive · term has not started";
  case "refunded":return plan+" · Inactive · payment refunded";
  case "revoked":return plan+" · Inactive · revoked";
  case "unverified":return plan+" · Unverified · no verified payment at the plan price"+(u.payment_status?" (payment "+u.payment_status+")":"");
  default:return plan+" · Inactive · entitlement could not be confirmed";
 }
}
function renderUsers(data){
 const body=$("admin-users");body.replaceChildren();
 for(const u of data.users||[]){
  const tr=document.createElement("tr");
  tr.append(cell((u.full_name||"Unnamed student")+" · "+u.email),cell(u.country_of_residence),cell(u.role),cell(u.email_verified_at?"Verified":"Not verified"),cell(membershipText(u)),cell(u.created_at));
  body.append(tr);
 }
 if(!body.children.length){const tr=document.createElement("tr"),td=cell("No student accounts found.");td.colSpan=6;tr.append(td);body.append(tr);}
 $("users-previous").disabled=usersOffset===0;$("users-next").disabled=!data.has_more;
 msg("users-message",(data.count||0)+" account(s) shown · offset "+usersOffset+".");
}
async function loadUsers(){
 try{const data=await api("/api/admin/users?limit="+pageSize+"&offset="+usersOffset);renderUsers(data);}
 catch(error){msg("users-message",error.message,"error");}
}
function renderAudit(data){
 const body=$("admin-audit");body.replaceChildren();
 for(const a of data.audit_logs||[]){
  let details="";try{details=JSON.stringify(JSON.parse(a.details_json||"{}"));}catch{details="Details unavailable";}
  const tr=document.createElement("tr");
  tr.append(cell(a.created_at),cell(a.actor_name?(a.actor_name+" · "+a.actor_email):a.actor_email),cell(a.action),cell((a.target_type||"")+" · "+(a.target_id||"")),cell(details));
  body.append(tr);
 }
 if(!body.children.length){const tr=document.createElement("tr"),td=cell("No audit events found.");td.colSpan=5;tr.append(td);body.append(tr);}
 $("audit-previous").disabled=auditOffset===0;$("audit-next").disabled=!data.has_more;
 msg("audit-message",(data.count||0)+" event(s) shown · offset "+auditOffset+".");
}
async function loadAudit(){
 try{const data=await api("/api/admin/audit-logs?limit="+pageSize+"&offset="+auditOffset);renderAudit(data);}
 catch(error){msg("audit-message",error.message,"error");}
}
$("users-refresh").addEventListener("click",()=>{usersOffset=0;loadUsers();});
$("users-previous").addEventListener("click",()=>{usersOffset=Math.max(0,usersOffset-pageSize);loadUsers();});
$("users-next").addEventListener("click",()=>{usersOffset+=pageSize;loadUsers();});
$("audit-refresh").addEventListener("click",()=>{auditOffset=0;loadAudit();});
$("audit-previous").addEventListener("click",()=>{auditOffset=Math.max(0,auditOffset-pageSize);loadAudit();});
$("audit-next").addEventListener("click",()=>{auditOffset+=pageSize;loadAudit();});

function msg(id,text,type=""){const el=$(id);el.textContent=text;el.className="message"+(type?" "+type:"");}
async function api(path,options={}){
 const response=await fetch(API_BASE+path,{method:options.method||"GET",credentials:"include",headers:options.body?{"Content-Type":"application/json"}:{},body:options.body?JSON.stringify(options.body):undefined});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||"Request failed.");
 return data;
}
function splitCsv(value){return value.split(",").map(x=>x.trim()).filter(Boolean);}
function formData(){
 return {title:$("title").value.trim(),public_title:$("public-title").value.trim(),provider:$("provider").value.trim(),destination_country:$("destination").value.trim(),study_levels:splitCsv($("levels").value),subject_areas:splitCsv($("subjects").value),funding_type:$("funding").value,funding_details:$("funding-details").value.trim(),eligibility_summary:$("eligibility").value.trim(),application_deadline:$("deadline").value,official_url:$("official-url").value.trim(),source_checked_at:$("checked").value,verification_status:$("verification").value,publication_status:$("publication").value};
}
function clearForm(){
 form.reset();$("record-id").value="";$("checked").value=new Date().toISOString().slice(0,10);$("form-title").textContent="Add scholarship";$("save-button").textContent="Save scholarship";msg("form-message","");
}
function fillForm(item){
 $("record-id").value=item.id;$("title").value=item.title;$("public-title").value=item.public_title||"Scholarship opportunity";$("provider").value=item.provider;$("destination").value=item.destination_country;
 $("levels").value=JSON.parse(item.study_levels||"[]").join(", ");$("subjects").value=JSON.parse(item.subject_areas||"[]").join(", ");
 $("funding").value=item.funding_type;$("funding-details").value=item.funding_details||"";$("eligibility").value=item.eligibility_summary;
 $("deadline").value=item.application_deadline||"";$("checked").value=item.source_checked_at;$("official-url").value=item.official_url;
 $("verification").value=item.verification_status;$("publication").value=item.publication_status;
 $("form-title").textContent="Edit scholarship";$("save-button").textContent="Update scholarship";window.scrollTo({top:0,behavior:"smooth"});
}
function cell(text){const td=document.createElement("td");td.textContent=text||"—";return td;}
async function renderFieldReviews(candidate,container){
 let extracted={};try{extracted=JSON.parse(candidate.extracted_data_json||"{}");}catch{}
 const groups=[];
 const rule=extracted.structured_suggestions||{};
 for(const [key,items] of [["funding",rule.funding],["study_levels",rule.study_levels],["eligibility",rule.eligibility],["deadlines",rule.deadline_phrases]]){
  for(const item of Array.isArray(items)?items:[])groups.push({field:key,value:typeof item==="string"?item:item.value,evidence:typeof item==="string"?item:item.evidence,confidence:item.confidence||"rule-based"});
 }
 const ai=extracted.ai_review||{};
 for(const key of ["funding","study_levels","eligibility","deadlines"]){
  for(const item of Array.isArray(ai[key])?ai[key]:[])groups.push({field:key,value:item.value,evidence:item.evidence,confidence:item.confidence||"low",origin:"AI"});
 }
 const wrap=document.createElement("details");wrap.style.marginTop="8px";
 const heading=document.createElement("summary");heading.textContent="Review individual extracted fields ("+groups.length+")";wrap.append(heading);
 const list=document.createElement("div");list.style.marginTop="8px";
 if(!groups.length){const note=document.createElement("p");note.textContent="No structured field suggestions yet. Run Extract details or AI-assisted review first.";list.append(note);}
 groups.forEach((item,index)=>{
  if(!item.value||!item.evidence)return;
  const card=document.createElement("div");card.style.borderTop="1px solid #ddd";card.style.padding="8px 0";
  const label=document.createElement("strong");label.textContent=item.field.replace("_"," ")+" · "+(item.origin||"rule-based")+" · "+item.confidence;card.append(label);
  const value=document.createElement("p");value.textContent="Suggestion: "+item.value;card.append(value);
  const evidence=document.createElement("p");evidence.textContent="Evidence: “"+item.evidence+"”";card.append(evidence);
  const decision=document.createElement("span");decision.style.marginRight="8px";
  for(const choice of ["approved","rejected","needs_follow_up"]){
   const button=document.createElement("button");button.className="btn "+(choice==="rejected"?"danger":"secondary");button.type="button";button.textContent=choice==="approved"?"Approve evidence":choice==="rejected"?"Reject suggestion":"Needs follow-up";button.style.margin="3px";
   button.addEventListener("click",async()=>{
    button.disabled=true;
    try{
     const result=await api("/api/admin/discovery/candidates/"+candidate.id+"/field-reviews",{method:"POST",body:{field_key:item.field,suggested_value:item.value,evidence_text:item.evidence,source_url:candidate.official_url,decision:choice}});
     decision.textContent="Recorded: "+choice.replaceAll("_"," ")+". "+result.message;msg("candidate-message",result.message,"success");
    }catch(error){msg("candidate-message",error.message,"error");button.disabled=false;}
   });
   decision.append(button);
  }
  card.append(decision);list.append(card);
 });
 const historyButton=document.createElement("button");historyButton.className="btn secondary";historyButton.type="button";historyButton.textContent="View field review history";historyButton.style.marginTop="8px";
 historyButton.addEventListener("click",async()=>{
  try{const data=await api("/api/admin/discovery/candidates/"+candidate.id+"/field-reviews");const history=document.createElement("pre");history.style.whiteSpace="pre-wrap";history.style.fontSize="12px";history.textContent=JSON.stringify(data.reviews||[],null,2);list.append(history);historyButton.disabled=true;}
  catch(error){msg("candidate-message",error.message,"error");}
 });
 list.append(historyButton);wrap.append(list);container.append(wrap);
}


const verificationItems=[
 ["official_source","Official source and provider identity"],
 ["current_intake","Current application intake is open/current"],
 ["eligible_nationalities","Eligible nationalities, including African applicants"],
 ["study_level","Eligible study level and programme"],
 ["funding_terms","Funding coverage, amounts and conditions"],
 ["application_deadline","Application deadline and time zone"],
 ["application_route","Official application route and requirements"]
];
async function checklistPanel(item,host){
 const details=document.createElement("details");details.style.marginTop="8px";
 const summary=document.createElement("summary");summary.textContent="Verification checklist";details.append(summary);
 const form=document.createElement("div");form.style.minWidth="280px";form.style.padding="8px 0";
 let existing={};try{const data=await api("/api/admin/scholarships/"+item.id+"/verification-checklist");for(const c of data.checks||[])existing[c.check_key]=c;}catch(error){msg("list-message",error.message,"error");}
 const completed=verificationItems.filter(([key])=>existing[key]&&["confirmed","not_applicable"].includes(existing[key].decision)&&existing[key].evidence_url&&existing[key].evidence_excerpt).length;
 const progress=document.createElement("p");progress.className="help";progress.setAttribute("role","status");
 progress.textContent=completed+"/7 evidence checks complete"+(completed===7?" · ready for manual verification review":" · verification and publication remain blocked");
 progress.style.fontWeight="700";progress.style.margin="8px 0";
 summary.textContent="Verification checklist · "+completed+"/7 complete";
 details.append(progress);
 const controls=[];
 const actionArea=document.createElement("div");actionArea.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px";
 function renderStatusAction(count){
  actionArea.replaceChildren();
  if(count!==7)return;
  if(item.verification_status!=="verified"){
   const verify=document.createElement("button");verify.className="btn secondary";verify.type="button";verify.textContent="Mark verified";
   verify.addEventListener("click",async()=>{verify.disabled=true;try{await api("/api/admin/scholarships/"+item.id,{method:"PATCH",body:{verification_status:"verified"}});await Promise.all([loadRecords(),loadCandidates()]);msg("list-message","Scholarship verified. It remains a draft until you publish it separately.","success");}catch(error){msg("list-message",error.message,"error");verify.disabled=false;}});
   actionArea.append(verify);
  }else if(item.publication_status!=="published"){
   const publish=document.createElement("button");publish.className="btn";publish.type="button";publish.textContent="Publish separately";
   publish.addEventListener("click",async()=>{if(!confirm("Publish this verified scholarship? Its public title and eligibility summary will be visible to everyone."))return;publish.disabled=true;try{await api("/api/admin/scholarships/"+item.id,{method:"PATCH",body:{publication_status:"published"}});await Promise.all([loadRecords(),loadCandidates()]);msg("list-message","Scholarship published to the public directory.","success");}catch(error){msg("list-message",error.message,"error");publish.disabled=false;}});
   actionArea.append(publish);
  }
 }
 renderStatusAction(completed);
 for(const [key,label] of verificationItems){
  const section=document.createElement("div");section.style.borderTop="1px solid #ddd";section.style.padding="8px 0";
  const title=document.createElement("strong");title.textContent=label;section.append(title);
  const select=document.createElement("select");for(const [v,t] of [["needs_follow_up","Needs follow-up"],["confirmed","Confirmed"],...(key==="application_deadline"?[["not_applicable","Not applicable — no deadline published"]]:[])]){const o=document.createElement("option");o.value=v;o.textContent=t;select.append(o);}
  const url=document.createElement("input");url.type="url";url.placeholder="Official evidence URL";url.style.width="100%";url.style.marginTop="5px";
  const excerpt=document.createElement("textarea");excerpt.placeholder="Quote or concise evidence excerpt from the official page";excerpt.maxLength=1200;excerpt.style.width="100%";excerpt.style.marginTop="5px";excerpt.rows=2;
  const notes=document.createElement("input");notes.placeholder="Reviewer notes (optional)";notes.maxLength=1200;notes.style.width="100%";notes.style.marginTop="5px";
  if(existing[key]){select.value=existing[key].decision;url.value=existing[key].evidence_url;excerpt.value=existing[key].evidence_excerpt;notes.value=existing[key].reviewer_notes||"";}
  section.append(select,url,excerpt,notes);form.append(section);controls.push({key,select,url,excerpt,notes});
 }
 const save=document.createElement("button");save.className="btn secondary";save.type="button";save.textContent="Save all checklist items";
 save.addEventListener("click",async()=>{
  save.disabled=true;
  try{
   for(const c of controls){
    if(!c.url.value.trim()||!c.excerpt.value.trim())throw new Error("Add an official evidence URL and excerpt for all seven checklist items.");
    await api("/api/admin/scholarships/"+item.id+"/verification-checklist",{method:"POST",body:{check_key:c.key,decision:c.select.value,evidence_url:c.url.value.trim(),evidence_excerpt:c.excerpt.value.trim(),reviewer_notes:c.notes.value.trim()}});
   }
   await Promise.all([loadRecords(),loadCandidates()]);
   msg("candidate-message","All seven evidence checks saved. Review them, then mark the scholarship verified and publish it as a separate action.","success");
  }catch(error){msg("list-message",error.message+" Any earlier checklist items in this save were retained; reopen the checklist to review progress.","error");}
  finally{save.disabled=false;}
 });
 form.append(save);details.append(form);host.append(details);host.append(actionArea);
}
function render(){
 const body=$("records");body.replaceChildren();
 if(!records.length){const tr=document.createElement("tr"),td=cell("No scholarship records yet.");td.colSpan=6;tr.append(td);body.append(tr);return;}
 for(const item of records){
  const tr=document.createElement("tr");
  const name=cell(item.title+" · "+item.provider);tr.append(name,cell(item.destination_country),cell(item.application_deadline),cell(item.verification_status),cell(item.publication_status));
  const actions=cell("");
  const edit=document.createElement("button");edit.className="btn secondary";edit.type="button";edit.textContent="Edit";edit.addEventListener("click",()=>fillForm(item));
  const archive=document.createElement("button");archive.className="btn danger";archive.type="button";archive.textContent="Archive";archive.style.marginLeft="6px";archive.addEventListener("click",()=>archiveRecord(item.id));
  actions.append(edit,archive);checklistPanel(item,actions);tr.append(actions);body.append(tr);
 }
}
async function loadRecords(){
 if(!API_BASE){msg("list-message","Preview only: connect a development API to load records.");return;}
 msg("list-message","Loading…");
 try{const data=await api("/api/admin/scholarships");records=data.scholarships||[];render();msg("list-message",records.length+" record(s) loaded.","success");}
 catch(error){msg("list-message",error.message,"error");}
}
async function archiveRecord(id){
 if(!confirm("Archive this scholarship? It will no longer appear in the public directory."))return;
 try{await api("/api/admin/scholarships/"+id,{method:"DELETE"});await loadRecords();}
 catch(error){msg("list-message",error.message,"error");}
}
$("login-form").addEventListener("submit",async event=>{
 event.preventDefault();if(!API_BASE){msg("login-message","Admin sign-in is not active until the backend is configured.","error");return;}
 try{await api("/api/auth/login",{method:"POST",body:{email:$("email").value.trim(),password:$("password").value}});const me=await api("/api/auth/me");if(me.user.role!=="admin")throw new Error("This account does not have administrator permissions.");loginPanel.classList.add("hidden");adminPanel.classList.remove("hidden");await loadCandidates();await loadUsers();await loadAudit();}
 catch(error){msg("login-message",error.message,"error");}
});
form.addEventListener("submit",async event=>{
 event.preventDefault();if(!API_BASE){msg("form-message","Save is disabled until the development backend is connected.","error");return;}
 const id=$("record-id").value;const button=$("save-button");button.disabled=true;msg("form-message","Saving…");
 try{await api(id?"/api/admin/scholarships/"+id:"/api/admin/scholarships",{method:id?"PATCH":"POST",body:formData()});clearForm();msg("form-message","Scholarship saved.","success");await loadRecords();}
 catch(error){msg("form-message",error.message,"error");}
 finally{button.disabled=false;}
});
$("reset-button").addEventListener("click",clearForm);
$("refresh-button").addEventListener("click",loadRecords);
$("logout-button").addEventListener("click",async()=>{
 try{await api("/api/auth/logout",{method:"POST"});}catch{}
 adminPanel.classList.add("hidden");loginPanel.classList.remove("hidden");$("password").value="";msg("login-message","Signed out.");
});
clearForm();

let sourceEditingId=null;
function resetSourceForm(){sourceEditingId=null;$("source-form").reset();$("source-domain").disabled=false;$("source-url").disabled=false;$("source-frequency").value="14";$("source-save").textContent="Register source";}
async function loadSources(){
 if(!API_BASE){msg("source-message","Preview only: backend is not configured.");return;}
 try{const data=await api("/api/admin/discovery/sources");const body=$("sources");body.replaceChildren();for(const s of data.sources||[]){const tr=document.createElement("tr");for(const value of [s.name,s.official_domain,s.source_type,s.country,s.last_checked_at||"Never"])tr.append(cell(value));const action=cell("");const edit=document.createElement("button");edit.className="btn secondary";edit.type="button";edit.textContent="Edit";edit.addEventListener("click",()=>{sourceEditingId=s.id;$("source-domain").disabled=true;$("source-url").disabled=true;$("source-name").value=s.name;$("source-domain").value=s.official_domain;$("source-url").value=s.source_url;$("source-type").value=s.source_type;$("source-country").value=s.country||"";$("source-frequency").value=s.check_frequency_days;$("source-notes").value=s.notes||"";$("source-save").textContent="Save source changes";$("source-name").focus();});action.append(edit);const toggle=document.createElement("button");toggle.className="btn "+(s.is_active?"danger":"secondary");toggle.type="button";toggle.textContent=s.is_active?"Deactivate":"Reactivate";toggle.addEventListener("click",async()=>{if(!confirm((s.is_active?"Deactivate":"Reactivate")+" this source? "+(s.is_active?"It will no longer be scanned.":"It will become available for manual scans.")))return;toggle.disabled=true;try{await api("/api/admin/discovery/sources/"+s.id,{method:"PATCH",body:{is_active:!Boolean(s.is_active)}});msg("source-message","Source status updated.","success");await loadSources();}catch(error){msg("source-message",error.message,"error");toggle.disabled=false;}});action.append(toggle);if(s.is_active){const scan=document.createElement("button");scan.className="btn secondary";scan.type="button";scan.textContent="Check source";scan.addEventListener("click",()=>scanSource(s.id,scan));action.append(scan);}tr.append(action);body.append(tr);}msg("source-message",(data.sources||[]).length+" source(s) registered.","success");}
 catch(error){msg("source-message",error.message,"error");}
}
async function scanSource(id,button){if(!confirm("Fetch this registered official page now and look for scholarship-related links? Only same-domain links will enter the private review queue."))return;button.disabled=true;button.textContent="Checking…";try{const result=await api("/api/admin/discovery/sources/"+id+"/check",{method:"POST",body:{}});msg("source-message","Scan complete: "+result.candidates_found+" new candidate(s), "+result.duplicates+" duplicate(s). Nothing was published.","success");await loadCandidates();await loadRuns();await loadDiscoverySummary();}catch(error){msg("source-message",error.message,"error");}finally{button.disabled=false;button.textContent="Check source";}}
async function loadRuns(){if(!API_BASE)return;try{const data=await api("/api/admin/discovery/runs");const body=$("discovery-runs");if(!body)return;body.replaceChildren();for(const run of data.runs||[]){const tr=document.createElement("tr");for(const value of [run.source_name,run.status,run.started_at,run.candidates_found,run.error_summary])tr.append(cell(value));body.append(tr);}}catch(error){msg("candidate-message",error.message,"error");}}
async function loadDiscoverySummary(){
 if(!API_BASE){$("discovery-summary").textContent="Preview only: backend is not configured.";return;}
 try{
  const data=await api("/api/admin/discovery/summary");
  const sections=[
   ["Candidates",data.candidates||{},[["pending","Pending"],["needs_review","Needs review"],["accepted","Accepted"],["rejected","Rejected"],["duplicate","Duplicates"]]],
   ["Field reviews",data.field_reviews||{},[["approved","Approved"],["rejected","Rejected"],["needs_follow_up","Needs follow-up"]]],
   ["Discovery runs",data.runs||{},[["completed","Completed"],["failed","Failed"],["running","Running"]]]
  ];
  const host=$("discovery-summary");host.replaceChildren();
  for(const [title,counts,items] of sections){
   const card=document.createElement("div");card.style.background="#f7f8f2";card.style.border="1px solid #e3e9df";card.style.borderRadius="10px";card.style.padding="14px";
   const heading=document.createElement("strong");heading.textContent=title;card.append(heading);
   for(const [key,label] of items){const line=document.createElement("p");line.style.margin="5px 0";line.textContent=label+": "+(counts[key]||0);card.append(line);}
   host.append(card);
  }
  msg("summary-message","Discovery metrics refreshed.","success");
 }catch(error){msg("summary-message",error.message,"error");}
}

// One card per opportunity found on a registered official source. The administrator reads the
// findings, opens the official page, confirms the facts and then publishes or rejects it.
const REVIEW_LEVELS=["Undergraduate","Masters","PhD","Postdoctoral","Diploma","Certificate"];
const REVIEW_FUNDING=[["","Select funding type…"],["fully_funded","Fully funded"],["partially_funded","Partially funded"],["tuition_only","Tuition only"],["stipend","Stipend"]];
function reviewFindings(c){
 let data={};try{data=JSON.parse(c.extracted_data_json||"{}")||{};}catch{}
 const ai=data.ai_review||{},rule=data.structured_suggestions||{};
 const list=(...sources)=>sources.flatMap(items=>Array.isArray(items)?items.filter(item=>item&&typeof item.value==="string"):[]);
 return {
  report:ai.verification_report||null,
  funding:list(ai.funding,rule.funding),levels:list(ai.study_levels,rule.study_levels),
  eligibility:list(ai.eligibility,rule.eligibility),deadlines:list(ai.deadlines,rule.deadline_phrases),
  fundingSuggestion:typeof data.funding_type_suggestion==="string"?data.funding_type_suggestion:""
 };
}
function suggestLevels(items){
 const text=items.map(item=>item.value).join(" ").toLowerCase(),found=[];
 if(/undergraduate|bachelor/.test(text))found.push("Undergraduate");
 if(/master|postgraduate/.test(text))found.push("Masters");
 if(/phd|doctoral|doctorate/.test(text))found.push("PhD");
 if(/postdoctoral/.test(text))found.push("Postdoctoral");
 return found;
}
function suggestFunding(findings){
 if(REVIEW_FUNDING.some(([value])=>value&&value===findings.fundingSuggestion))return findings.fundingSuggestion;
 const text=findings.funding.map(item=>item.value).join(" ").toLowerCase();
 if(/fully funded|full scholarship/.test(text))return "fully_funded";
 if(/partially funded/.test(text))return "partially_funded";
 if(/tuition/.test(text))return "tuition_only";
 if(/stipend/.test(text))return "stipend";
 return "";
}
function reviewField(labelText,control){const wrap=document.createElement("div");wrap.className="field";const label=document.createElement("label");label.textContent=labelText;label.append(control);control.style.marginTop="4px";wrap.append(label);return wrap;}
function evidenceList(title,items){
 const box=document.createElement("div");const heading=document.createElement("strong");heading.textContent=title;box.append(heading);
 if(!items.length){const none=document.createElement("p");none.className="help";none.style.margin="4px 0 10px";none.textContent="Not found — check the official page.";box.append(none);return box;}
 for(const item of items.slice(0,4)){const quote=document.createElement("blockquote");quote.style.cssText="margin:4px 0 10px;padding-left:10px;border-left:3px solid #d8e2d2";quote.textContent=item.value+(item.evidence?" — “"+item.evidence+"”":"");box.append(quote);}
 return box;
}
function candidateCard(c){
 const findings=reviewFindings(c);
 const isPublished=c.scholarship_publication_status==="published";
 const card=document.createElement("article");card.dataset.candidateId=c.id;card.style.cssText="border:1px solid #e2e8df;border-radius:12px;padding:16px;background:#fff;display:grid;gap:10px;min-width:0";
 const title=document.createElement("h3");title.style.margin="0";title.textContent=c.title;card.append(title);
 const meta=document.createElement("p");meta.className="help";meta.style.margin="0";meta.textContent=[c.provider,c.destination_country,c.application_deadline?"Deadline: "+c.application_deadline:"Deadline not confirmed"].filter(Boolean).join(" · ");card.append(meta);
 const warnings=[];
 if(c.deadline_passed)warnings.push("This deadline has passed. Reject it unless the official page shows a new date.");
 if(c.possible_duplicate_of)warnings.push("Possible duplicate — "+c.possible_duplicate_of+".");
 if(c.latest_source_changed)warnings.push("The official page changed since the last check. Review it again.");
 for(const text of warnings){const warning=document.createElement("p");warning.setAttribute("role","note");warning.style.cssText="margin:0;padding:8px 10px;border-radius:8px;background:#fff4e0;border:1px solid #f0d6a3;color:#6b4a00";warning.textContent=text;card.append(warning);}
 if(c.summary){const summary=document.createElement("p");summary.style.margin="0";summary.textContent=c.summary;card.append(summary);}
 const link=document.createElement("a");link.href=c.official_url;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Open official scholarship page";card.append(link);
 const details=document.createElement("details");const caption=document.createElement("summary");caption.textContent=findings.report?"AI findings · "+(findings.report.evidence_items||0)+" evidence items":"Findings from the official page";details.append(caption);
 details.append(evidenceList("Funding",findings.funding),evidenceList("Study levels",findings.levels),evidenceList("Eligibility",findings.eligibility),evidenceList("Deadline",findings.deadlines));
 if(findings.report?.missing_items?.length){const missing=document.createElement("p");missing.textContent="AI could not confirm: "+findings.report.missing_items.join(", ");details.append(missing);}
 card.append(details);
 const status=document.createElement("p");status.className="help";status.style.margin="0";status.textContent=isPublished?"Published to students"+(c.scholarship_verification_status==="verified"?" · verified":" · not yet verified, so hidden from free visitors"):c.scholarship_verification_status==="verified"?"Verified · ready for separate publication":(c.review_status==="accepted"?(c.scholarship_id?"Accepted · draft saved; evidence checks still required":"Accepted · draft not yet created"):"Awaiting your review");card.append(status);
 if(c.review_status==="accepted"&&c.scholarship_id){
  const verificationHost=document.createElement("div");
  checklistPanel({id:c.scholarship_id,verification_status:c.scholarship_verification_status,publication_status:c.scholarship_publication_status},verificationHost);
  card.append(verificationHost);
 }
 const check=document.createElement("button");check.className="btn secondary";check.type="button";check.textContent=findings.report?"Run AI check again":"Run AI check";
 check.addEventListener("click",async()=>{check.disabled=true;check.textContent="Checking official page…";try{await api("/api/admin/discovery/candidates/"+c.id+"/ai-extract",{method:"POST",body:{}});await loadCandidates();msg("candidate-message","AI check finished. Nothing was published.","success");}catch(error){msg("candidate-message",error.message,"error");check.disabled=false;check.textContent="Run AI check";}});
 const reject=document.createElement("button");reject.className="btn secondary";reject.type="button";reject.textContent=isPublished?"Withdraw from students":"Reject";
 reject.addEventListener("click",async()=>{if(!confirm(isPublished?"Withdraw this scholarship from students? The record is kept as a draft.":"Reject this opportunity?"))return;reject.disabled=true;try{await api("/api/admin/discovery/candidates/"+c.id,{method:"PATCH",body:{review_status:"rejected",review_notes:"Rejected by administrator."}});await loadCandidates();msg("candidate-message",isPublished?"Withdrawn from students.":"Opportunity rejected.","success");}catch(error){msg("candidate-message",error.message,"error");reject.disabled=false;}});
 if(isPublished&&c.scholarship_verification_status==="verified"){const actions=document.createElement("div");actions.style.cssText="display:flex;gap:8px;flex-wrap:wrap";actions.append(reject);card.append(actions);return card;}
 const formEl=document.createElement("form");formEl.style.cssText="display:grid;gap:10px;border-top:1px solid #e2e8df;padding-top:12px";
 const intro=document.createElement("strong");intro.textContent=c.review_status==="accepted"&&c.scholarship_id?"Update the unpublished draft details. Complete the evidence checklist above, then verify and publish separately.":"Confirm these details and save an unpublished draft. Publication requires the separate seven-item evidence checklist.";formEl.append(intro);
 const publicTitle=document.createElement("input");publicTitle.maxLength=180;publicTitle.required=true;publicTitle.placeholder="e.g. Fully funded Masters scholarship in Public Health";publicTitle.value=c.scholarship_public_title||"";
 const destination=document.createElement("input");destination.maxLength=100;destination.required=true;destination.value=c.destination_country||"";
 const deadline=document.createElement("input");deadline.type="date";deadline.value=c.deadline_passed?"":(c.application_deadline||"");
 const funding=document.createElement("select");funding.required=true;for(const [value,label] of REVIEW_FUNDING){const option=document.createElement("option");option.value=value;option.textContent=label;funding.append(option);}funding.value=suggestFunding(findings);
 const fundingDetails=document.createElement("textarea");fundingDetails.maxLength=2000;fundingDetails.rows=2;fundingDetails.value=findings.funding.slice(0,3).map(item=>item.value).join("; ");
 const eligibility=document.createElement("textarea");eligibility.maxLength=3000;eligibility.rows=3;eligibility.required=true;eligibility.value=findings.eligibility.slice(0,3).map(item=>item.value).join(" ");
 const levelBox=document.createElement("fieldset");levelBox.style.cssText="border:0;padding:0;margin:0;display:flex;gap:12px;flex-wrap:wrap";const legend=document.createElement("legend");legend.textContent="Study levels";legend.style.cssText="font-size:12px;font-weight:750;padding:0;margin-bottom:4px";levelBox.append(legend);
 const suggested=suggestLevels(findings.levels),levelInputs=[];
 for(const level of REVIEW_LEVELS){const label=document.createElement("label");label.style.cssText="display:inline-flex;gap:6px;align-items:center";const input=document.createElement("input");input.type="checkbox";input.value=level;input.checked=suggested.includes(level);levelInputs.push(input);label.append(input,level);levelBox.append(label);}
 const grid=document.createElement("div");grid.className="grid";grid.append(reviewField("Public listing title (do not name the school/provider)",publicTitle),reviewField("Destination country",destination),reviewField("Application deadline (leave empty if none)",deadline),reviewField("Funding type",funding),reviewField("Funding details (Premium only)",fundingDetails));
 const eligibilityField=reviewField("Eligibility summary (shown to all visitors)",eligibility);
 const confirmLabel=document.createElement("label");confirmLabel.style.cssText="display:flex;gap:8px;align-items:flex-start";const confirmBox=document.createElement("input");confirmBox.type="checkbox";confirmBox.required=true;confirmLabel.append(confirmBox,"I opened the official page today and these details match it.");
 const accept=document.createElement("button");accept.className="btn";accept.type="submit";accept.textContent=c.review_status==="accepted"&&c.scholarship_id?"Save draft details":"Accept & save draft";
 const actions=document.createElement("div");actions.style.cssText="display:flex;gap:8px;flex-wrap:wrap";actions.append(accept,reject,check);
 formEl.append(grid,levelBox,eligibilityField,confirmLabel,actions);
 formEl.addEventListener("submit",async event=>{
  event.preventDefault();
  const levels=levelInputs.filter(input=>input.checked).map(input=>input.value);
  if(!levels.length){msg("candidate-message","Select at least one study level for “"+c.title+"”.","error");return;}
  accept.disabled=true;
  try{
   const alreadyAccepted=c.review_status==="accepted";
   if(!alreadyAccepted)await api("/api/admin/discovery/candidates/"+c.id,{method:"PATCH",body:{review_status:"accepted",review_notes:"Administrator reviewed the official page and accepted this candidate for draft preparation."}});
   let scholarshipId=c.scholarship_id||null;
   if(!scholarshipId){
    const draft=await api("/api/admin/discovery/candidates/"+c.id+"/create-draft",{method:"POST",body:{}});
    scholarshipId=draft.id;
   }
   await api("/api/admin/scholarships/"+scholarshipId,{method:"PATCH",body:{public_title:publicTitle.value.trim(),destination_country:destination.value.trim(),study_levels:levels,funding_type:funding.value,funding_details:fundingDetails.value.trim(),eligibility_summary:eligibility.value.trim(),application_deadline:deadline.value||null}});
   await Promise.all([loadCandidates(),loadRecords()]);
   msg("candidate-message",alreadyAccepted?"Draft details saved. Complete the seven evidence checks, then verify and publish separately.":"“"+c.title+"” was accepted and saved as an unpublished draft. Complete the evidence checklist shown on the candidate before verifying and publishing it separately.","success");
  }catch(error){await loadCandidates();await loadRecords();msg("candidate-message",error.message,"error");accept.disabled=false;}
 });
 card.append(formEl);return card;
}
async function loadCandidates(){
 if(!API_BASE){msg("candidate-message","Preview only: backend is not configured.");return;}
 try{
  const data=await api("/api/admin/discovery/candidates");
  const host=$("candidates");host.replaceChildren();
  const items=(data.candidates||[]).filter(c=>c.review_status!=="rejected"&&c.review_status!=="duplicate");
  if(!items.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="No new opportunities yet. Select Search for scholarships to check official sources.";host.append(empty);}
  const waiting=items.filter(c=>!(c.scholarship_publication_status==="published"&&c.scholarship_verification_status==="verified"));
  for(const c of [...waiting,...items.filter(c=>!waiting.includes(c))])host.append(candidateCard(c));
  msg("candidate-message",waiting.length+" opportunities ready for review · "+(items.length-waiting.length)+" published.","success");
 }catch(error){msg("candidate-message",error.message,"error");}
}

$("source-form").addEventListener("submit",async event=>{event.preventDefault();if(!API_BASE){msg("source-message","Registration is disabled until the backend is configured.","error");return;}const button=$("source-save");button.disabled=true;try{const editing=Boolean(sourceEditingId);const data=editing?{name:$("source-name").value,source_type:$("source-type").value,country:$("source-country").value,check_frequency_days:Number($("source-frequency").value),notes:$("source-notes").value}:{name:$("source-name").value,official_domain:$("source-domain").value,source_url:$("source-url").value,source_type:$("source-type").value,country:$("source-country").value,check_frequency_days:Number($("source-frequency").value),notes:$("source-notes").value};await api(editing?"/api/admin/discovery/sources/"+sourceEditingId:"/api/admin/discovery/sources",{method:editing?"PATCH":"POST",body:data});resetSourceForm();msg("source-message",editing?"Source settings updated.":"Official source registered. No scan was started.","success");await loadSources();}catch(error){msg("source-message",error.message,"error");}finally{button.disabled=false;}});
$("source-refresh").addEventListener("click",loadSources);
$("source-form").addEventListener("reset",()=>{if(sourceEditingId){sourceEditingId=null;$("source-save").textContent="Register source";}});
$("candidate-refresh").addEventListener("click",loadCandidates);
$("ai-search-now").addEventListener("click",async()=>{const button=$("ai-search-now");button.disabled=true;button.textContent="Searching official sources…";try{const result=await api("/api/admin/discovery/search",{method:"POST",body:{}});const total=(result.results||[]).reduce((n,item)=>n+(item.candidates_found||0),0);await loadCandidates();msg("candidate-message","Search complete. "+total+" new links found across "+(result.checked||0)+" official sources. Nothing was published.","success");}catch(error){msg("candidate-message",error.message,"error");}finally{button.disabled=false;button.textContent="Search for scholarships";}});

// Keep the owner workflow focused: advanced source setup and raw record tables stay hidden.
for(const id of ["source-form","discovery-runs","records"]){
 const panel=$(id)?.closest(".panel");if(panel)panel.hidden=true;
}
// Sign out stays reachable: move it out of the hidden records panel into the inbox actions.
$("ai-scholarship-inbox")?.querySelector(".actions")?.append($("logout-button"));
const manualForm=$("scholarship-form");if(manualForm?.closest(".panel"))manualForm.closest(".panel").hidden=true;
const originalLoadRecords=loadRecords;
const loadRecordsWithDiscovery=async()=>{await originalLoadRecords();await loadSources();await loadCandidates();await loadRuns();};
})();