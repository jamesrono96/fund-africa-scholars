/* Public directory of owner-accepted scholarship opportunities. */
(() => {
"use strict";
const API_BASE=window.FAS_API_BASE||"https://api.fundafricascholars.com";
const $=id=>document.getElementById(id);
const PAGE_SIZE=20;
let currentOffset=0;
let hasMore=false;
let activeSearchController=null;
let searchSequence=0;
const comparison=new Map();
const MAX_COMPARE=3;
$("year").textContent=new Date().getFullYear();
const initialParams=new URLSearchParams(window.location.search);
for(const key of ["q","country","level","subject","funding","deadline","eligibility"]){const value=initialParams.get(key);if(value!==null&&$(key))$(key).value=value;}
function node(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;}
function safeArray(value){try{const parsed=JSON.parse(value||"[]");return Array.isArray(parsed)?parsed:[];}catch{return [];}}
function render(items, rootId="results", countId="count"){
 const root=$(rootId);root.replaceChildren();if(countId)$(countId).textContent=items.length+" opportunities";
 if(!items.length){root.append(node("div","No published scholarships match these filters yet. Try another search later.","empty"));return;}
 for(const item of items){
  const card=node("article",undefined,"card");
  card.append(node("span",item.funding_type.replaceAll("_"," "),"tag"));
  const titleLink=node("a",item.title);
  titleLink.href="scholarship.html?id="+encodeURIComponent(item.id);
  titleLink.className="detail-link";
  const titleHeading=node("h3");
  titleHeading.append(titleLink);
  card.append(titleHeading);
  card.append(node("div",item.provider,"provider"));
  const meta=node("div",undefined,"meta");
  const destination=node("div");destination.append(node("strong","DESTINATION"),document.createTextNode(item.destination_country||"Not specified"));
  const level=node("div");level.append(node("strong","STUDY LEVEL"),document.createTextNode(safeArray(item.study_levels).join(", ")||"See provider"));
  const deadline=node("div");deadline.append(node("strong","DEADLINE"),document.createTextNode(item.application_deadline||"Check provider"));
  const funding=node("div");funding.append(node("strong","FUNDING"),document.createTextNode(item.funding_details||item.funding_type.replaceAll("_"," ")));
  meta.append(destination,level,deadline,funding);card.append(meta);
  card.append(node("p",item.eligibility_summary,"summary"));
  if(item.verification_status!=="verified")card.append(node("p","Please confirm current deadlines, eligibility and conditions directly with the official provider. This listing has been accepted for publication but has not been independently verified.","notice"));
  const foot=node("div",undefined,"cardfoot");
  const link=node("a","Official application ↗","official");link.href=item.official_url;link.target="_blank";link.rel="noopener noreferrer";
  const checked=node("span",(item.verification_status==="verified"?"Verified source · ":"Owner accepted · official details to confirm · ")+(item.source_checked_at||"source date not recorded"),"checked");
  const tools=node("div",undefined,"compare-tools");
  const compare=node("button",comparison.has(String(item.id))?"Added to compare":"Compare","compare-toggle");
  compare.type="button";compare.setAttribute("aria-pressed",String(comparison.has(String(item.id))));
  compare.setAttribute("aria-label",(comparison.has(String(item.id))?"Remove ":"Add ")+item.title+(comparison.has(String(item.id))?" from comparison":" to comparison"));
  compare.addEventListener("click",()=>toggleComparison(item));
  tools.append(compare);
  foot.append(link,checked);card.append(foot,tools);root.append(card);
 }
}

function renderCountryCounts(countries,total){
 const root=$("results");root.replaceChildren();
 $("count").textContent=total+" verified opportunities across "+countries.length+" destinations";
 $("pagination").hidden=true;
 $("compare-panel").hidden=true;
 if(!countries.length){root.append(node("div","No verified opportunities are currently listed for this selection. Try another destination.","empty"));return;}
 for(const country of countries){
  const card=node("article",undefined,"card country-count-card");
  card.append(node("span","DESTINATION","tag"));
  card.append(node("h3",country.destination_country||"Other destination"));
  const count=node("p",String(country.opportunity_count)+" scholarship "+(country.opportunity_count===1?"opportunity":"opportunities")+" available","country-count-number");
  card.append(count);
  card.append(node("p","School and scholarship names are reserved for verified lifetime members.","summary"));
  const link=node("a","Join / sign in to unlock schools","official");
  link.href="account.html?mode=register#register-form";
  card.append(link);
  root.append(card);
 }
}
function toggleComparison(item){
 const key=String(item.id);
 if(comparison.has(key))comparison.delete(key);
 else if(comparison.size>=MAX_COMPARE){$("compare-status").textContent="You can compare up to three scholarships at a time. Remove one to add another.";return;}
 else comparison.set(key,item);
 updateComparison();renderCompareButtons();
}
function renderCompareButtons(){
 document.querySelectorAll(".compare-toggle").forEach(button=>{
  const card=button.closest(".card"),link=card?.querySelector(".detail-link");if(!link)return;
  const id=new URL(link.href).searchParams.get("id"),selected=comparison.has(String(id));
  button.textContent=selected?"Added to compare":"Compare";
  button.setAttribute("aria-pressed",String(selected));
  button.setAttribute("aria-label",(selected?"Remove ":"Add ")+link.textContent+(selected?" from comparison":" to comparison"));
 });
}
function updateComparison(){
 const panel=$("compare-panel"),root=$("comparison-table"),selected=[...comparison.values()];
 panel.hidden=selected.length===0;
 $("compare-status").textContent=selected.length?selected.length+" of "+MAX_COMPARE+" scholarships selected. Compare the published details below; always confirm current terms with each official provider.":"Select up to three opportunities to compare.";
 root.replaceChildren();if(!selected.length)return;
 const fields=[["Scholarship","title"],["Provider","provider"],["Destination","destination_country"],["Study level","study_levels"],["Subject areas","subject_areas"],["Funding type","funding_type"],["Funding details","funding_details"],["Application deadline","application_deadline"],["Eligibility","eligibility_summary"],["Last source check","source_checked_at"]];
 const table=node("table"),thead=node("thead"),headRow=node("tr");headRow.append(node("th","Details"));
 for(const item of selected)headRow.append(node("th",item.title||"Scholarship"));
 thead.append(headRow);table.append(thead);const tbody=node("tbody");
 for(const [label,key] of fields){const row=node("tr");row.append(node("th",label));for(const item of selected){let value=item[key];if(key==="study_levels"||key==="subject_areas")value=safeArray(value).join(", ");if(key==="funding_type")value=String(value||"Not specified").replaceAll("_"," ");row.append(node("td",value||"Not specified"));}tbody.append(row);}
 const links=node("tr");links.append(node("th","Official source"));
 for(const item of selected){const cell=node("td"),a=node("a","Open provider ↗"),href=safeHttps(item.official_url);if(href){a.href=href;a.target="_blank";a.rel="noopener noreferrer";}else a.textContent="Not available";cell.append(a);links.append(cell);}
 tbody.append(links);table.append(tbody);root.append(table);
}
function safeHttps(value){try{const url=new URL(value);return url.protocol==="https:"?url.href:null;}catch{return null;}}

async function loadRecommendations(){
 try{
  const response=await fetch(API_BASE+"/api/student/recommendations",{headers:{Accept:"application/json"},credentials:"include"});
  if(response.status===402){
   $("recommendations").classList.remove("hidden");
   $("recommendation-note").textContent="Personalised recommendations are a premium feature. Scholarship browsing and searching remain free; a one-time USD $5 lifetime membership unlocks all five premium tools. Payment activation is not available yet.";
   return;
  }
  if(!response.ok)return;
  const data=await response.json();
  if(!Array.isArray(data.scholarships)||!data.scholarships.length){
   if(data.message){$("recommendations").classList.remove("hidden");$("recommendation-note").textContent=data.message+" You can update these in your student dashboard.";}
   return;
  }
  $("recommendations").classList.remove("hidden");
  $("recommendation-note").textContent="Matched to your preferred destinations: "+(data.based_on||[]).join(", ")+". These are destination matches, not an eligibility assessment.";
  render(data.scholarships,"recommended-results",null);
 }catch{/* Recommendations are optional; public directory remains available. */}
}
async function search(event, offset=0){
 if(event)event.preventDefault();
 currentOffset=offset;
 const params=new URLSearchParams();
 const values={q:$("q").value.trim(),country:$("country").value.trim(),level:$("level").value,subject:$("subject").value.trim(),funding:$("funding").value,deadline:$("deadline").value,eligibility:$("eligibility").value.trim()};
 for(const [key,value] of Object.entries(values)){if(value)params.set(key,value);}
 const shareable=new URLSearchParams(params);
 history.replaceState(null,"",window.location.pathname+(params.size?"?"+shareable.toString():""));
 params.set("limit",String(PAGE_SIZE));
 params.set("offset",String(currentOffset));
 if(activeSearchController)activeSearchController.abort();
 activeSearchController=new AbortController();
 const controller=activeSearchController;
 const sequence=++searchSequence;
 $("status").textContent="Searching verified listings…";$("count").textContent="";$("results").replaceChildren(node("div","Searching…","empty"));
 try{
  const response=await fetch(API_BASE+"/api/scholarships?"+params.toString(),{headers:{Accept:"application/json"},credentials:"include",signal:controller.signal});
  if(sequence!==searchSequence)return;
  if(!response.ok)throw new Error(response.status===404?"The scholarship API is not connected yet.":"Scholarship listings are temporarily unavailable.");
  const data=await response.json();
  if(sequence!==searchSequence)return;
  if(data.access==="country_counts"){
   hasMore=false;
   renderCountryCounts(Array.isArray(data.countries)?data.countries:[],Number(data.total_opportunities)||0);
   $("status").textContent=data.message||"Free preview: opportunity counts by destination. Join as a lifetime member to reveal school names and full details.";
   return;
  }
  const items=Array.isArray(data.scholarships)?data.scholarships:[];
  hasMore=Boolean(data.has_more);
  render(items);
  $("pagination").hidden=!items.length;
  $("previous-page").disabled=currentOffset===0;
  $("next-page").disabled=!hasMore;
  $("page-label").textContent="Page "+(Math.floor(currentOffset/PAGE_SIZE)+1);
  $("status").textContent=items.length?"Showing verified opportunities. Confirm details on each official provider website.":"No published verified scholarships are available for this search yet.";
 }catch(error){
  if(error.name==="AbortError"||sequence!==searchSequence)return;
  $("results").replaceChildren(node("div","The directory is being prepared. Scholarship records will appear here once the database and API are connected.","empty"));
  $("status").textContent=error.message;
 }
}
$("filter-form").addEventListener("submit",event=>search(event,0));
$("clear-filters").addEventListener("click",()=>{
 $("filter-form").reset();
 search(null,0);
});
$("previous-page").addEventListener("click",()=>search(null,Math.max(0,currentOffset-PAGE_SIZE)));
$("next-page").addEventListener("click",()=>{if(hasMore)search(null,currentOffset+PAGE_SIZE);});
$("clear-comparison").addEventListener("click",()=>{comparison.clear();updateComparison();renderCompareButtons();});
updateComparison();
search();
loadRecommendations();
})();