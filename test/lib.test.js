import test from "node:test";
import assert from "node:assert/strict";
import {
  categorize, parseCSV, normalizeDate, parseAmount, mergeTx, summarize,
  shiftMonth, fmtLKR, trend, toCSV,
} from "../src/lib.js";

test("categorize matches Sri Lankan merchants and whole words only", () => {
  assert.equal(categorize("KEELLS SUPER COLOMBO 07", -4500), "Groceries");
  assert.equal(categorize("PickMe ride", -800), "Transport");
  assert.equal(categorize("Business lunch", -1200), "Other"); // 'bus' must not match 'business'
  assert.equal(categorize("Salary Nov", 180000), "Income");
});

test("normalizeDate handles ISO and DD/MM/YYYY, rejects nonsense", () => {
  assert.equal(normalizeDate("2026-11-05"), "2026-11-05");
  assert.equal(normalizeDate("05/11/2026"), "2026-11-05");
  assert.equal(normalizeDate("31/13/2026"), null);
  assert.equal(normalizeDate("hello"), null);
});

test("parseAmount copes with commas, currency labels and negatives", () => {
  assert.equal(parseAmount("Rs. 1,250.50"), 1250.5);
  assert.equal(parseAmount("-1,000"), -1000);
  assert.equal(parseAmount("(500.00)"), -500);
  assert.ok(isNaN(parseAmount("")));
});

test("parseCSV reads quoted commas and a single amount column", () => {
  const { rows, errors } = parseCSV('date,description,amount\n05/11/2026,"Cargills, Kollupitiya",-3200\n');
  assert.equal(errors.length, 0);
  assert.equal(rows[0].description, "Cargills, Kollupitiya");
  assert.equal(rows[0].category, "Groceries");
});

test("parseCSV reads debit/credit layouts and reports bad rows", () => {
  const csv = "Date,Narration,Debit,Credit\n01/12/2026,Salary,,150000\n02/12/2026,CEB bill,5400,\nnot-a-date,x,1,\n";
  const { rows, errors } = parseCSV(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].amount, 150000);
  assert.equal(rows[1].amount, -5400);
  assert.equal(errors.length, 1);
});

test("mergeTx skips existing rows but keeps genuine same-day repeats", () => {
  const a = parseCSV("date,description,amount\n2026-12-01,Cafe,-500\n").rows;
  const b = parseCSV("date,description,amount\n2026-12-01,Cafe,-500\n2026-12-01,Cafe,-500\n").rows;
  const r = mergeTx(a, b);
  assert.equal(r.duplicates, 1);
  assert.equal(r.added, 1);
});

test("summarize totals the month and flags over-budget categories", () => {
  const txs = parseCSV("date,description,amount\n2026-12-01,Salary,100000\n2026-12-02,Keells,-6000\n2026-11-02,Keells,-9999\n").rows;
  const s = summarize(txs, "2026-12", { Groceries: 5000 });
  assert.equal(s.income, 100000);
  assert.equal(s.spent, 6000);
  assert.equal(s.saved, 94000);
  assert.equal(s.budgetRows.find((r) => r.cat === "Groceries").over, true);
});

test("shiftMonth crosses year boundaries; trend returns six months", () => {
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(trend([], "2026-12").length, 6);
});

test("fmtLKR and toCSV format output", () => {
  assert.equal(fmtLKR(1234567), "Rs 1,234,567");
  assert.equal(fmtLKR(-50), "-Rs 50");
  assert.match(toCSV([{ date: "2026-12-01", description: 'A "b"', amount: -5, category: "Other" }]), /"A ""b"""/);
});
