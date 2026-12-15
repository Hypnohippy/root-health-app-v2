import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { readSpreadsheet } from "../lib/readSpreadsheet.js";
import { buildOrganisationIntelligence } from "../lib/rootOrganisationIntelligenceEngine.js";
import { mergeWorkforceSheets } from "../lib/workforceWorkbookSheets.js";
import { buildSourceColumns, createCanonicalWorkforceRows, proposeWorkforceMappings } from "../lib/workforceImportPreview.js";

function workbookBytes(bookType, sheets) {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
  }
  return XLSX.write(book, { type: "array", bookType });
}

test("damaged, empty and mislabelled inputs do not produce a workbook preview", () => {
  for (const [name, content] of [
    ["bad.xlsx", "Name,Department\nExample,Finance"],
    ["bad.xlsx", "PK\x03\x04broken"],
    ["bad.xls", "not an Excel workbook"],
    ["bad.csv", 'Name,Department\n"unclosed,Finance'],
    ["bad.csv", "a,b\n\0binary"],
    ["empty.csv", "   "],
  ]) {
    assert.throws(() => readSpreadsheet(XLSX, name, new TextEncoder().encode(content).buffer), /spreadsheet/);
  }
});

test("XLSX and CSV retain reviewed names and departments without importing access roles", () => {
  const staff = [["Name", "Business Email", "Department", "Role", "Organisation ID"],
    ["Lee, Alex", "alex@example.test", "Operations", "organisation_admin", "untrusted"]];
  for (const type of ["xlsx", "csv"]) {
    const book = readSpreadsheet(XLSX, "staff." + type, workbookBytes(type, { Staff: staff }));
    const [headers, ...rows] = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, raw: false });
    const merged = mergeWorkforceSheets([{ name: "Staff", headers, rows }], ["Staff"]);
    const columns = buildSourceColumns(merged.headings, merged.rows);
    const [person] = createCanonicalWorkforceRows(merged.rows, columns, proposeWorkforceMappings(columns));
    assert.equal(person.name, "Lee, Alex");
    assert.equal(person.email, "alex@example.test");
    assert.equal(person.department, "Operations");
    assert.equal(Object.hasOwn(person, "role"), false);
    assert.equal(Object.hasOwn(person, "organisation_id"), false);
  }
});

test("organisation learning reads measures from a second worksheet in both Excel formats", () => {
  for (const type of ["xlsx", "xls"]) {
    const bytes = workbookBytes(type, {
      Cover: [["Organisation"], ["Example"]],
      Measures: [["Period", "Sickness days", "Vacancies"], ["January", 12, 3], ["February", 18, 4]],
    });
    const workbook = readSpreadsheet(XLSX, "measures." + type, bytes, { cellDates: true });
    const result = buildOrganisationIntelligence({ workbook, XLSX });
    assert.equal(result.workbookSummary.worksheetCount, 2);
    assert.equal(result.mappings.sickness_days.sheetName, "Measures");
    assert.equal(result.mappings.vacancies.sheetName, "Measures");
  }
});
