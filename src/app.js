import {
  CATEGORIES, parseCSV, categorize, summarize, shiftMonth, fmtLKR,
  toCSV, mergeTx, trend, makeTx,
} from "./lib.js";

const KEY = "lkr-budget:v1";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = new Date().toISOString().slice(0, 10);

const state = load();

function load() {
  const base = { txs: [], budgets: {}, month: today.slice(0, 7) };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Array.isArray(saved.txs)) return { ...base, txs: saved.txs, budgets: saved.budgets || {} };
  } catch { /* storage unavailable or corrupt: start fresh */ }
  return base;
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ txs: state.txs, budgets: state.budgets })); }
  catch { setStatus("Could not save to this browser. Export a CSV to keep your data."); }
}

function setStatus(msg) { $("#status").textContent = msg; }

function render() {
  $("#monthLabel").textContent = new Date(`${state.month}-01T00:00:00`)
    .toLocaleString("en-GB", { month: "long", year: "numeric" });

  const s = summarize(state.txs, state.month, state.budgets);
  $("#summary").innerHTML = `
    <div><span>Income</span><strong>${fmtLKR(s.income)}</strong></div>
    <div><span>Spent</span><strong>${fmtLKR(s.spent)}</strong></div>
    <div><span>${s.saved < 0 ? "Overspent" : "Saved"}</span><strong class="${s.saved < 0 ? "neg" : ""}">${fmtLKR(Math.abs(s.saved))}</strong></div>
    <div><span>Savings rate</span><strong>${s.rate == null ? "n/a" : Math.round(s.rate * 100) + "%"}</strong></div>`;

  $("#budgets").innerHTML = s.budgetRows.map((r) => {
    const pct = r.limit ? Math.min(100, (r.spent / r.limit) * 100) : 0;
    const note = !r.limit ? "No limit set"
      : r.over ? `${fmtLKR(r.spent - r.limit)} over` : `${fmtLKR(r.remaining)} left`;
    return `<div class="brow">
      <div>${esc(r.cat)}<div class="note" style="text-align:left">${fmtLKR(r.spent)} spent</div></div>
      <input type="number" min="0" step="500" value="${r.limit || ""}" placeholder="Limit" data-cat="${esc(r.cat)}" aria-label="${esc(r.cat)} monthly limit">
      <div class="bar ${r.over ? "over" : ""}"><i style="width:${pct}%"></i></div>
      <div class="note ${r.over ? "over" : ""}">${note}</div></div>`;
  }).join("");

  renderTrend();
  renderTxs();
}

function renderTrend() {
  const t = trend(state.txs, state.month);
  const max = Math.max(...t.map((x) => x.spent), 1);
  const bars = t.map((x, i) => {
    const h = Math.round((x.spent / max) * 80);
    const label = new Date(`${x.month}-01T00:00:00`).toLocaleString("en-GB", { month: "short" });
    const cx = 50 + i * 100;
    return `<rect class="${i === t.length - 1 ? "now" : "past"}" x="${cx - 24}" y="${100 - h}" width="48" height="${h}" rx="3"></rect>
      <text x="${cx}" y="116" text-anchor="middle">${label}</text>
      <text x="${cx}" y="${Math.max(94 - h, 10)}" text-anchor="middle">${x.spent ? fmtLKR(x.spent) : ""}</text>`;
  }).join("");
  $("#trend").innerHTML = `<svg viewBox="0 0 600 122" role="img" aria-label="Monthly spending, last six months">${bars}</svg>`;
}

function renderTxs() {
  const list = state.txs.filter((t) => t.date.startsWith(state.month))
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) {
    $("#txs").innerHTML = `<p class="empty">No transactions this month. Import a bank statement CSV or add one above.
      <button type="button" id="sample">Load sample data</button></p>`;
    return;
  }
  $("#txs").innerHTML = `<div class="tx-wrap"><table>
    <thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="amt">Amount</th><th></th></tr></thead>
    <tbody>${list.map((t) => `<tr>
      <td>${esc(t.date)}</td><td>${esc(t.description)}</td>
      <td><select data-id="${esc(t.id)}" aria-label="Category for ${esc(t.description)}">${
        CATEGORIES.map((c) => `<option${c === t.category ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></td>
      <td class="amt ${t.amount < 0 ? "" : "pos"}">${fmtLKR(t.amount)}</td>
      <td><button class="del" data-del="${esc(t.id)}" aria-label="Delete ${esc(t.description)}">Delete</button></td>
    </tr>`).join("")}</tbody></table></div>`;
}

function importText(text) {
  const { rows, errors } = parseCSV(text);
  const { merged, added, duplicates } = mergeTx(state.txs, rows);
  state.txs = merged;
  if (rows.length) state.month = rows.map((r) => r.date).sort().pop().slice(0, 7);
  save(); render();
  const parts = [`${added} added`];
  if (duplicates) parts.push(`${duplicates} already present`);
  if (errors.length) parts.push(`${errors.length} skipped (${errors[0]})`);
  setStatus(rows.length || !errors.length ? parts.join(", ") + "." : errors[0]);
}

$("#prev").onclick = () => { state.month = shiftMonth(state.month, -1); render(); };
$("#next").onclick = () => { state.month = shiftMonth(state.month, 1); render(); };

$("#file").onchange = async (e) => {
  const f = e.target.files[0];
  if (f) importText(await f.text());
  e.target.value = "";
};

$("#export").onclick = () => {
  const url = URL.createObjectURL(new Blob([toCSV(state.txs)], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "lkr-budget-export.csv" });
  a.click(); URL.revokeObjectURL(url);
};

$("#budgets").onchange = (e) => {
  const cat = e.target.dataset.cat;
  if (!cat) return;
  const v = Number(e.target.value);
  if (v > 0) state.budgets[cat] = v; else delete state.budgets[cat];
  save(); render();
};

$("#txs").onchange = (e) => {
  const t = state.txs.find((x) => x.id === e.target.dataset.id);
  if (t) { t.category = e.target.value; save(); render(); }
};

document.addEventListener("click", async (e) => {
  const id = e.target.dataset?.del;
  if (id) { state.txs = state.txs.filter((t) => t.id !== id); save(); render(); }
  if (e.target.id === "sample") {
    try { importText(await (await fetch("data/sample-statement.csv")).text()); }
    catch { setStatus("Sample data needs the app served over http (run npm start). Importing your own CSV works from anywhere."); }
  }
});

$("#fCat").innerHTML = `<option value="">Category: auto</option>` + CATEGORIES.map((c) => `<option>${esc(c)}</option>`).join("");
$("#fDate").value = today;
$("#addForm").onsubmit = (e) => {
  e.preventDefault();
  const date = $("#fDate").value, desc = $("#fDesc").value.trim();
  const amt = Math.abs(Number($("#fAmt").value)) * ($("#fType").value === "expense" ? -1 : 1);
  if (!date || !desc || !amt) return;
  state.txs.push(makeTx(date, desc, amt, $("#fCat").value || categorize(desc, amt)));
  state.month = date.slice(0, 7);
  $("#fDesc").value = ""; $("#fAmt").value = "";
  save(); render(); setStatus("Transaction added.");
};

render();
