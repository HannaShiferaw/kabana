const $ = (id) => document.getElementById(id);
let scope = "all", role = "", editingId = null, lastRecords = [];
const fmt = (n) => Number(n || 0).toLocaleString("en-US", {maximumFractionDigits: 0});
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

async function api(path, options = {}) {
  const res = await fetch(path, {headers: {"Content-Type": "application/json"}, ...options});
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

async function boot() {
  try {
    const me = await api("/api/me");
    showApp(me);
  } catch { $("login-screen").hidden = false; $("app").hidden = true; }
}

function showApp(me) {
  role = me.role;
  $("login-screen").hidden = true;
  $("app").hidden = false;
  $("sample-banner").hidden = !me.seeded_sample_data;
  $("who").textContent = me.username + " (" + me.role + ")";
  document.querySelectorAll(".admin-only").forEach(el => el.style.display = role === "admin" ? "" : "none");
  loadDashboard(); loadRecords();
}

$("login-btn").onclick = async () => {
  $("login-error").textContent = "";
  try {
    const me = await api("/api/login", {method: "POST", body: JSON.stringify({
      username: $("login-user").value, password: $("login-pass").value})});
    const full = await api("/api/me");
    showApp(full || me);
  } catch (e) { $("login-error").textContent = e.message; }
};
$("login-pass").addEventListener("keydown", e => { if (e.key === "Enter") $("login-btn").click(); });
$("logout-btn").onclick = async () => { await api("/api/logout", {method: "POST"}); location.reload(); };

document.querySelectorAll(".tab").forEach(tab => tab.onclick = () => {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t === tab));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === "tab-" + tab.dataset.tab));
});

$("scope-all").onclick = () => setScope("all");
$("scope-kabana").onclick = () => setScope("kabana");
function setScope(s) {
  scope = s;
  $("scope-all").classList.toggle("active", s === "all");
  $("scope-kabana").classList.toggle("active", s === "kabana");
  loadDashboard(); loadRecords();
}

async function loadDashboard() {
  const d = await api("/api/dashboard?scope=" + scope);
  $("sample-banner").hidden = !d.seeded_sample_data;
  $("kpis").innerHTML = [
    ["Records", fmt(d.records)], ["Medicines", fmt(d.medicines)],
    ["Importers", fmt(d.importers)], ["Total quantity", fmt(d.total_quantity) + " units"],
    ["Total profit", fmt(d.total_profit) + " birr"],
  ].map(([k, v]) => `<div class="kpi"><span>${k}</span><b>${v}</b></div>`).join("");
  const mi = d.most_imported, mp = d.most_profitable, sg = d.suggestion;
  $("notice").innerHTML =
    (mi ? `<p><strong>Most imported:</strong> ${esc(mi.medicine)} — ${fmt(mi.quantity)} units.</p>` : "") +
    (mp ? `<p><strong>Most profitable:</strong> ${esc(mp.medicine)} — ${fmt(mp.profit)} birr profit, ${mp.margin_pct.toFixed(1)}% margin.</p>` : "") +
    (sg ? `<p><strong>Suggested next import:</strong> ${esc(sg.medicine)}, score ${sg.score}/100.</p>` : "");
  const max = Math.max(1, ...d.by_medicine.map(m => m.quantity));
  $("analysis").innerHTML = d.by_medicine.map(m => `
    <div class="bar-row"><strong>${esc(m.medicine)}</strong> — ${fmt(m.quantity)} units,
    profit ${fmt(m.profit)} birr, margin ${m.margin_pct.toFixed(1)}%, growth ${m.growth_pct.toFixed(1)}%
    <div class="bar"><i style="width:${m.quantity / max * 100}%"></i></div></div>`).join("");
  $("suggestion").innerHTML = sg ? `<div class="score">${sg.score}/100</div>
    <h4>${esc(sg.medicine)}</h4><ul>${sg.reasons.map(r => `<li>${esc(r)}</li>`).join("")}</ul>
    <p class="hint">Score means: demand growth, margin, and market size together. It is a guide, not a promise.</p>` : "<p>No records yet.</p>";
}

async function loadRecords() {
  const params = new URLSearchParams({scope, q: $("f-q").value, year: $("f-year").value});
  lastRecords = await api("/api/records?" + params);
  $("records-body").innerHTML = lastRecords.map(r => `<tr>
    <td>${esc(r.date)}</td><td>${esc(r.medicine)}</td><td>${esc(r.importer)}</td>
    <td>${fmt(r.quantity)} ${esc(r.unit)}</td><td>${esc(r.country)}</td><td>${fmt(r.profit)} birr</td>
    <td class="admin-only" style="display:${role === "admin" ? "" : "none"}">
      <button class="small-btn" onclick="editRecord(${r.id})">Edit</button>
      <button class="small-btn" onclick="deleteRecord(${r.id})">Delete</button></td></tr>`).join("")
    || `<tr><td colspan="7">No records found.</td></tr>`;
}
$("search-btn").onclick = loadRecords;

window.editRecord = (id) => {
  const r = lastRecords.find(x => x.id === id);
  if (!r) return;
  editingId = id;
  const f = $("record-form");
  for (const k of ["medicine","importer","quantity","unit","date","country","cost","sales"]) f.elements[k].value = r[k] ?? "";
  $("form-title").textContent = "Edit record";
  $("form-cancel").hidden = false;
  f.scrollIntoView({behavior: "smooth"});
};
window.deleteRecord = async (id) => {
  if (!confirm("Delete this record?")) return;
  await api("/api/records/" + id, {method: "DELETE"});
  loadDashboard(); loadRecords();
};
$("form-cancel").onclick = () => { editingId = null; $("record-form").reset(); $("form-title").textContent = "Add a record"; $("form-cancel").hidden = true; };
$("record-form").onsubmit = async (e) => {
  e.preventDefault();
  $("form-error").textContent = "";
  const f = new FormData(e.target);
  const body = {medicine: f.get("medicine"), importer: f.get("importer"),
    quantity: Number(f.get("quantity")), unit: f.get("unit"), date: f.get("date"),
    country: f.get("country"), cost: Number(f.get("cost") || 0), sales: Number(f.get("sales") || 0)};
  try {
    if (editingId) await api("/api/records/" + editingId, {method: "PUT", body: JSON.stringify(body)});
    else await api("/api/records", {method: "POST", body: JSON.stringify(body)});
    $("form-cancel").click();
    loadDashboard(); loadRecords();
  } catch (err) { $("form-error").textContent = err.message; }
};

$("upload-btn").onclick = async () => {
  const file = $("upload-file").files[0];
  if (!file) { $("upload-msg").textContent = "Choose a CSV or JSON file first."; return; }
  const format = file.name.toLowerCase().endsWith(".json") ? "json" : "csv";
  const text = await file.text();
  try {
    const res = await fetch(`/api/upload?format=${format}&mode=${$("upload-mode").value}`,
      {method: "POST", body: text});
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Upload failed");
    $("upload-msg").textContent = `Done. Added ${data.added} records, skipped ${data.skipped_duplicates} exact duplicates.`;
    loadDashboard(); loadRecords();
  } catch (err) { $("upload-msg").textContent = err.message; }
};

boot();
