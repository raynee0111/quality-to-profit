// Writes the synthetic dataset to data/*.csv so it can be inspected in Excel, SQL or pandas.
import { writeFileSync, mkdirSync } from "node:fs";
import { generateDataset } from "../js/data.js";

const d = generateDataset();
mkdirSync("data", { recursive: true });
const toCsv = (rows) => {
  const cols = Object.keys(rows[0]);
  const cell = (v) => (v === null || v === undefined ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(typeof r[c] === "number" ? Math.round(r[c] * 10000) / 10000 : r[c])).join(","))].join("\n") + "\n";
};
for (const [name, rows] of Object.entries({ customers: d.customers, products: d.products, lines: d.lines, batches: d.batches, inspections: d.inspections })) {
  writeFileSync(`data/${name}.csv`, toCsv(rows));
  console.log(`data/${name}.csv  ${rows.length} rows`);
}
