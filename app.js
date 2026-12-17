"use strict";
/* ---------- Sample dataset (invented for this demo) ---------- */
var MEDICINES = [
  {name:"Paracetamol 500mg",   country:"India",   yearly:[180000,210000,245000]},
  {name:"Amoxicillin 500mg",   country:"China",   yearly:[150000,138000,126000]},
  {name:"Metformin 850mg",     country:"India",   yearly:[60000,82000,115000]},
  {name:"Omeprazole 20mg",     country:"Turkey",  yearly:[45000,58000,74000]},
  {name:"Ciprofloxacin 500mg", country:"India",   yearly:[90000,95000,88000]},
  {name:"Ibuprofen 400mg",     country:"China",   yearly:[110000,118000,132000]},
  {name:"Azithromycin 250mg",  country:"Egypt",   yearly:[38000,52000,71000]},
  {name:"Losartan 50mg",       country:"Germany", yearly:[28000,36000,49000]}
];
var IMPORTERS = ["Kabana Pharmaceuticals","Addis Pharma Trading","EthioMed Import","Blue Nile Pharmaceuticals","Sheger Medical Supply","Unity Pharma Import"];
var YEARS = [2024,2025,2026];

/* Kabana's own sample sales/cost/stock records (profit source) */
var KABANA_SAMPLE = {
  "Paracetamol 500mg":   {sales:4850000,cost:3720000,bought:52000,sold:46800,stock:4200,expiryMonths:14,registration:"2028-03"},
  "Amoxicillin 500mg":   {sales:3900000,cost:3310000,bought:38000,sold:31920,stock:6100,expiryMonths:7, registration:"2027-06"},
  "Metformin 850mg":     {sales:2650000,cost:1820000,bought:24000,sold:22320,stock:1450,expiryMonths:18,registration:"2028-09"},
  "Omeprazole 20mg":     {sales:1980000,cost:1390000,bought:16000,sold:14240,stock:1600,expiryMonths:11,registration:"2027-11"},
  "Ciprofloxacin 500mg": {sales:2240000,cost:1850000,bought:19000,sold:15770,stock:3400,expiryMonths:5, registration:"2027-02"},
  "Ibuprofen 400mg":     {sales:2860000,cost:2180000,bought:28000,sold:24360,stock:3100,expiryMonths:13,registration:"2028-01"},
  "Azithromycin 250mg":  {sales:1720000,cost:1120000,bought:12000,sold:10920,stock:820, expiryMonths:16,registration:"2028-06"},
  "Losartan 50mg":       {sales:1340000,cost:880000, bought:9000, sold:7920, stock:760, expiryMonths:9, registration:"2027-08"}
};

function buildSampleRecords(){
  var records=[], shares=[0.40,0.25,0.20,0.15];
  MEDICINES.forEach(function(med,mi){
    YEARS.forEach(function(year,yi){
      for(var k=0;k<4;k++){
        var importer = IMPORTERS[(mi+yi+k)%IMPORTERS.length];
        if(k===0 && mi%2===0) importer = IMPORTERS[0]; /* Kabana present regularly */
        var qty = Math.round(med.yearly[yi]*shares[k]/100)*100;
        var month = ((mi*3+yi*4+k*3)%12)+1;
        var day = ((mi*7+k*5+yi*3)%27)+1;
        var status = (year===2026 && month>=10) ? (k%2? "In transit":"Permit approved") : "Completed";
        records.push({
          date: year+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0"),
          importer: importer, medicine: med.name, quantity: qty,
          country: med.country, status: status, unit: "units"
        });
      }
    });
  });
  records.sort(function(a,b){return b.date<a.date?-1:1;});
  return records;
}
var records = buildSampleRecords();
var usingSample = true;
var dataState = "sample"; /* sample | uploaded | mixed (added to sample) */
var viewMode = "all"; /* all | kabana — Import Records toggle */
var uploadSource = "both"; /* efda | kabana | both — Data In Step 1 */
var uploadMode = "replace"; /* replace | add — Data In Step 2 */
var SOURCE_LABELS = {efda:"EFDA import records",kabana:"Kabana company records",both:"Both / mixed file"};
/* Profit source: sample until an uploaded file brings Kabana sales/cost figures. */
var KABANA = JSON.parse(JSON.stringify(KABANA_SAMPLE));
var profitIsSample = true;

/* ---------- Helpers ---------- */
function fmt(n){return Math.round(n).toLocaleString("en-US");}
function birr(n){return fmt(n)+" birr";}
function pct(n){return (n>=0?"+":"")+n.toFixed(1)+"%";}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function clamp(v,lo,hi){return Math.max(lo,Math.min(hi,v));}
function el(id){return document.getElementById(id);}

/* ---------- Calculations (all derived from the dataset) ---------- */
function importStats(){
  var byMed={}, byYear={}, importers={};
  records.forEach(function(r){
    var y=r.date.slice(0,4);
    if(!byMed[r.medicine]) byMed[r.medicine]={name:r.medicine,total:0,count:0,years:{},importers:{}};
    var m=byMed[r.medicine];
    m.total+=r.quantity; m.count++; m.years[y]=(m.years[y]||0)+r.quantity; m.importers[r.importer]=1;
    byYear[y]=(byYear[y]||0)+r.quantity;
    importers[r.importer]=1;
  });
  var years=Object.keys(byYear).sort();
  var list=Object.keys(byMed).map(function(k){
    var m=byMed[k];
    var last=years[years.length-1], prev=years[years.length-2];
    m.growth=(prev&&m.years[prev])?((m.years[last]||0)-m.years[prev])/m.years[prev]*100:0;
    m.importerCount=Object.keys(m.importers).length;
    return m;
  }).sort(function(a,b){return b.total-a.total;});
  return {list:list,byYear:byYear,years:years,importerCount:Object.keys(importers).length};
}
function profitStats(){
  return Object.keys(KABANA).map(function(name){
    var k=KABANA[name];
    var sales=Number(k.sales)||0, cost=Number(k.cost)||0;
    var profit=(k.profit===null||k.profit===undefined)?(sales-cost):Number(k.profit);
    var bought=Number(k.bought)||0, sold=Number(k.sold)||0, stock=Number(k.stock)||0;
    return {name:name,sales:sales,cost:cost,profit:profit,margin:sales?profit/sales*100:0,
      sellThrough:bought?sold/bought*100:0,stock:stock,expiryMonths:Number(k.expiryMonths)||0,
      registration:k.registration||"—",monthsCover:sold?stock/(sold/12):(stock>0?12:0)};
  }).sort(function(a,b){return b.profit-a.profit;});
}
function monthsUntilYearMonth(ym){
  var m=/^(\d{4})-(\d{2})/.exec(String(ym||""));
  if(!m)return null;
  var now=new Date();
  return (Number(m[1])-now.getFullYear())*12+(Number(m[2])-(now.getMonth()+1));
}
function scores(){
  var imp={}; importStats().list.forEach(function(m){imp[m.name]=m;});
  return profitStats().map(function(p){
    var growth=imp[p.name]?imp[p.name].growth:0;
    var demand=clamp((growth+20)/70,0,1)*30;
    var margin=clamp(p.margin/40,0,1)*25;
    var speed=clamp(p.sellThrough/100,0,1)*20;
    var stock=clamp(1-p.monthsCover/6,0,1)*15;
    var expiry=clamp(p.expiryMonths/18,0,1)*10;
    return {name:p.name,growth:growth,margin:p.margin,sellThrough:p.sellThrough,
      monthsCover:p.monthsCover,expiryMonths:p.expiryMonths,profit:p.profit,
      parts:[["Demand trend",demand,30],["Profit margin",margin,25],["Sales speed",speed,20],["Low stock",stock,15],["Expiry safety",expiry,10]],
      total:demand+margin+speed+stock+expiry};
  }).sort(function(a,b){return b.total-a.total;});
}

/* ---------- Rendering ---------- */
function barRows(rows){
  var max=Math.max.apply(null,rows.map(function(r){return r.value;}).concat([1]));
  return rows.map(function(r){
    return '<div class="bar-row"><span class="name">'+(r.med?'<button class="med-link" data-med="'+esc(r.med)+'" type="button">'+esc(r.label)+'</button>':esc(r.label))+'</span>'+
      '<span class="bar-track"><span class="bar-fill'+(r.soft?" soft":"")+'" style="display:block;width:'+(r.value/max*100).toFixed(1)+'%"></span></span>'+
      '<span class="num">'+esc(r.display)+'</span></div>';
  }).join("");
}
function renderDashboard(){
  var imp=importStats(), prof=profitStats(), sc=scores();
  var totalProfit=prof.reduce(function(s,p){return s+p.profit;},0);
  var topImp=imp.list[0], topProf=prof[0], topScore=sc[0];
  var risk=prof.slice().sort(function(a,b){return a.monthsCover-b.monthsCover;})[0];
  var expiryRisk=prof.slice().sort(function(a,b){return a.expiryMonths-b.expiryMonths;})[0];
  el("exec").innerHTML=
   '<div class="exec-card"><p class="tag">① Suggested next import</p><h3><button class="med-link" style="color:#fff;text-decoration-color:rgba(255,255,255,.6)" data-med="'+esc(topScore.name)+'" type="button">'+esc(topScore.name)+'</button></h3><div class="big-num">'+Math.round(topScore.total)+'<span style="font-size:1rem;opacity:.85"> / 100</span></div><p>Demand '+pct(topScore.growth)+', margin '+topScore.margin.toFixed(1)+'%, about '+topScore.monthsCover.toFixed(1)+' months of stock left. Reasons are shown under Next Import.</p></div>'+
   '<div class="exec-card white"><p class="tag">② Most profitable for Kabana</p><h3><button class="med-link" data-med="'+esc(topProf.name)+'" type="button">'+esc(topProf.name)+'</button></h3><div class="big-num" style="color:var(--burgundy);font-size:1.7rem">'+birr(topProf.profit)+'</div><p>'+topProf.margin.toFixed(1)+'% margin on '+birr(topProf.sales)+' of '+(profitIsSample?"sample ":"uploaded ")+'sales.</p></div>'+
   '<div class="exec-card white"><p class="tag">③ Biggest risk to act on</p><h3><button class="med-link" data-med="'+esc(risk.name)+'" type="button">'+esc(risk.name)+'</button></h3><p>Only about <strong>'+risk.monthsCover.toFixed(1)+' months</strong> of stock left ('+fmt(risk.stock)+' units). Nearest expiry: '+esc(expiryRisk.name)+' in about '+expiryRisk.expiryMonths+' months.</p></div>';
  el("kpis").innerHTML=[
    ["Import records",fmt(records.length),(dataState==="sample"?"Sample EFDA-style records":dataState==="mixed"?"Sample + uploaded records":"Uploaded records")+", "+imp.years[0]+"–"+imp.years[imp.years.length-1]],
    ["Medicines tracked",fmt(imp.list.length),"Across all importers in the records"],
    ["Importers tracked",fmt(imp.importerCount),"Including Kabana Pharmaceuticals"],
    ["Kabana profit"+(profitIsSample?" (sample)":" (uploaded)"),birr(totalProfit),"Sales minus cost, all "+(profitIsSample?"sample":"uploaded")+" medicines"]
  ].map(function(k){return '<div class="kpi"><p class="label">'+k[0]+'</p><p class="value">'+k[1]+'</p><p class="sub">'+k[2]+'</p></div>';}).join("");

  el("insights").innerHTML=
    '<div class="insight light"><p class="tag">Most imported</p><h3><button class="med-link" data-med="'+esc(topImp.name)+'" type="button">'+esc(topImp.name)+'</button></h3><p>'+fmt(topImp.total)+' units across '+topImp.count+' imports by '+topImp.importerCount+' importers. Latest-year growth '+pct(topImp.growth)+'.</p></div>'+
    '<div class="insight light"><p class="tag">Most profitable for Kabana</p><h3><button class="med-link" data-med="'+esc(topProf.name)+'" type="button">'+esc(topProf.name)+'</button></h3><p>'+birr(topProf.profit)+' profit at a '+topProf.margin.toFixed(1)+'% margin, from Kabana&rsquo;s '+(profitIsSample?"sample":"uploaded")+' sales records.</p></div>'+
    '<div class="insight"><p class="tag">Suggested next import</p><h3><button class="med-link" style="color:#fff" data-med="'+esc(topScore.name)+'" type="button">'+esc(topScore.name)+'</button> — '+Math.round(topScore.total)+'/100</h3><p>Demand '+pct(topScore.growth)+', margin '+topScore.margin.toFixed(1)+'%, stock cover about '+topScore.monthsCover.toFixed(1)+' months. See the full ranking under Next Import.</p></div>';

  el("chart-years").innerHTML=barRows(imp.years.map(function(y){
    return {label:y,value:imp.byYear[y],display:fmt(imp.byYear[y])+" units"};
  }));
  el("chart-profit").innerHTML=barRows(prof.map(function(p,i){
    return {label:p.name.replace(/ \d+mg$/,""),med:p.name,value:p.profit,display:fmt(p.profit)+" birr",soft:i>2};
  }));

  var alerts=[];
  prof.forEach(function(p){
    if(p.monthsCover<1) alerts.push({med:p.name,t:"Low stock — "+p.name,d:"About "+p.monthsCover.toFixed(1)+" months of stock left at the current sales speed ("+fmt(p.stock)+" units). Plan the next order now."});
    if(p.expiryMonths<=6) alerts.push({med:p.name,t:"Expiry approaching — "+p.name,d:(profitIsSample?"Sample stock":"Stock")+" expires in about "+p.expiryMonths+" months, with "+fmt(p.stock)+" units on hand. Sell through or discount before it becomes a loss."});
    var regMonths=monthsUntilYearMonth(p.registration);
    if(regMonths!==null&&regMonths<=6) alerts.push({med:p.name,t:"Registration renewal — "+p.name,d:(profitIsSample?"Sample registration":"Registration")+" expires "+p.registration+". Start renewal early so imports are not blocked."});
  });
  el("alerts").innerHTML=alerts.length?alerts.map(function(a,i){
    return '<div class="alert"><span class="dot'+(i>1?" soft":"")+'"></span><div><strong><button class="med-link" data-med="'+esc(a.med)+'" type="button">'+esc(a.t)+'</button></strong><p>'+esc(a.d)+'</p></div></div>';
  }).join(""):'<p class="hint">No alerts in the current data.</p>';
}

var displayLimit=30;
function fillFilter(id,values,label){
  var sel=el(id), current=sel.value;
  sel.innerHTML='<option value="">'+label+'</option>'+values.map(function(v){
    return '<option value="'+esc(v)+'">'+esc(v)+'</option>';}).join("");
  if(values.indexOf(current)>=0) sel.value=current;
}
function renderFilters(){
  var meds={},imps={},yrs={};
  records.forEach(function(r){meds[r.medicine]=1;imps[r.importer]=1;yrs[r.date.slice(0,4)]=1;});
  fillFilter("f-medicine",Object.keys(meds).sort(),"All medicines");
  fillFilter("f-importer",Object.keys(imps).sort(),"All importers");
  fillFilter("f-year",Object.keys(yrs).sort().reverse(),"All years");
  el("f-importer").disabled = viewMode==="kabana";
}
function filteredRecords(){
  var q=el("f-search").value.trim().toLowerCase();
  var med=el("f-medicine").value, imp=el("f-importer").value, yr=el("f-year").value;
  return records.filter(function(r){
    if(viewMode==="kabana"&&r.importer.toLowerCase().indexOf("kabana")!==0)return false;
    if(med&&r.medicine!==med)return false;
    if(viewMode!=="kabana"&&imp&&r.importer!==imp)return false;
    if(yr&&r.date.slice(0,4)!==yr)return false;
    if(q&&(r.medicine+" "+r.importer+" "+r.country+" "+r.status+" "+r.date+" "+(r.unit||"units")).toLowerCase().indexOf(q)<0)return false;
    return true;
  });
}
function renderRecords(){
  var rows=filteredRecords();
  var qty=rows.reduce(function(s,r){return s+r.quantity;},0);
  var meds={}; rows.forEach(function(r){meds[r.medicine]=1;});
  el("view-summary").innerHTML='<p class="view-summary-label">'+(viewMode==="kabana"?"Only Kabana — current view":"All importers — current view")+'</p>'+
    '<div class="view-stats"><div><strong>'+fmt(rows.length)+'</strong><span>records</span></div>'+
    '<div><strong>'+fmt(Object.keys(meds).length)+'</strong><span>medicines</span></div>'+
    '<div><strong>'+fmt(qty)+'</strong><span>total quantity (units)</span></div></div>';
  el("record-count").innerHTML="Showing <strong>"+fmt(Math.min(displayLimit,rows.length))+"</strong> of <strong>"+fmt(rows.length)+"</strong> records · total quantity <strong>"+fmt(qty)+"</strong> units"+(dataState==="sample"?" · sample data":dataState==="mixed"?" · sample + uploaded data":" · uploaded data");
  el("record-rows").innerHTML=rows.slice(0,displayLimit).map(function(r){
    return "<tr>"+
      '<td data-label="Date">'+esc(r.date)+"</td>"+
      '<td data-label="Importer">'+esc(r.importer)+"</td>"+
      '<td data-label="Medicine"><button class="med-link" data-med="'+esc(r.medicine)+'" type="button">'+esc(r.medicine)+'</button></td>'+
       '<td data-label="Quantity (units)" class="num">'+fmt(r.quantity)+' <span class="qty-unit">'+esc(r.unit||"units")+"</span></td>"+
      '<td data-label="Country">'+esc(r.country)+"</td>"+
      '<td data-label="Status"><span class="pill">'+esc(r.status)+"</span></td></tr>";
  }).join("")||'<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:22px">No records match these filters. Clear a filter to see more.</td></tr>';
  el("show-more").style.display=rows.length>displayLimit?"":"none";
}

function renderAnalysis(){
  var imp=importStats(), prof=profitStats();
  el("rank-imported").innerHTML=imp.list.map(function(m,i){
    return '<div class="rank"><span class="pos">'+(i+1)+'</span><div><h4><button class="med-link" data-med="'+esc(m.name)+'" type="button">'+esc(m.name)+'</button></h4><p>'+m.count+' imports · '+m.importerCount+' importers · growth <span class="'+(m.growth>=0?"positive":"negative")+'">'+pct(m.growth)+'</span></p></div><div class="big">'+fmt(m.total)+'<small>units total</small></div></div>';
  }).join("");
  el("rank-profit").innerHTML=prof.map(function(p,i){
    return '<div class="rank"><span class="pos">'+(i+1)+'</span><div><h4><button class="med-link" data-med="'+esc(p.name)+'" type="button">'+esc(p.name)+'</button></h4><p>Sales '+birr(p.sales)+' · cost '+birr(p.cost)+' · sold '+p.sellThrough.toFixed(0)+'% of stock bought</p></div><div class="big">'+birr(p.profit)+'<small>'+p.margin.toFixed(1)+'% margin</small></div></div>';
  }).join("");
  var head="<tr><th>Medicine (quantity in units)</th>"+imp.years.map(function(y){return '<th class="num">'+y+"</th>";}).join("")+'<th class="num">Growth</th></tr>';
  var body=imp.list.map(function(m){
    return '<tr><td data-label="Medicine"><button class="med-link" data-med="'+esc(m.name)+'" type="button">'+esc(m.name)+'</button></td>'+
      imp.years.map(function(y){return '<td data-label="'+y+'" class="num">'+fmt(m.years[y]||0)+"</td>";}).join("")+
      '<td data-label="Growth" class="num"><span class="'+(m.growth>=0?"positive":"negative")+'">'+pct(m.growth)+"</span></td></tr>";
  }).join("");
  el("trend-table").innerHTML='<div class="table-card" style="box-shadow:none"><table><thead>'+head+"</thead><tbody>"+body+"</tbody></table></div>";
}

function renderScores(){
  el("score-list").innerHTML=scores().map(function(s,i){
    var reasons=[];
    reasons.push("Demand "+(s.growth>=0?"growing":"falling")+" at "+pct(s.growth)+" in the latest year.");
    reasons.push("Profit margin "+s.margin.toFixed(1)+"% ("+birr(s.profit)+" "+(profitIsSample?"sample":"uploaded")+" profit).");
    reasons.push("Sells through "+s.sellThrough.toFixed(0)+"% of stock bought; about "+s.monthsCover.toFixed(1)+" months of stock left.");
    reasons.push("Expiry safety: "+(profitIsSample?"sample stock":"stock")+" good for about "+s.expiryMonths+" months.");
    return '<div class="score-card" data-med="'+esc(s.name)+'" tabindex="0" role="button" aria-label="See details and graph for '+esc(s.name)+'"><div class="score-head"><div><h3>'+(i+1)+'. <button class="med-link" data-med="'+esc(s.name)+'" type="button">'+esc(s.name)+'</button></h3><p>'+(i===0?"Strongest overall case for the next order.":i===1?"Strong alternative if supplier price or cash favours it.":"Lower priority under the current data.")+'</p></div>'+
      '<div class="score-num"><b>'+Math.round(s.total)+'</b><span>out of 100</span></div></div>'+
      '<div class="score-parts">'+s.parts.map(function(p){
        return '<div class="part"><p class="pl">'+p[0]+"</p><span class=\"pv\">"+p[1].toFixed(1)+" / "+p[2]+'</span><div class="track"><div class="fill" style="width:'+(p[1]/p[2]*100).toFixed(0)+'%"></div></div></div>';
      }).join("")+"</div>"+
      '<ul class="reasons">'+reasons.map(function(r){return "<li>"+esc(r)+"</li>";}).join("")+'</ul><button class="btn see-detail" data-med="'+esc(s.name)+'" type="button">See details and graph →</button></div>';
  }).join("");
}

var COMPARE=[
  ["Checking a medicine's import history","Log in to EFDA, search page by page, write numbers down, repeat for each importer.","Filter by medicine once. Every importer, year and quantity appears together, with totals."],
  ["Working out totals and rankings","Copy figures into Excel and build formulas again each time; one typing error changes the answer.","Totals, rankings, growth and margins are calculated automatically from the organised records."],
  ["Knowing what profited most","Search invoices and sales notes, subtract costs medicine by medicine.","Profit and margin per medicine on one screen, from Kabana's own records."],
  ["Preparing a report for management","Hours of searching, calculating and formatting before the meeting.","The dashboard is the report: current answers, ready to present."],
  ["Deciding the next import","Memory and habit, with demand, stock and expiry checked separately — or not at all.","A ranked suggestion with reasons: demand, margin, sales speed, stock and expiry together."],
  ["Stock and expiry follow-up","Discovered when stock runs out or medicine is close to expiry.","Low-stock, expiry and registration alerts surface the problem early."]
];
function renderCompare(){
  el("compare").innerHTML='<div class="compare-row compare-head"><div class="task">Everyday task</div><div class="before">Today</div><div class="after">With the system</div></div>'+
    COMPARE.map(function(c){
      return '<div class="compare-row"><div class="task">'+esc(c[0])+'</div><div class="before">'+esc(c[1])+'</div><div class="after">'+esc(c[2])+"</div></div>";
    }).join("");
}

function renderAll(){renderDashboard();renderFilters();renderRecords();renderAnalysis();renderScores();renderKabana();renderCompare();}

/* ---------- Tabs ---------- */
document.querySelectorAll(".tab").forEach(function(tab){
  tab.addEventListener("click",function(){
    document.querySelectorAll(".tab").forEach(function(t){t.setAttribute("aria-selected","false");});
    tab.setAttribute("aria-selected","true");
    document.querySelectorAll("section.panel").forEach(function(p){p.classList.remove("active");});
    el("panel-"+tab.dataset.panel).classList.add("active");
    var nav=document.querySelector("nav.tabs");
    window.scrollTo({top:nav.getBoundingClientRect().top+window.scrollY,behavior:"smooth"});
  });
});

/* ---------- All importers / Only Kabana toggle ---------- */
function setView(mode,render){
  viewMode=mode;
  el("view-all").classList.toggle("active",mode==="all");
  el("view-kabana").classList.toggle("active",mode==="kabana");
  el("view-all").setAttribute("aria-pressed",mode==="all"?"true":"false");
  el("view-kabana").setAttribute("aria-pressed",mode==="kabana"?"true":"false");
  el("f-importer").disabled = mode==="kabana";
  if(mode==="kabana") el("f-importer").value="";
  displayLimit=30;
  if(render!==false) renderRecords();
}
el("view-all").addEventListener("click",function(){setView("all");});
el("view-kabana").addEventListener("click",function(){setView("kabana");});

/* ---------- Filters ---------- */
["f-search","f-medicine","f-importer","f-year"].forEach(function(id){
  el(id).addEventListener("input",function(){displayLimit=30;renderRecords();});
  el(id).addEventListener("change",function(){displayLimit=30;renderRecords();});
});
el("f-clear").addEventListener("click",function(){
  el("f-search").value="";el("f-medicine").value="";el("f-importer").value="";el("f-year").value="";
  setView("all");
});
el("show-more").addEventListener("click",function(){displayLimit+=30;renderRecords();});

/* ---------- CSV / JSON upload, templates, reset ---------- */
/* Pure parsing helpers (no page access) — shared by CSV and JSON. */
var FIELD_ALIASES={
  date:["date","import_date","date_imported","imported_on","import_day"],
  importer:["importer","importer_name","company","company_name","importer_company","organisation","organization"],
  medicine:["medicine","medicine_name","product","product_name","drug","drug_name","item","item_name"],
  quantity:["quantity","qty","quantity_imported","import_quantity","units_imported","units"],
  country:["country","supplier_country","country_of_origin","origin"],
  status:["status","import_status","permit_status","state"],
  sales:["sales","total_sales","sales_money","sales_amount","revenue","total_revenue","selling_amount"],
  cost:["cost","total_cost","buying_cost","purchase_cost","cost_amount"],
  profit:["profit","total_profit","net_profit"],
  stock:["stock","stock_left","quantity_in_stock","stock_quantity","remaining_stock","inventory"],
  expiryMonths:["expiry_months","months_to_expiry","months_until_expiry","expiry_in_months"],
  expiryDate:["expiry_date","expiration_date","expires_on","expiry"],
  sold:["sold","quantity_sold","units_sold","sold_quantity"],
  bought:["bought","quantity_bought","units_bought","bought_quantity","purchased","quantity_purchased"],
  registration:["registration","registration_expiry","registration_expires","registration_expiry_date"],
  unit:["unit","uom","pack_unit","quantity_unit","unit_of_measure"]
};
function normalizeKey(key){
  return String(key).trim().toLowerCase().replace(/[\s-]+/g,"_").replace(/[^a-z0-9_]/g,"");
}
function normalizedObject(raw){
  var out={};
  Object.keys(raw).forEach(function(k){
    var nk=normalizeKey(k);
    if(nk&&!(nk in out))out[nk]=raw[k];
  });
  return out;
}
function pickField(obj,field){
  var aliases=FIELD_ALIASES[field]||[field];
  for(var i=0;i<aliases.length;i++){
    if(aliases[i] in obj&&obj[aliases[i]]!==null&&obj[aliases[i]]!==undefined&&String(obj[aliases[i]]).trim()!=="")return obj[aliases[i]];
  }
  return undefined;
}
function hasField(obj,field){return pickField(obj,field)!==undefined;}
function parseNumberValue(value){
  if(typeof value==="number")return isFinite(value)?value:NaN;
  if(value===null||value===undefined)return NaN;
  var cleaned=String(value).trim().replace(/,/g,"").replace(/\s+/g,"").replace(/birr$/i,"").replace(/^birr/i,"");
  if(cleaned==="")return NaN;
  return Number(cleaned);
}
function validDateParts(y,m,d){
  if(m<1||m>12||d<1||d>31)return false;
  var dt=new Date(Date.UTC(y,m-1,d));
  return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d;
}
function pad2(n){return String(n).padStart(2,"0");}
function parseDateValue(value){
  if(value===null||value===undefined)return null;
  var s=String(value).trim();
  var m=/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s);
  if(m&&validDateParts(+m[1],+m[2],+m[3]))return m[1]+"-"+pad2(+m[2])+"-"+pad2(+m[3]);
  m=/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(s);
  if(m&&validDateParts(+m[1],+m[2],+m[3]))return m[1]+"-"+pad2(+m[2])+"-"+pad2(+m[3]);
  m=/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.exec(s);
  if(m&&validDateParts(+m[3],+m[2],+m[1]))return m[3]+"-"+pad2(+m[2])+"-"+pad2(+m[1]);
  return null;
}
function monthsFromNowTo(dateIso){
  var m=/^(\d{4})-(\d{2})/.exec(String(dateIso||""));
  if(!m)return null;
  var now=new Date();
  return Math.max(0,(Number(m[1])-now.getFullYear())*12+(Number(m[2])-(now.getMonth()+1)));
}
function parseCSV(text){
  var rows=[],row=[],field="",quoted=false;
  for(var i=0;i<text.length;i++){
    var c=text[i];
    if(quoted){
      if(c==='"'){ if(text[i+1]==='"'){field+='"';i++;} else quoted=false; }
      else field+=c;
    }else if(c==='"') quoted=true;
    else if(c===","){row.push(field);field="";}
    else if(c==="\n"||c==="\r"){
      if(c==="\r"&&text[i+1]==="\n")i++;
      row.push(field);field="";
      if(row.length>1||row[0].trim()!=="")rows.push(row);
      row=[];
    }else field+=c;
  }
  row.push(field);
  if(row.length>1||row[0].trim()!=="")rows.push(row);
  return rows;
}
function extractJsonRecords(data){
  if(Array.isArray(data))return data;
  if(!data||typeof data!=="object")return null;
  var wrapKeys=["data","records","imports","import_records","results","items"];
  for(var i=0;i<wrapKeys.length;i++){
    var v=data[wrapKeys[i]];
    if(Array.isArray(v))return v;
    if(v&&typeof v==="object"){
      var nested=extractJsonRecords(v);
      if(nested)return nested;
    }
  }
  var self=normalizedObject(data);
  if(hasField(self,"medicine"))return [data];
  var values=Object.keys(data).map(function(k){return data[k];});
  if(values.length&&values.every(function(v){return v&&typeof v==="object"&&!Array.isArray(v);})&&
     values.some(function(v){return hasField(normalizedObject(v),"medicine");}))return values;
  return null;
}
/* One raw record -> {record, financial} or {error}. label is like "record 3" / "row 4". */
function normalizeRecord(raw,label,source){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))
    return {error:label+": each record must be an object with date, importer, medicine and quantity"};
  var obj=normalizedObject(raw);
  var medicine=pickField(obj,"medicine"), importer=pickField(obj,"importer");
  medicine=medicine===undefined?"":String(medicine).trim();
  importer=importer===undefined?"":String(importer).trim();
  if(!medicine)return {error:label+": medicine is missing (use medicine, medicine_name or product)"};
  if(!importer&&source==="kabana")importer="Kabana Pharmaceuticals";
  if(!importer)return {error:label+": importer is missing (use importer, importer_name or company)"};
  var dateRaw=pickField(obj,"date");
  var date=parseDateValue(dateRaw);
  if(!date)return {error:label+": date must look like 2026-01-15 (YYYY-MM-DD)"};
  var quantity=parseNumberValue(pickField(obj,"quantity"));
  if(!(quantity>0))return {error:label+": quantity must be a number above zero (use quantity or qty)"};
  var country=pickField(obj,"country"), status=pickField(obj,"status"), unit=pickField(obj,"unit");
  var record={date:date,importer:importer,medicine:medicine,quantity:quantity,
    country:country===undefined?"—":String(country).trim()||"—",
    status:status===undefined?"Completed":String(status).trim()||"Completed",
    unit:unit===undefined?"units":String(unit).trim()||"units"};
  /* Optional Kabana money/stock figures. Invalid optional values are ignored, not fatal. */
  var financial=null;
  ["sales","cost","profit","stock","expiryMonths","sold","bought"].forEach(function(f){
    if(hasField(obj,f)){
      var n=parseNumberValue(pickField(obj,f));
      if(isFinite(n)&&(f==="profit"||n>=0)){
        if(!financial)financial={};
        financial[f]=n;
      }
    }
  });
  if(hasField(obj,"expiryDate")){
    var expRaw=String(pickField(obj,"expiryDate")).trim();
    var expDate=parseDateValue(expRaw)||(/^\d{4}-\d{2}$/.test(expRaw)?expRaw+"-01":null);
    var expMonths=expDate?monthsFromNowTo(expDate):null;
    if(expMonths!==null){ if(!financial)financial={}; if(financial.expiryMonths===undefined)financial.expiryMonths=expMonths; }
  }
  if(hasField(obj,"registration")){
    var regRaw=String(pickField(obj,"registration")).trim();
    var regDate=parseDateValue(regRaw);
    var reg=regDate?regDate.slice(0,7):(/^\d{4}-\d{2}$/.test(regRaw)?regRaw:null);
    if(reg){ if(!financial)financial={}; financial.registration=reg; }
  }
  return {record:record,financial:financial};
}
function normalizeRecords(rawList,labelForIndex,source){
  var entries=[],errors=[];
  rawList.forEach(function(raw,i){
    var out=normalizeRecord(raw,labelForIndex(i),source);
    if(out.error)errors.push(out.error);
    else entries.push(out);
  });
  return {entries:entries,errors:errors};
}
/* Build Kabana profit data from uploaded sales/cost/profit figures.
   Only Kabana's own records count toward Kabana profit. Returns null when
   the file carries no Kabana money figures (profit then stays sample). */
function collectKabanaFinancials(entries){
  var groups={},order=[];
  entries.forEach(function(e){
    var f=e.financial;
    if(!f)return;
    if(e.record.importer.toLowerCase().indexOf("kabana")!==0)return;
    if(f.sales===undefined&&f.cost===undefined&&f.profit===undefined)return;
    var name=e.record.medicine;
    if(!groups[name]){
      groups[name]={sales:null,cost:null,profit:null,stock:null,expiryMonths:null,
        sold:null,bought:null,registration:null,quantity:0,stockDate:"",expiryDate:""};
      order.push(name);
    }
    var g=groups[name];
    g.quantity+=e.record.quantity;
    ["sales","cost","profit","sold","bought"].forEach(function(k){
      if(f[k]!==undefined)g[k]=(g[k]===null?0:g[k])+f[k];
    });
    /* Stock and expiry describe "now", so the latest-dated value wins. */
    if(f.stock!==undefined&&e.record.date>=g.stockDate){g.stock=f.stock;g.stockDate=e.record.date;}
    if(f.expiryMonths!==undefined&&e.record.date>=g.expiryDate){g.expiryMonths=f.expiryMonths;g.expiryDate=e.record.date;}
    if(f.registration)g.registration=f.registration;
  });
  if(!order.length)return null;
  var kabana={};
  order.forEach(function(name){
    var g=groups[name];
    var sales=g.sales,cost=g.cost,profit=g.profit;
    if(sales!==null&&cost!==null)profit=sales-cost;
    else if(sales!==null&&profit!==null)cost=sales-profit;
    else if(cost!==null&&profit!==null)sales=cost+profit;
    else if(profit!==null){sales=profit>0?profit:0;cost=sales-profit;}
    else if(sales!==null){cost=sales;profit=0;}
    else{sales=cost;profit=0;}
    var bought=g.bought!==null?g.bought:g.quantity;
    var stock=g.stock!==null?g.stock:0;
    var sold=g.sold!==null?g.sold:Math.max(0,bought-stock);
    kabana[name]={sales:sales,cost:cost,profit:profit,bought:bought,sold:sold,stock:stock,
      expiryMonths:g.expiryMonths!==null?g.expiryMonths:12,
      registration:g.registration||"—"};
  });
  return kabana;
}
/* ---------- Upload UI ---------- */
function showMsg(kind,text){var m=el("upload-msg");m.className="msg "+kind;m.textContent=text;}
function clearFilters(){
  el("f-search").value="";el("f-medicine").value="";el("f-importer").value="";el("f-year").value="";
}
function recordKey(r){
  return [r.date,r.importer.toLowerCase(),r.medicine.toLowerCase(),r.quantity,
    String(r.country).toLowerCase(),String(r.status).toLowerCase(),String(r.unit||"units").toLowerCase()].join("|");
}
function mergeKabana(oldK,newK){
  var out=JSON.parse(JSON.stringify(oldK));
  Object.keys(newK).forEach(function(name){
    if(!out[name]){out[name]=newK[name];return;}
    var o=out[name],n=newK[name];
    o.sales=(Number(o.sales)||0)+(Number(n.sales)||0);
    o.cost=(Number(o.cost)||0)+(Number(n.cost)||0);
    o.profit=o.sales-o.cost;
    o.bought=(Number(o.bought)||0)+(Number(n.bought)||0);
    o.sold=(Number(o.sold)||0)+(Number(n.sold)||0);
    if(Number(n.stock)>0)o.stock=n.stock;
    if(n.expiryMonths)o.expiryMonths=n.expiryMonths;
    if(n.registration&&n.registration!=="—")o.registration=n.registration;
  });
  return out;
}
function loadEntries(normalized,fileName,kindLabel,unitLabel,source,mode){
  source=source||uploadSource; mode=mode||uploadMode;
  var entries=normalized.entries,errors=normalized.errors;
  if(!entries.length){
    showMsg("err","No valid records found in "+fileName+". "+errors.slice(0,3).join("; ")+
      ". Each record needs date, medicine and quantity"+(source==="kabana"?" (importer can be left out for Kabana records)":", plus importer")+". Current data was kept.");
    return;
  }
  /* Drop exact duplicates inside the file itself. */
  var seen={},unique=[],dupInFile=0;
  entries.forEach(function(e){
    var k=recordKey(e.record);
    if(seen[k])dupInFile++;
    else{seen[k]=1;unique.push(e);}
  });
  var added,dupExisting=0,appliedEntries=unique;
  if(mode==="add"){
    var existing={}; records.forEach(function(r){existing[recordKey(r)]=1;});
    var fresh=unique.filter(function(e){return !existing[recordKey(e.record)];});
    dupExisting=unique.length-fresh.length;
    if(!fresh.length){
      showMsg("ok","No new records in "+fileName+" ("+kindLabel+" · "+SOURCE_LABELS[source]+"): all "+
        fmt(unique.length)+" record(s) are already in the current data, so nothing changed. Total records now: "+fmt(records.length)+".");
      return;
    }
    records=records.concat(fresh.map(function(e){return e.record;}));
    added=fresh.length; appliedEntries=fresh;
    if(dataState==="sample")dataState="mixed";
    usingSample=false;
  }else{
    records=unique.map(function(e){return e.record;});
    added=unique.length;
    dataState="uploaded"; usingSample=false;
  }
  records.sort(function(a,b){return b.date<a.date?-1:1;});
  displayLimit=30;
  /* Profit: EFDA files never carry it; Kabana/mixed files use sales/cost as present. */
  var kabana=(source==="efda")?null:collectKabanaFinancials(appliedEntries);
  var profitNote;
  if(kabana){
    if(mode==="add"&&!profitIsSample){
      KABANA=mergeKabana(KABANA,kabana);
      profitNote=" Profit figures were added to the uploaded Kabana figures already here.";
    }else{
      KABANA=kabana;
      profitNote=" Profit, margin, stock and expiry also come from the sales/cost figures in your file.";
    }
    profitIsSample=false;
  }else if(mode==="replace"){
    KABANA=JSON.parse(JSON.stringify(KABANA_SAMPLE)); profitIsSample=true;
    profitNote=(source==="efda")
      ?" Kabana profit remains sample data, because EFDA import records do not hold profit."
      :" Kabana profit remains sample data, because this file has no Kabana sales/cost figures.";
  }else{
    profitNote=profitIsSample
      ?" Kabana profit remains sample data, because no Kabana sales/cost figures have been uploaded yet."
      :" The uploaded Kabana profit figures already here were kept.";
  }
  clearFilters();
  renderAll();
  var dupTotal=dupInFile+dupExisting;
  var unitSet={}; records.forEach(function(r){unitSet[String(r.unit||"units").toLowerCase()]=r.unit||"units";});
  var unitList=Object.keys(unitSet).map(function(k){return unitSet[k];});
  var unitWarn=unitList.length>1?" WARNING: this data mixes quantity units ("+unitList.join(", ")+") — totals add them together, so confirm one unit (packs, boxes, tablets…) before trusting quantity totals.":"";
  showMsg("ok",(mode==="add"
      ?"Added "+fmt(added)+" new record(s) from "+fileName
      :"Replaced current data with "+fmt(added)+" record(s) from "+fileName)+
    " ("+kindLabel+" · "+SOURCE_LABELS[source]+" · "+(mode==="add"?"Add to current data":"Replace current data")+"). "+
    "Total records now: "+fmt(records.length)+". Dashboard, records, analysis and next-import suggestion now use this data."+
    (dupTotal?" Skipped "+fmt(dupTotal)+" exact duplicate(s).":"")+
    (errors.length?" Skipped "+errors.length+" invalid "+unitLabel+": "+errors.slice(0,3).join("; ")+".":"")+
    profitNote+unitWarn);
}
function handleJsonText(text,fileName,source,mode){
  var data;
  try{data=JSON.parse(text);}
  catch(e){
    showMsg("err","That file is not valid JSON, so nothing was changed. Check for missing commas or brackets, "+
      "or download the JSON example and copy its shape. Current data was kept.");
    return;
  }
  var list=extractJsonRecords(data);
  if(!list){
    showMsg("err","The JSON was read, but no list of records was found. Use a list like [ {...}, {...} ] "+
      "or {\"data\": [ ... ]} / {\"records\": [ ... ]}. Each record needs date, importer, medicine and quantity. Current data was kept.");
    return;
  }
  if(!list.length){
    showMsg("err","That JSON list is empty — there are no records to load. Current data was kept.");
    return;
  }
  loadEntries(normalizeRecords(list,function(i){return "record "+(i+1);},source||uploadSource),fileName,"JSON","record(s)",source||uploadSource,mode||uploadMode);
}
function handleCsvText(text,fileName,source,mode){
  var rows=parseCSV(text);
  if(rows.length<2){
    showMsg("err","That CSV has no data rows. Download the CSV template, add records under the header row, and upload again. Current data was kept.");
    return;
  }
  source=source||uploadSource;
  var header=rows[0].map(function(h){return normalizeKey(h);});
  var required=(source==="kabana")?["date","medicine","quantity"]:["date","importer","medicine","quantity"];
  var missing=required.filter(function(f){
    return !FIELD_ALIASES[f].some(function(a){return header.indexOf(a)>=0;});
  });
  if(missing.length){
    showMsg("err","Missing column(s): "+missing.join(", ")+". The header needs "+required.join(", ")+
      " (country and status are optional; names like medicine_name, import_date and qty also work). Current data was kept.");
    return;
  }
  var rawList=rows.slice(1).map(function(r){
    var obj={};
    header.forEach(function(h,i){if(h&&!(h in obj))obj[h]=r[i];});
    return obj;
  });
  loadEntries(normalizeRecords(rawList,function(i){return "row "+(i+2);},source),fileName,"CSV","row(s)",source,mode||uploadMode);
}
function updateChoiceSummary(){
  document.querySelectorAll("[data-source]").forEach(function(b){
    var on=b.dataset.source===uploadSource;
    b.classList.toggle("selected",on); b.setAttribute("aria-pressed",on?"true":"false");
  });
  document.querySelectorAll("[data-mode]").forEach(function(b){
    var on=b.dataset.mode===uploadMode;
    b.classList.toggle("selected",on); b.setAttribute("aria-pressed",on?"true":"false");
  });
  el("choice-summary").textContent="You chose: "+SOURCE_LABELS[uploadSource]+" · "+
    (uploadMode==="add"?"Add to current data":"Replace current data")+
    ". Now choose Upload CSV or Upload JSON.";
}
document.querySelectorAll("[data-source]").forEach(function(b){
  b.addEventListener("click",function(){uploadSource=b.dataset.source;updateChoiceSummary();});
});
document.querySelectorAll("[data-mode]").forEach(function(b){
  b.addEventListener("click",function(){uploadMode=b.dataset.mode;updateChoiceSummary();});
});
function wireFileInput(id,kind){
  el(id).addEventListener("change",function(){
    var file=this.files[0]; this.value="";
    if(!file)return;
    if(file.size>10*1024*1024){
      showMsg("err","That file is larger than 10 MB, so it was not loaded. Current data was kept.");
      return;
    }
    var source=uploadSource, mode=uploadMode;
    file.text().then(function(text){
      if(!text.trim()){
        showMsg("err","That file is empty, so nothing was loaded. Current data was kept.");
        return;
      }
      var trimmed=text.trim();
      var looksJson=trimmed.charAt(0)==="["||trimmed.charAt(0)==="{";
      if(kind==="CSV"&&looksJson){
        showMsg("err","That file looks like JSON, not CSV. Please use the Upload JSON button instead. Current data was kept.");
        return;
      }
      if(kind==="JSON"&&!looksJson){
        showMsg("err","That file does not look like JSON. Please use the Upload CSV button, or check the JSON example. Current data was kept.");
        return;
      }
      if(kind==="JSON")handleJsonText(text,file.name,source,mode);
      else handleCsvText(text,file.name,source,mode);
    }).catch(function(){
      showMsg("err","The file could not be read. Please upload a "+kind+" file. Current data was kept.");
    });
  });
}
wireFileInput("data-file-csv","CSV");
wireFileInput("data-file-json","JSON");
function downloadFile(name,content,type){
  var a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([content],{type:type}));
  a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href);},2000);
}
el("csv-template").addEventListener("click",function(){
  var csv;
  if(uploadSource==="kabana"){
    csv="date,medicine,quantity,unit,country,status,sales,cost,stock,expiry_months\n"+
      "2026-01-15,Paracetamol 500mg,12000,units,India,Completed,900000,690000,4200,14\n"+
      "2026-03-01,Metformin 850mg,7500,units,India,Completed,800000,550000,1450,18\n";
  }else if(uploadSource==="efda"){
    csv="date,importer,medicine,quantity,unit,country,status\n"+
      "2026-01-15,Kabana Pharmaceuticals,Paracetamol 500mg,12000,units,India,Completed\n"+
      "2026-02-03,Addis Pharma Trading,Metformin 850mg,8000,units,India,Completed\n";
  }else{
    csv="date,importer,medicine,quantity,unit,country,status,sales,cost,stock,expiry_months\n"+
      "2026-01-15,Kabana Pharmaceuticals,Paracetamol 500mg,12000,units,India,Completed,900000,690000,4200,14\n"+
      "2026-02-03,Addis Pharma Trading,Metformin 850mg,8000,units,India,Completed,,,,\n";
  }
  downloadFile("kabana-"+uploadSource+"-records-template.csv",csv,"text/csv");
});
el("json-template").addEventListener("click",function(){
  var rows=[
    {date:"2025-03-10",importer:"Kabana Pharmaceuticals",medicine:"Paracetamol 500mg",quantity:10000,unit:"units",country:"India",status:"Completed",sales:750000,cost:575000,bought:10000,sold:8800,stock:4200,expiry_months:14,registration:"2028-03"},
    {date:"2026-01-15",importer:"Kabana Pharmaceuticals",medicine:"Paracetamol 500mg",quantity:12000,unit:"units",country:"India",status:"Completed",sales:900000,cost:690000,bought:12000,sold:10500,stock:4200,expiry_months:14,registration:"2028-03"},
    {date:"2025-06-02",importer:"Addis Pharma Trading",medicine:"Paracetamol 500mg",quantity:9000,unit:"units",country:"India",status:"Completed"},
    {date:"2026-02-03",importer:"Addis Pharma Trading",medicine:"Metformin 850mg",quantity:8000,unit:"units",country:"India",status:"Completed"},
    {date:"2025-04-18",importer:"Kabana Pharmaceuticals",medicine:"Metformin 850mg",quantity:6000,unit:"units",country:"India",status:"Completed",sales:640000,cost:440000,bought:6000,sold:5600,stock:1450,expiry_months:18,registration:"2028-09"},
    {date:"2026-03-01",importer:"Kabana Pharmaceuticals",medicine:"Metformin 850mg",quantity:7500,unit:"units",country:"India",status:"Completed",sales:800000,cost:550000,bought:7500,sold:7000,stock:1450,expiry_months:18,registration:"2028-09"}
  ];
  if(uploadSource==="efda"){
    rows=rows.map(function(r){var o={};["date","importer","medicine","quantity","unit","country","status"].forEach(function(k){o[k]=r[k];});return o;});
  }else if(uploadSource==="kabana"){
    rows=rows.filter(function(r){return r.importer.indexOf("Kabana")===0;})
      .map(function(r){var o={};Object.keys(r).forEach(function(k){if(k!=="importer")o[k]=r[k];});return o;});
  }
  downloadFile("kabana-"+uploadSource+"-records-example.json",JSON.stringify({data:rows},null,2)+"\n","application/json");
});
el("data-reset").addEventListener("click",function(){
  records=buildSampleRecords();usingSample=true;dataState="sample";displayLimit=30;
  KABANA=JSON.parse(JSON.stringify(KABANA_SAMPLE));profitIsSample=true;
  clearFilters();
  setView("all",false);
  renderAll();
  showMsg("ok","Sample data restored. All figures again come from the demo dataset.");
});


/* ---------- Importer comparison ---------- */
function renderImporters(){
  var by={}, total=0;
  records.forEach(function(r){ total+=r.quantity;
    if(!by[r.importer]) by[r.importer]={name:r.importer,qty:0,count:0,meds:{},last:r.date};
    var b=by[r.importer]; b.qty+=r.quantity; b.count++; b.meds[r.medicine]=1; if(r.date>b.last)b.last=r.date;
  });
  var list=Object.keys(by).map(function(k){var b=by[k];b.medCount=Object.keys(b.meds).length;b.share=b.qty/total*100;return b;})
    .sort(function(a,b){return b.qty-a.qty;});
  el("importer-table").innerHTML='<div class="table-card" style="box-shadow:none"><table><thead><tr><th>Importer</th><th class="num">Quantity (units)</th><th class="num">Share</th><th class="num">Imports</th><th class="num">Medicines</th><th>Latest import</th></tr></thead><tbody>'+
   list.map(function(b){return '<tr><td data-label="Importer"><button class="med-link" data-importer="'+esc(b.name)+'" type="button">'+esc(b.name)+'</button>'+(b.name.indexOf("Kabana")===0?' <span class="pill">You</span>':'')+'</td><td data-label="Quantity (units)" class="num">'+fmt(b.qty)+' <span class="qty-unit">units</span></td><td data-label="Share" class="num">'+b.share.toFixed(1)+'%</td><td data-label="Imports" class="num">'+b.count+'</td><td data-label="Medicines" class="num">'+b.medCount+'</td><td data-label="Latest">'+esc(b.last)+'</td></tr>';}).join("")+
   '</tbody></table></div>';
}
var _renderAnalysis=renderAnalysis;
renderAnalysis=function(){_renderAnalysis();renderImporters();};


/* ---------- For Kabana (Kabana Pharmaceuticals only) ---------- */
function kabanaRecords(){return records.filter(function(r){return r.importer.toLowerCase().indexOf("kabana")===0;});}
function suggestedOrder(p){
  if(!p)return null;
  var monthly=(Number(KABANA[p.name]&&KABANA[p.name].sold)||0)/12;
  if(!(monthly>0))return null;
  var low=Math.max(0,Math.round((monthly*3-p.stock)/100)*100);
  var high=Math.max(low,Math.round((monthly*4-p.stock)/100)*100);
  return {low:low,high:high,monthly:monthly};
}
function medStatus(p){
  if(p.monthsCover<2)return "Reorder soon";
  if(p.expiryMonths<=6)return "Watch expiry";
  if(p.sellThrough<80||p.monthsCover>4)return "Slow-moving";
  return "Healthy";
}
function renderKabana(){
  var body=el("kabana-body"); if(!body)return;
  var kab=kabanaRecords(), prof=profitStats(), imp=importStats();
  var totalQty=records.reduce(function(t,r){return t+r.quantity;},0);
  var kabQty=kab.reduce(function(t,r){return t+r.quantity;},0);
  var share=totalQty?kabQty/totalQty*100:0;
  var totalProfit=prof.reduce(function(t,x){return t+x.profit;},0);
  var totalSales=prof.reduce(function(t,x){return t+x.sales;},0);
  var margin=totalSales?totalProfit/totalSales*100:0;
  var byYear={}; kab.forEach(function(r){var y=r.date.slice(0,4);byYear[y]=(byYear[y]||0)+r.quantity;});
  var kabByMed={}; kab.forEach(function(r){kabByMed[r.medicine]=(kabByMed[r.medicine]||0)+r.quantity;});
  var profitLabel=profitIsSample?"sample":"uploaded";
  if(!kab.length){
    body.innerHTML='<div class="note"><strong>No Kabana records in the current data.</strong> Upload Kabana company records (or a mixed file that includes Kabana Pharmaceuticals) in Data In, and this view will calculate Kabana imports, share, profit, stock risks and actions. Nothing is invented here.</div>';
    return;
  }
  var html='<div class="kpis">'+
    [["Kabana import records",fmt(kab.length),fmt(kabQty)+" units imported by Kabana"],
     ["Share of all imports",share.toFixed(1)+"%","Kabana quantity ÷ all importers' quantity (units)"],
     ["Kabana profit ("+profitLabel+")",birr(totalProfit),"Sales minus cost, "+prof.length+" medicines"],
     ["Overall margin",margin.toFixed(1)+"%","Profit per birr of Kabana sales"]]
    .map(function(k){return '<div class="kpi"><p class="label">'+k[0]+'</p><p class="value">'+k[1]+'</p><p class="sub">'+k[2]+'</p></div>';}).join("")+'</div>';
  if(profitIsSample&&dataState!=="sample")
    html+='<p class="unit-note"><strong>Note:</strong> import figures come from your uploaded records, but profit, stock and expiry below are still <strong>sample</strong> figures — upload Kabana records with sales, cost, stock and expiry to replace them.</p>';

  /* Medicine table */
  html+='<div class="card" style="margin-top:24px"><h3>Kabana medicines</h3><p class="hint">Profit and margin in birr / % ('+profitLabel+'); quantities and stock in units. Tap a medicine for its graph and detail.</p><div class="table-card" style="box-shadow:none"><table><thead><tr><th>Medicine</th><th class="num">Kabana imports (units)</th><th class="num">Profit</th><th class="num">Margin</th><th class="num">Stock (units)</th><th class="num">Expiry</th><th>Status</th></tr></thead><tbody>'+
    prof.map(function(x){
      return '<tr><td data-label="Medicine"><button class="med-link" data-med="'+esc(x.name)+'" type="button">'+esc(x.name)+'</button></td>'+
      '<td data-label="Kabana imports (units)" class="num">'+fmt(kabByMed[x.name]||0)+' <span class="qty-unit">units</span></td>'+
      '<td data-label="Profit" class="num">'+birr(x.profit)+'</td>'+
      '<td data-label="Margin" class="num">'+x.margin.toFixed(1)+'%</td>'+
      '<td data-label="Stock (units)" class="num">'+fmt(x.stock)+' <span class="qty-unit">units · ~'+x.monthsCover.toFixed(1)+' mo</span></td>'+
      '<td data-label="Expiry" class="num">~'+x.expiryMonths+' months</td>'+
      '<td data-label="Status"><span class="status-pill">'+medStatus(x)+'</span></td></tr>';
    }).join("")+'</tbody></table></div></div>';

  /* Trend graph */
  html+='<div class="card" style="margin-top:24px"><h3>Kabana imports by year</h3><p class="hint">Quantity imported by Kabana Pharmaceuticals each year, in units.</p><div class="bars">'+
    barRows(imp.years.map(function(y){return {label:y,value:byYear[y]||0,display:fmt(byYear[y]||0)+" units"};}))+'</div></div>';

  /* Best / worst */
  var byMargin=prof.slice().sort(function(a,b){return b.margin-a.margin;});
  html+='<div class="grid2" style="margin-top:24px"><div class="card"><h3>Best for Kabana</h3><p class="hint">Highest profit and highest margin ('+profitLabel+').</p><div class="rank-list">'+
    [prof[0],byMargin[0]].map(function(x,i){return '<div class="rank"><span class="pos">'+(i+1)+'</span><div><h4><button class="med-link" data-med="'+esc(x.name)+'" type="button">'+esc(x.name)+'</button></h4><p>'+(i===0?"Most profit":"Best margin")+' · stock ~'+x.monthsCover.toFixed(1)+' months</p></div><div class="big">'+(i===0?birr(x.profit):x.margin.toFixed(1)+"%")+'<small>'+(i===0?x.margin.toFixed(1)+"% margin":birr(x.profit)+" profit")+'</small></div></div>';}).join("")+
    '</div></div><div class="card"><h3>Weakest for Kabana</h3><p class="hint">Lowest profit and lowest margin — check price, demand or supplier cost.</p><div class="rank-list">'+
    [prof[prof.length-1],byMargin[byMargin.length-1]].map(function(x,i){return '<div class="rank"><span class="pos">'+(i+1)+'</span><div><h4><button class="med-link" data-med="'+esc(x.name)+'" type="button">'+esc(x.name)+'</button></h4><p>'+(i===0?"Least profit":"Lowest margin")+' · sells through '+x.sellThrough.toFixed(0)+'% of stock bought</p></div><div class="big">'+(i===0?birr(x.profit):x.margin.toFixed(1)+"%")+'<small>'+(i===0?x.margin.toFixed(1)+"% margin":birr(x.profit)+" profit")+'</small></div></div>';}).join("")+
    '</div></div></div>';

  /* Reorder watchlist + slow-moving capital */
  var reorder=prof.filter(function(x){return x.monthsCover<2.5;}).sort(function(a,b){return a.monthsCover-b.monthsCover;});
  var slow=prof.map(function(x){
      var bought=Number(KABANA[x.name]&&KABANA[x.name].bought)||0;
      x.capital=bought?x.stock*(x.cost/bought):0; return x;
    }).filter(function(x){return x.monthsCover>2.5||x.sellThrough<85;})
    .sort(function(a,b){return b.capital-a.capital;});
  html+='<div class="grid2" style="margin-top:24px"><div class="card"><h3>Reorder watchlist</h3><p class="hint">Under about 2.5 months of stock left. Suggested range covers roughly 3–4 months of sales at the current speed, minus stock on hand — an estimate, not a guarantee.</p>'+
    (reorder.length?'<div class="rank-list">'+reorder.map(function(x){
      var o=suggestedOrder(x);
      return '<div class="rank"><span class="pos">!</span><div><h4><button class="med-link" data-med="'+esc(x.name)+'" type="button">'+esc(x.name)+'</button></h4><p>'+fmt(x.stock)+' units left · ~'+x.monthsCover.toFixed(1)+' months · margin '+x.margin.toFixed(1)+'%</p></div><div class="big">'+(o?fmt(o.low)+"–"+fmt(o.high):"—")+'<small>units suggested</small></div></div>';
    }).join("")+'</div>':'<p class="hint">Nothing needs reordering soon in the current data.</p>')+'</div>'+
    '<div class="card"><h3>Slow-moving — capital tied up</h3><p class="hint">Stock sitting in the store is money that cannot work elsewhere. Capital ≈ stock × average buying cost per unit ('+profitLabel+').</p>'+
    (slow.length?'<div class="rank-list">'+slow.map(function(x){
      return '<div class="rank"><span class="pos">•</span><div><h4><button class="med-link" data-med="'+esc(x.name)+'" type="button">'+esc(x.name)+'</button></h4><p>'+fmt(x.stock)+' units · ~'+x.monthsCover.toFixed(1)+' months of stock · expiry ~'+x.expiryMonths+' months</p></div><div class="big">'+birr(x.capital)+'<small>capital tied</small></div></div>';
    }).join("")+'</div>':'<p class="hint">No slow-moving stock stands out in the current data.</p>')+'</div></div>';

  /* Alerts */
  var alerts=[];
  prof.forEach(function(x){
    if(x.monthsCover<1)alerts.push({med:x.name,t:"Low stock — "+x.name,d:"About "+x.monthsCover.toFixed(1)+" months left ("+fmt(x.stock)+" units). Order now or risk running out."});
    if(x.expiryMonths<=6)alerts.push({med:x.name,t:"Expiry risk — "+x.name,d:"Expires in about "+x.expiryMonths+" months with "+fmt(x.stock)+" units on hand. Push sales before it becomes a loss."});
    var rm=monthsUntilYearMonth(x.registration);
    if(rm!==null&&rm<=6)alerts.push({med:x.name,t:"Registration renewal — "+x.name,d:"Registration expires "+x.registration+". Start renewal early."});
  });
  html+='<div class="card" style="margin-top:24px"><h3>Kabana alerts</h3><p class="hint">Low stock, expiry and registration — only Kabana, nothing else.</p><div class="alerts">'+
    (alerts.length?alerts.map(function(a,i){return '<div class="alert"><span class="dot'+(i>1?" soft":"")+'"></span><div><strong><button class="med-link" data-med="'+esc(a.med)+'" type="button">'+esc(a.t)+'</button></strong><p>'+esc(a.d)+'</p></div></div>';}).join(""):'<p class="hint">No Kabana alerts in the current data.</p>')+'</div></div>';

  /* Action list */
  var actions=[];
  reorder.slice(0,3).forEach(function(x){var o=suggestedOrder(x);actions.push({verb:"Reorder",med:x.name,text:"about "+x.monthsCover.toFixed(1)+" months of stock left"+(o?"; consider "+fmt(o.low)+"–"+fmt(o.high)+" units (estimate)":"")+". Check supplier price and cash first."});});
  prof.filter(function(x){return x.expiryMonths<=6;}).forEach(function(x){actions.push({verb:"Watch expiry",med:x.name,text:"expires in about "+x.expiryMonths+" months with "+fmt(x.stock)+" units on hand — sell through or discount, and do not order more yet."});});
  slow.slice(0,2).forEach(function(x){actions.push({verb:"Push sales",med:x.name,text:fmt(x.stock)+" units sitting (~"+birr(x.capital)+" tied up, ~"+x.monthsCover.toFixed(1)+" months of stock). Promote it before buying more."});});
  prof.filter(function(x){return x.monthsCover>4;}).forEach(function(x){actions.push({verb:"Avoid over-ordering",med:x.name,text:"already ~"+x.monthsCover.toFixed(1)+" months of stock — skip this medicine in the next order."});});
  if(!actions.length)actions.push({verb:"Steady",med:prof[0].name,text:"no urgent Kabana action in the current data; keep watching stock and expiry."});
  html+='<div class="card" style="margin-top:24px"><h3>Action list for management</h3><p class="hint">Derived from the figures above, with the reason for each action. Management still decides.</p><div class="kabana-actions">'+
    actions.map(function(a){return '<div class="action-item"><span class="verb">'+esc(a.verb)+'</span><p><button class="med-link" data-med="'+esc(a.med)+'" type="button">'+esc(a.med)+'</button> — '+esc(a.text)+'</p></div>';}).join("")+'</div></div>';

  body.innerHTML=html;
}

/* ---------- Medicine detail drawer ---------- */
function openMedicine(name){
  var imp=importStats(), m=null; imp.list.forEach(function(x){if(x.name===name)m=x;});
  var p=null; profitStats().forEach(function(x){if(x.name===name)p=x;});
  var sc=null; scores().forEach(function(x){if(x.name===name)sc=x;});
  var mine=records.filter(function(r){return r.medicine===name;});
  var kab=mine.filter(function(r){return r.importer.indexOf("Kabana")===0;});
  var html='<span class="sample-tag">'+(dataState==="sample"&&profitIsSample?"Sample data":dataState==="mixed"?"Sample + uploaded records":profitIsSample?"Uploaded records · sample profit":"Uploaded data")+'</span><h2>'+esc(name)+'</h2>';
  if(sc) html+='<p style="color:var(--muted);line-height:1.6;margin:0">Next-import score <strong style="color:var(--burgundy)">'+Math.round(sc.total)+' / 100</strong> — demand '+pct(sc.growth)+', margin '+sc.margin.toFixed(1)+'%, sells through '+sc.sellThrough.toFixed(0)+'% of stock bought.</p>';
  html+='<div class="detail-grid">';
  if(m){ html+='<div class="detail"><p class="l">Imported (all importers)</p><span class="v">'+fmt(m.total)+' units</span></div>'+
    '<div class="detail"><p class="l">Imports · importers</p><span class="v">'+m.count+' · '+m.importerCount+'</span></div>'+
    '<div class="detail"><p class="l">Latest-year growth</p><span class="v">'+pct(m.growth)+'</span></div>'+
    '<div class="detail"><p class="l">Kabana share of imports</p><span class="v">'+(m.total?(kab.reduce(function(t,r){return t+r.quantity;},0)/m.total*100).toFixed(1):"0")+'% · '+kab.length+' records</span></div>'; }
  if(p){ html+='<div class="detail"><p class="l">Kabana profit ('+(profitIsSample?"sample":"uploaded")+')</p><span class="v">'+birr(p.profit)+'</span></div>'+
    '<div class="detail"><p class="l">Margin</p><span class="v">'+p.margin.toFixed(1)+'%</span></div>'+
    '<div class="detail"><p class="l">Stock left</p><span class="v">'+fmt(p.stock)+' units · ~'+p.monthsCover.toFixed(1)+' mo</span></div>'+
    '<div class="detail"><p class="l">Expiry · registration</p><span class="v">~'+p.expiryMonths+' mo · '+esc(p.registration)+'</span></div>'; }
  html+='</div>';
  if(m){
    var kabYears={}; kab.forEach(function(r){var y=r.date.slice(0,4);kabYears[y]=(kabYears[y]||0)+r.quantity;});
    var maxY=Math.max.apply(null,imp.years.map(function(y){return m.years[y]||0;}).concat([1]));
    html+='<h3 style="color:var(--burgundy)">Demand trend graph (units)</h3><div class="legend"><span>All importers</span><span class="kab">Kabana only</span></div><div class="year-graph">'+
      imp.years.map(function(y){
        var all=m.years[y]||0, kb=kabYears[y]||0;
        return '<div class="year-group"><p class="yg-label">'+y+'</p>'+
          '<div class="mini-bar"><span>All</span><span class="bar-track"><span class="bar-fill" style="display:block;width:'+(all/maxY*100).toFixed(1)+'%"></span></span><span class="num">'+fmt(all)+' units</span></div>'+
          '<div class="mini-bar"><span>Kabana</span><span class="bar-track"><span class="bar-fill soft" style="display:block;width:'+(kb/maxY*100).toFixed(1)+'%"></span></span><span class="num">'+fmt(kb)+' units</span></div></div>';
      }).join("")+'</div>';
  }
  if(p){
    var ord=suggestedOrder(p);
    html+='<h3 style="color:var(--burgundy);margin-top:22px">Suggested order range</h3>'+
      (ord?'<p style="line-height:1.65;margin:0"><strong style="color:var(--burgundy);font-size:1.15rem">'+fmt(ord.low)+'–'+fmt(ord.high)+' units</strong> — enough for roughly 3–4 months at the current sales speed (about '+fmt(ord.monthly)+' units/month, '+(profitIsSample?"sample":"uploaded")+' figures), minus the '+fmt(p.stock)+' units already in stock. An estimate to start the discussion, not a guarantee; check supplier price, cash and expiry first.</p>'
          :'<p style="line-height:1.65;margin:0;color:var(--muted)">Not calculable from the current data — Kabana sales-speed figures (quantity sold) are needed. Upload Kabana records with <code>sold</code> to enable this estimate.</p>');
  }
  if(sc){ html+='<h3 style="color:var(--burgundy);margin-top:22px">Why this score — '+Math.round(sc.total)+' / 100</h3><ul class="reasons" style="margin-bottom:14px"><li>Demand '+(sc.growth>=0?"growing":"falling")+' at '+pct(sc.growth)+' in the latest year (all importers, units).</li><li>Profit margin '+sc.margin.toFixed(1)+'% ('+birr(sc.profit)+' '+(profitIsSample?"sample":"uploaded")+' profit).</li><li>Sells through '+sc.sellThrough.toFixed(0)+'% of stock bought; about '+sc.monthsCover.toFixed(1)+' months of stock left.</li><li>Expiry safety: stock good for about '+sc.expiryMonths+' months.</li></ul>'+'<div class="score-parts" style="grid-template-columns:1fr 1fr">'+sc.parts.map(function(pt){return '<div class="part"><p class="pl">'+pt[0]+'</p><span class="pv">'+pt[1].toFixed(1)+' / '+pt[2]+'</span><div class="track"><div class="fill" style="width:'+(pt[1]/pt[2]*100).toFixed(0)+'%"></div></div></div>';}).join("")+'</div>'; }
  html+='<div class="note" style="margin-top:18px">'+(profitIsSample?"Sample profit figures for demonstration. ":"Profit figures from your uploaded file. ")+'A real decision also checks supplier price, cash available and registration validity.</div>';
  el("drawer-body").innerHTML=html;
  el("drawer-overlay").classList.add("open");
}
function closeDrawer(){el("drawer-overlay").classList.remove("open");}
el("drawer-close").addEventListener("click",closeDrawer);
el("drawer-overlay").addEventListener("click",function(e){if(e.target===this)closeDrawer();});
document.addEventListener("click",function(e){
  var med=e.target.closest("[data-med]"); if(med){openMedicine(med.dataset.med);return;}
  var impBtn=e.target.closest("[data-importer]");
  if(impBtn){ switchPanel("records"); el("f-search").value=""; el("f-medicine").value=""; el("f-year").value="";
    if(impBtn.dataset.importer.toLowerCase().indexOf("kabana")===0){ setView("kabana"); }
    else{ setView("all",false); el("f-importer").value=impBtn.dataset.importer; displayLimit=30; renderRecords(); } }
});
document.addEventListener("keydown",function(e){
  var card=e.target.closest?e.target.closest(".score-card[data-med]"):null;
  if(card&&(e.key==="Enter"||e.key===" ")&&e.target===card){e.preventDefault();openMedicine(card.dataset.med);return;}
  if(e.key==="Escape"){closeDrawer();el("report-overlay").classList.remove("open");}});

/* ---------- Panel switching (shared) ---------- */
function switchPanel(name){
  document.querySelectorAll(".tab").forEach(function(t){t.setAttribute("aria-selected",t.dataset.panel===name?"true":"false");});
  document.querySelectorAll("section.panel").forEach(function(p){p.classList.toggle("active",p.id==="panel-"+name);});
  var nav=document.querySelector("nav.tabs");
  window.scrollTo({top:nav.getBoundingClientRect().top+window.scrollY,behavior:"smooth"});
}

/* ---------- Guided 60-second demo ---------- */
var TOUR=[
 {panel:"dashboard",title:"Start with the answer",text:"This is the executive summary: what to import next, what profited most, and the biggest risk — before any searching. Everything below it supports these three points."},
 {panel:"records",title:"Every record, organised",text:"We just switched to “Only Kabana” for you — Kabana's records only, with their totals. One tap back to “All importers” shows everyone, and medicine, year and search filters still work on top.",act:function(){el("f-search").value="";el("f-medicine").value="";el("f-year").value="";setView("kabana");}},
 {panel:"analysis",title:"Demand and profit, calculated",text:"Most imported, most profitable, importer comparison and year-by-year trend — calculated automatically. Note: profit comes from Kabana's own records, not EFDA.",act:function(){el("f-search").value="";setView("all");}},
 {panel:"suggestion",title:"A suggestion with reasons",text:"Each medicine is scored out of 100 on demand, margin, sales speed, stock and expiry. Tap the top suggestion — or “See details and graph” — for its trend graph and suggested order range. Management still decides."},
 {panel:"kabana",title:"For Kabana itself",text:"A view only for Kabana Pharmaceuticals: its share of imports, profit and margin, reorder watchlist, slow-moving capital, expiry alerts and a plain action list for management."},
 {panel:"workload",title:"The daily load decreases",text:"Same everyday tasks, before and after: less searching, fewer errors, faster decisions, more time for suppliers and customers. That is the whole demo — thank you."}
];
var tourStep=-1;
function showTour(i){
  tourStep=i; var step=TOUR[i];
  switchPanel(step.panel); if(step.act)step.act();
  el("tour-tag").textContent="60-second demo · Step "+(i+1)+" of "+TOUR.length;
  el("tour-title").textContent=step.title; el("tour-text").textContent=step.text;
  el("tour-dots").innerHTML=TOUR.map(function(_,j){return '<span class="'+(j===i?"on":"")+'"></span>';}).join("");
  el("tour-back").style.visibility=i===0?"hidden":"visible";
  el("tour-next").textContent=i===TOUR.length-1?"Finish ✓":"Next →";
  el("tour-bar").classList.add("open");
}
function endTour(){tourStep=-1;el("tour-bar").classList.remove("open");el("f-search").value="";setView("all");}
el("start-tour").addEventListener("click",function(){showTour(0);});
el("tour-next").addEventListener("click",function(){tourStep>=TOUR.length-1?endTour():showTour(tourStep+1);});
el("tour-back").addEventListener("click",function(){if(tourStep>0)showTour(tourStep-1);});
el("tour-exit").addEventListener("click",endTour);

/* ---------- Management report ---------- */
function kabanaReportLines(){
  var kab=kabanaRecords(),prof=profitStats();
  var totalQty=records.reduce(function(t,r){return t+r.quantity;},0);
  var kabQty=kab.reduce(function(t,r){return t+r.quantity;},0);
  var totalProfit=prof.reduce(function(t,x){return t+x.profit;},0);
  var totalSales=prof.reduce(function(t,x){return t+x.sales;},0);
  var reorder=prof.filter(function(x){return x.monthsCover<2.5;}).sort(function(a,b){return a.monthsCover-b.monthsCover;});
  var expiry=prof.filter(function(x){return x.expiryMonths<=6;});
  var lines=[
    '<li>Kabana imports: '+fmt(kab.length)+' records · '+fmt(kabQty)+' units · '+(totalQty?(kabQty/totalQty*100).toFixed(1):"0")+'% of all imports shown.</li>',
    '<li>Kabana '+(profitIsSample?"sample":"uploaded")+' profit: '+birr(totalProfit)+' · overall margin '+(totalSales?(totalProfit/totalSales*100).toFixed(1):"0")+'%.</li>',
    '<li>Best: '+esc(prof[0].name)+' ('+birr(prof[0].profit)+'). Weakest: '+esc(prof[prof.length-1].name)+' ('+birr(prof[prof.length-1].profit)+').</li>',
    '<li>Reorder soon: '+(reorder.length?reorder.map(function(x){return esc(x.name)+" (~"+x.monthsCover.toFixed(1)+" months stock)";}).join(", "):"none in current data")+'.</li>',
    '<li>Expiry watch: '+(expiry.length?expiry.map(function(x){return esc(x.name)+" (~"+x.expiryMonths+" months, "+fmt(x.stock)+" units)";}).join(", "):"none within 6 months")+'.</li>'
  ];
  return lines.join("");
}
function buildReport(){
  var imp=importStats(),prof=profitStats(),sc=scores();
  var totalProfit=prof.reduce(function(s,p){return s+p.profit;},0);
  el("report-body").innerHTML='<span class="sample-tag">'+(dataState==="sample"&&profitIsSample?"Demo — sample data only":dataState==="mixed"?"Demo — sample + uploaded records":profitIsSample?"Demo — uploaded records, sample profit":"Demo — uploaded data")+'</span>'+
   '<h2>Kabana Pharmaceuticals — Management Summary</h2><p style="color:var(--muted)">Import intelligence summary generated from the '+(dataState==="sample"?"sample":dataState==="mixed"?"sample + uploaded":"uploaded")+' records in this demo ('+imp.years[0]+'–'+imp.years[imp.years.length-1]+'). '+(dataState==="sample"?"Not real Kabana or EFDA records.":dataState==="mixed"?"Sample records are still included alongside the uploaded ones.":profitIsSample?"Profit figures are still sample data.":"Profit figures come from the uploaded file.")+'</p>'+
   '<div class="report-actions"><span style="align-self:center;color:var(--muted);font-size:.92rem">To print: download the report, open it, then print from your browser.</span><button class="btn secondary" id="report-download" type="button">Download report</button></div>'+
   '<h3>What management should notice first</h3><ul>'+
   '<li><strong>Suggested next import:</strong> '+esc(sc[0].name)+' — '+Math.round(sc[0].total)+'/100 (demand '+pct(sc[0].growth)+', margin '+sc[0].margin.toFixed(1)+'%). Suggestion only; management decides.</li>'+
   '<li><strong>Most profitable:</strong> '+esc(prof[0].name)+' — '+birr(prof[0].profit)+' at '+prof[0].margin.toFixed(1)+'% margin ('+(profitIsSample?"sample":"uploaded")+').</li>'+
   '<li><strong>Most imported:</strong> '+esc(imp.list[0].name)+' — '+fmt(imp.list[0].total)+' units across all importers.</li></ul>'+
   '<h3>Key numbers</h3><ul><li>Import records: '+fmt(records.length)+'</li><li>Medicines tracked: '+imp.list.length+'</li><li>Importers tracked: '+imp.importerCount+'</li><li>Kabana '+(profitIsSample?"sample":"uploaded")+' profit: '+birr(totalProfit)+'</li></ul>'+
   '<h3>Next-import ranking (top 3)</h3><ol>'+sc.slice(0,3).map(function(x){return '<li>'+esc(x.name)+' — '+Math.round(x.total)+'/100 · demand '+pct(x.growth)+' · margin '+x.margin.toFixed(1)+'% · stock ~'+x.monthsCover.toFixed(1)+' months</li>';}).join("")+'</ol>'+
   '<h3>For Kabana summary</h3><ul>'+kabanaReportLines()+'</ul>'+
   '<p>Quantity unit: sample quantities are in units (one unit = one pack/item as recorded). The real EFDA/Kabana unit must be confirmed from their export — packs, boxes and tablets must not be mixed.</p>'+
   '<h3>How the workload decreases</h3><p>Records organised once replace repeated EFDA searching and manual Excel totals: filtering instead of page-by-page searching, automatic rankings and margins, alerts for low stock and expiry, and a ranked next-import suggestion with reasons.</p>'+
   '<p style="color:var(--muted)">Data route: the company exports EFDA records itself and uploads them as CSV or JSON; profit comes from Kabana records. No EFDA password is shared. No savings or profit is guaranteed.</p>';
  el("report-download").addEventListener("click",function(){
    var doc='<!doctype html><html><head><meta charset="utf-8"><title>Kabana Management Summary (sample data)</title><style>body{font-family:Georgia,serif;max-width:760px;margin:40px auto;padding:0 20px;color:#2b141b;line-height:1.65}h2,h3{color:#5C0120}.report-actions{display:none}</style></head><body>'+el("report-body").innerHTML+'</body></html>';
    var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([doc],{type:"text/html"}));
    a.download="kabana-management-summary.html";document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href);},2000);
  });
}
el("open-report").addEventListener("click",function(){buildReport();el("report-overlay").classList.add("open");el("report-overlay").scrollTop=0;});
el("report-close").addEventListener("click",function(){el("report-overlay").classList.remove("open");});
el("report-overlay").addEventListener("click",function(e){if(e.target===this)this.classList.remove("open");});


renderAll();
