/* Admin dashboard. API remains inactive until a development backend is configured. */
(() => {
"use strict";
const API_BASE=window.FAS_API_BASE||"https://api.fundafricascholars.com";
const $=id=>document.getElementById(id);
const loginPanel=$("login-panel"),adminPanel=$("admin-panel"),form=$("scholarship-form");
let records=[];
let usersOffset=0,auditOffset=0,subscriptionsOffset=0;
const pageSize=25;
function renderUsers(data){
 const body=$("admin-users");body.replaceChildren();
 for(const u of data.users||[]){
  const tr=document.createElement("tr");
  tr.append(cell((u.full_name||"Unnamed student")+" · "+u.email),cell(u.country_of_residence),cell(u.role),cell(u.email_verified_at?"Verified":"Not verified"),cell(u.membership_status?(u.membership_type+" · "+u.membership_status):"No membership"),cell(u.created_at));
  body.append(tr);
 }
 if(!body.children.length){const tr=document.createElement("tr"),td=cell("No student accounts found.");td.colSpan=7;tr.append(td);body.append(tr);}
 $("users-previous").disabled=usersOffset===0;$("users-next").disabled=!data.has_more;
 msg("users-message",(data.count||0)+" account(s) shown · offset "+usersOffset+".");
}
async function loadUsers(){
 try{const data=await api("/api/admin/users?limit="+pageSize+"&offset="+usersOffset);renderUsers(data);}
 catch(error){msg("users-message",error.message,"error");}
}
function renderSubscriptions(data){
 const body=$("admin-subscriptions");body.replaceChildren();
 for(const s of data.subscriptions||[]){
  const tr=document.createElement("tr");
  const amount=(s.currency==="USD"?"$":"KSh ")+(s.amount_minor/100).toFixed(2);
  tr.append(cell((s.full_name||"Student")+" · "+s.email),cell(s.plan_key),cell(amount+" "+s.currency),cell(s.status+(s.cancel_at_period_end?" · will not renew":"")),cell(s.current_period_end),cell(s.successful_payments));
  const action=document.createElement("td");
  if(s.can_cancel){
   const button=document.createElement("button");button.type="button";button.className="btn secondary";button.textContent="Cancel renewal";button.dataset.cancelSubscription=s.id;
   action.append(button);
  }else action.textContent="—";
  tr.append(action);body.append(tr);
 }
 if(!body.children.length){const tr=document.createElement("tr"),td=cell("No subscriptions found.");td.colSpan=6;tr.append(td);body.append(tr);}
 $("subscriptions-previous").disabled=subscriptionsOffset===0;
 $("subscriptions-next").disabled=!data.has_more;
 msg("subscriptions-message",(data.count||0)+" subscription(s) shown · offset "+subscriptionsOffset+".");
}
async function cancelSubscription(id){
 if(!window.confirm("Cancel future renewals for this subscription? The student keeps Premium access until the paid period ends."))return;
 try{
  await api("/api/admin/subscriptions/"+encodeURIComponent(id)+"/cancel",{method:"POST"});
  msg("subscriptions-message","Future renewals cancelled. Refreshing subscription list.");
  await loadSubscriptions();
 }catch(error){msg("subscriptions-message",error.message,"error");}
}
async function loadSubscriptions(){
 try{
  const data=await api("/api/admin/subscriptions?limit="+pageSize+"&offset="+subscriptionsOffset);
  renderSubscriptions(data);
  document.querySelectorAll("[data-cancel-subscription]").forEach(button=>button.addEventListener("click",()=>cancelSubscription(button.dataset.cancelSubscription)));
 }catch(error){msg("subscriptions-message",error.message,"error");}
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
$("subscriptions-refresh").addEventListener("click",()=>{subscriptionsOffset=0;loadSubscriptions();});
$("subscriptions-previous").addEventListener("click",()=>{subscriptionsOffset=Math.max(0,subscriptionsOffset-pageSize);loadSubscriptions();});
$("subscriptions-next").addEventListener("click",()=>{subscriptionsOffset+=pageSize;loadSubscriptions();});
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
 return {title:$("title").value.trim(),provider:$("provider").value.trim(),destination_country:$("destination").value.trim(),study_levels:splitCsv($("levels").value),subject_areas:splitCsv($("subjects").value),funding_type:$("funding").value,funding_details:$("funding-details").value.trim(),eligibility_summary:$("eligibility").value.trim(),application_deadline:$("deadline").value,official_url:$("official-url").value.trim(),source_checked_at:$("checked").value,verification_status:$("verification").value,publication_status:$("publication").value};
}
function clearForm(){
 form.reset();$("record-id").value="";$("checked").value=new Date().toISOString().slice(0,10);$("form-title").textContent="Add scholarship";$("save-button").textContent="Save scholarship";msg("form-message","");
}
function fillForm(item){
 $("record-id").value=item.id;$("title").value=item.title;$("provider").value=item.provider;$("destination").value=item.destination_country;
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
   msg("list-message","All seven checklist decisions saved. Refreshing the checklist progress…","success");
   const saved=await api("/api/admin/scholarships/"+item.id+"/verification-checklist");
   const byKey=Object.fromEntries((saved.checks||[]).map(check=>[check.check_key,check]));
   const count=verificationItems.filter(([key])=>byKey[key]&&["confirmed","not_applicable"].includes(byKey[key].decision)&&byKey[key].evidence_url&&byKey[key].evidence_excerpt).length;
   progress.textContent=count+"/7 evidence checks complete"+(count===7?" · ready for manual verification review":" · verification and publication remain blocked");
   summary.textContent="Verification checklist · "+count+"/7 complete";
  }catch(error){msg("list-message",error.message+" Any earlier checklist items in this save were retained; reopen the checklist to review progress.","error");}
  finally{save.disabled=false;}
 });
 form.append(save);details.append(form);host.append(details);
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
 try{await api("/api/auth/login",{method:"POST",body:{email:$("email").value.trim(),password:$("password").value}});const me=await api("/api/auth/me");if(me.user.role!=="admin")throw new Error("This account does not have administrator permissions.");loginPanel.classList.add("hidden");adminPanel.classList.remove("hidden");await loadRecordsWithDiscovery();await loadDiscoverySummary();await loadUsers();await loadSubscriptions();await loadAudit();}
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

async function loadCandidates(){
 if(!API_BASE){msg("candidate-message","Preview only: backend is not configured.");return;}
 const status=$("candidate-filter").value;const query=status?"?status="+encodeURIComponent(status):"";
 try{const data=await api("/api/admin/discovery/candidates"+query);const body=$("candidates");body.replaceChildren();for(const c of data.candidates||[]){const tr=document.createElement("tr");tr.append(cell(c.title+" · "+c.provider),cell(c.source_name),cell(c.application_deadline));const sourceStatus=cell(c.last_source_check_at?("Checked: "+c.last_source_check_at+(c.latest_source_changed?" · CHANGED — review required":" · no change detected")):"Not checked yet");tr.append(sourceStatus);const linkCell=cell("");const link=document.createElement("a");link.href=c.official_url;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Open official page";linkCell.append(link);tr.append(linkCell);const review=cell("");const select=document.createElement("select");for(const [value,label] of [["pending","Pending"],["needs_review","Needs review"],["accepted","Accepted"],["rejected","Rejected"],["duplicate","Duplicate"]]){const option=document.createElement("option");option.value=value;option.textContent=label;select.append(option);}select.value=c.review_status;select.addEventListener("change",async()=>{try{await api("/api/admin/discovery/candidates/"+c.id,{method:"PATCH",body:{review_status:select.value,review_notes:c.review_notes||""}});msg("candidate-message","Review status updated. No public listing was created.","success");await loadCandidates();}catch(error){msg("candidate-message",error.message,"error");select.value=c.review_status;}});review.append(select);const extract=document.createElement("button");extract.className="btn secondary";extract.type="button";extract.textContent="Extract details";extract.style.marginTop="6px";extract.addEventListener("click",async()=>{if(!confirm("Inspect this candidate page on its registered official domain and save suggested details for review?"))return;extract.disabled=true;try{const result=await api("/api/admin/discovery/candidates/"+c.id+"/extract",{method:"POST",body:{}});const e=result.extracted||{};const details=document.createElement("details");const summary=document.createElement("summary");summary.textContent="View extracted suggestions";const pre=document.createElement("pre");pre.style.whiteSpace="pre-wrap";pre.style.fontSize="12px";pre.textContent=JSON.stringify(e,null,2);details.append(summary,pre);review.append(details);msg("candidate-message","Suggestions extracted. Refreshing the queue so each field can be reviewed individually.","success");await loadCandidates();}catch(error){msg("candidate-message",error.message,"error");}finally{extract.disabled=false;}});review.append(document.createElement("br"),extract);const aiExtract=document.createElement("button");aiExtract.className="btn secondary";aiExtract.type="button";aiExtract.textContent="AI-assisted review";aiExtract.style.marginTop="6px";aiExtract.addEventListener("click",async()=>{if(!confirm("Send text from this registered official page to the configured Workers AI model for evidence-backed suggestions? Review the quotations manually. Nothing will be published."))return;aiExtract.disabled=true;try{const result=await api("/api/admin/discovery/candidates/"+c.id+"/ai-extract",{method:"POST",body:{}});const details=document.createElement("details");details.open=true;const heading=document.createElement("summary");heading.textContent="AI-assisted suggestions · "+(result.extracted?.model||"model");const pre=document.createElement("pre");pre.style.whiteSpace="pre-wrap";pre.style.fontSize="12px";pre.textContent=JSON.stringify(result.extracted||{},null,2);details.append(heading,pre);review.append(details);msg("candidate-message",result.message||"AI suggestions returned. Refreshing the queue for field-level review.","success");await loadCandidates();}catch(error){msg("candidate-message",error.message,"error");}finally{aiExtract.disabled=false;}});review.append(document.createElement("br"),aiExtract);const history=document.createElement("button");history.className="btn secondary";history.type="button";history.textContent="Source history";history.style.marginTop="6px";history.addEventListener("click",async()=>{try{const data=await api("/api/admin/discovery/candidates/"+c.id+"/history");const details=document.createElement("details");details.open=true;const heading=document.createElement("summary");heading.textContent="Official page check history ("+(data.snapshots||[]).length+")";const pre=document.createElement("pre");pre.style.whiteSpace="pre-wrap";pre.style.fontSize="12px";pre.textContent=JSON.stringify(data.snapshots||[],null,2);details.append(heading,pre);review.append(details);}catch(error){msg("candidate-message",error.message,"error");}});review.append(document.createElement("br"),history);renderFieldReviews(c,review);if(c.review_status==="accepted"&&!c.scholarship_id){const draft=document.createElement("button");draft.className="btn secondary";draft.type="button";draft.textContent="Create draft";draft.style.marginTop="6px";draft.addEventListener("click",async()=>{if(!confirm("Create an unpublished scholarship draft? All eligibility and funding details will remain unverified."))return;draft.disabled=true;try{const result=await api("/api/admin/discovery/candidates/"+c.id+"/create-draft",{method:"POST",body:{}});msg("candidate-message",result.message,"success");await loadRecords();await loadCandidates();}catch(error){msg("candidate-message",error.message,"error");draft.disabled=false;}});review.append(document.createElement("br"),draft);}else if(c.scholarship_id){review.append(document.createElement("small")).textContent="Draft created";}tr.append(review);body.append(tr);}msg("candidate-message",(data.candidates||[]).length+" candidate(s) loaded.","success");}
 catch(error){msg("candidate-message",error.message,"error");}
}
$("source-form").addEventListener("submit",async event=>{event.preventDefault();if(!API_BASE){msg("source-message","Registration is disabled until the backend is configured.","error");return;}const button=$("source-save");button.disabled=true;try{const editing=Boolean(sourceEditingId);const data=editing?{name:$("source-name").value,source_type:$("source-type").value,country:$("source-country").value,check_frequency_days:Number($("source-frequency").value),notes:$("source-notes").value}:{name:$("source-name").value,official_domain:$("source-domain").value,source_url:$("source-url").value,source_type:$("source-type").value,country:$("source-country").value,check_frequency_days:Number($("source-frequency").value),notes:$("source-notes").value};await api(editing?"/api/admin/discovery/sources/"+sourceEditingId:"/api/admin/discovery/sources",{method:editing?"PATCH":"POST",body:data});resetSourceForm();msg("source-message",editing?"Source settings updated.":"Official source registered. No scan was started.","success");await loadSources();}catch(error){msg("source-message",error.message,"error");}finally{button.disabled=false;}});
$("source-refresh").addEventListener("click",loadSources);
$("source-form").addEventListener("reset",()=>{if(sourceEditingId){sourceEditingId=null;$("source-save").textContent="Register source";}});
$("candidate-refresh").addEventListener("click",async()=>{await loadCandidates();await loadDiscoverySummary();});
$("candidate-filter").addEventListener("change",loadCandidates);

const originalLoadRecords=loadRecords;
const loadRecordsWithDiscovery=async()=>{await originalLoadRecords();await loadSources();await loadCandidates();await loadRuns();};
})();