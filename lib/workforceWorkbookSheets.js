import { buildSourceColumns, proposeWorkforceMappings, WORKFORCE_FIELDS } from "./workforceImportPreview.js";

const FIELD_LABELS = Object.fromEntries(WORKFORCE_FIELDS.map((field) => [field.value, field.label]));
const canonicalFields = new Set(WORKFORCE_FIELDS.map((field) => field.value).filter((field) => field !== "ignore"));

export function mergeWorkforceSheets(sheets, selectedNames) {
  const selected = sheets.filter((sheet) => selectedNames.includes(sheet.name));
  if (!selected.length) throw new Error("Choose at least one worksheet containing workforce records.");
  const outputHeaders = [];
  const outputRows = [];
  const sourceHeaders = [];
  let totalRows = 0;
  for (const sheet of selected) {
    if (!Array.isArray(sheet.headers) || !Array.isArray(sheet.rows) || !sheet.rows.length) continue;
    const columns = buildSourceColumns(sheet.headers, sheet.rows.slice(0, 25));
    const suggested = proposeWorkforceMappings(columns);
    const matches = columns.map((col) => suggested[col.key]);
    const counts = {};
    for (const match of matches) {
      if (canonicalFields.has(match.field) && match.score >= 0.65) counts[match.field] = (counts[match.field] || 0) + 1;
    }
    const keys = columns.map((col, i) => {
      const match = matches[i];
      // Only unify columns that match the same known field unambiguously.
      if (canonicalFields.has(match.field) && match.score >= 0.65 && counts[match.field] === 1 && match.confidence !== "review") {
        return FIELD_LABELS[match.field];
      }
      return `${sheet.name}: ${col.heading}`;
    });
    for (let i = 0; i < keys.length; i++) {
      if (!outputHeaders.includes(keys[i])) outputHeaders.push(keys[i]);
      sourceHeaders.push({ sheet: sheet.name, heading: columns[i].heading, proposed: keys[i] });
    }
    const records = sheet.rows.map((row) => Object.fromEntries(keys.map((key, index) => [key, row[index] ?? ""])));
    outputRows.push(...records);
    totalRows += records.length;
  }
  if (!outputRows.length) throw new Error("The selected worksheets contain no staff records.");
  if (totalRows > 5000) throw new Error("Select at most 5,000 workforce records per reviewed import.");
  const rows = outputRows.map((row) => outputHeaders.map((header) => row[header] ?? ""));
  return { headings: outputHeaders, rows, sourceHeaders, selectedNames: selected.map((sheet) => sheet.name) };
}
