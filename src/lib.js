// Pure logic: no DOM access, fully unit-tested.

export const CATEGORIES = [
  "Groceries", "Transport", "Bills & Utilities", "Dining", "Health",
  "Shopping", "Education", "Entertainment", "Other", "Income",
];

// Keyword rules tuned for common Sri Lankan merchants.
export const RULES = {
  Groceries: ["keells", "cargills", "arpico", "food city", "glomark", "laugfs", "supermarket"],
  Transport: ["uber", "pickme", "ceypetco", "ioc", "fuel", "bus", "train", "parking", "highway"],
  "Bills & Utilities": ["ceb", "leco", "water board", "nwsdb", "dialog", "mobitel", "slt", "airtel", "hutch", "rent", "insurance"],
  Dining: ["kfc", "mcdonalds", "pizza hut", "dominos", "cafe", "restaurant", "uber eats", "bakery"],
  Health: ["pharmacy", "osu sala", "hospital", "clinic", "asiri", "nawaloka"],
  Shopping: ["odel", "fashion bug", "daraz", "cool planet", "softlogic"],
  Education: ["iit", "tuition", "course", "udemy", "bookshop"],
  Entertainment: ["netflix", "spotify", "cinema", "steam", "youtube"],
};

const COMPILED = Object.entries(RULES).map(([cat, words]) => [
  cat,
  words.map((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i")),
]);

export function categorize(description, amount) {
  if (amount > 0) return "Income";
  for (const [cat, patterns] of COMPILED) {
    if (patterns.some((p) => p.test(description))) return cat;
  }
  return "Other";
}

export function monthKey(date) { return date.slice(0, 7); }

export function shiftMonth(month, delta) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

export function fmtLKR(n) {
  const v = Math.round(Math.abs(n)).toLocaleString("en-US");
  return `${n < 0 ? "-" : ""}Rs ${v}`;
}

function iso(y, m, d) {
  const mm = +m, dd = +d;
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  return `${y}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

// Accepts YYYY-MM-DD and DD/MM/YYYY (the usual Sri Lankan bank format).
export function normalizeDate(s) {
  const t = String(s).trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(m[1], m[2], m[3]);
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return iso(m[3], m[2], m[1]);
  return null;
}

export function parseAmount(s) {
  if (s == null) return NaN;
  const t = String(s).trim();
  if (t === "") return NaN;
  const neg = /^\(.*\)$/.test(t) || t.includes("-") || /\bDR\b/i.test(t);
  const m = t.replace(/,/g, "").match(/\d+(\.\d+)?|\.\d+/);
  const n = m ? parseFloat(m[0]) : NaN;
  if (isNaN(n)) return NaN;
  return neg ? -n : n;
}

function splitLine(line) {
  const out = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else quoted = false; }
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

export function makeTx(date, description, amount, category) {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    date, description, amount,
    category: category || categorize(description, amount),
  };
}

// Negative amounts are expenses, positive are income.
export function parseCSV(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const rows = [], errors = [];
  if (lines.length < 2) return { rows, errors: ["The file has no data rows."] };
  const head = splitLine(lines[0]).map((h) => h.toLowerCase());
  const find = (...names) => head.findIndex((h) => names.some((n) => h.includes(n)));
  const iDate = find("date");
  const iDesc = find("description", "narration", "details", "particulars");
  const iAmt = find("amount");
  const iDeb = find("debit", "withdrawal");
  const iCre = find("credit", "deposit");
  if (iDate < 0 || iDesc < 0 || (iAmt < 0 && iDeb < 0 && iCre < 0)) {
    return { rows, errors: ["Header needs date, description and amount (or debit/credit) columns."] };
  }
  lines.slice(1).forEach((line, k) => {
    const c = splitLine(line);
    const date = normalizeDate(c[iDate] || "");
    const description = (c[iDesc] || "").trim();
    let amount;
    if (iAmt >= 0) amount = parseAmount(c[iAmt]);
    else {
      const d = parseAmount(c[iDeb]), cr = parseAmount(c[iCre]);
      amount = isNaN(d) && isNaN(cr) ? NaN : (isNaN(cr) ? 0 : Math.abs(cr)) - (isNaN(d) ? 0 : Math.abs(d));
    }
    if (!date || isNaN(amount) || !description) {
      const why = !date ? "unreadable date" : isNaN(amount) ? "unreadable amount" : "missing description";
      errors.push(`Row ${k + 2} skipped: ${why}.`);
      return;
    }
    rows.push(makeTx(date, description, amount));
  });
  return { rows, errors };
}

const keyOf = (t) => `${t.date}|${t.description.toLowerCase()}|${t.amount}`;

// Skips rows already present, so re-importing a statement is safe.
// Identical rows inside one file are kept (two same-day coffees are real).
export function mergeTx(existing, incoming) {
  const seen = new Map();
  for (const t of existing) seen.set(keyOf(t), (seen.get(keyOf(t)) || 0) + 1);
  const fresh = [];
  let duplicates = 0;
  for (const t of incoming) {
    const n = seen.get(keyOf(t)) || 0;
    if (n > 0) { seen.set(keyOf(t), n - 1); duplicates++; } else fresh.push(t);
  }
  return { merged: [...existing, ...fresh], added: fresh.length, duplicates };
}

export function summarize(txs, month, budgets = {}) {
  let income = 0, spent = 0;
  const byCat = {};
  for (const t of txs) {
    if (monthKey(t.date) !== month) continue;
    if (t.amount > 0) income += t.amount;
    else { spent -= t.amount; byCat[t.category] = (byCat[t.category] || 0) - t.amount; }
  }
  const budgetRows = CATEGORIES.filter((c) => c !== "Income").map((cat) => {
    const s = byCat[cat] || 0, limit = budgets[cat] || 0;
    return { cat, spent: s, limit, remaining: limit ? limit - s : null, over: limit > 0 && s > limit };
  });
  return { income, spent, saved: income - spent, rate: income > 0 ? (income - spent) / income : null, budgetRows };
}

export function trend(txs, month, n = 6) {
  return Array.from({ length: n }, (_, i) => {
    const m = shiftMonth(month, i - (n - 1));
    return { month: m, spent: summarize(txs, m).spent };
  });
}

export function toCSV(txs) {
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const lines = txs.map((t) => [t.date, q(t.description), t.amount, q(t.category)].join(","));
  return ["date,description,amount,category", ...lines].join("\n");
}
