// SheetJS auto-detects plain text, even for a damaged file named .xlsx.
export function readSpreadsheet(XLSX, name, buffer, options = {}) {
  const bytes = new Uint8Array(buffer);
  const starts = (...prefix) => prefix.every((value, i) => bytes[i] === value);
  const extension = name.toLowerCase().split(".").pop();
  const invalid = () => { throw new Error("The spreadsheet is empty, damaged or does not match its file type."); };

  if (extension === "csv") {
    const encoding = starts(0xff, 0xfe) ? "utf-16le" : starts(0xfe, 0xff) ? "utf-16be" : "utf-8";
    const text = new TextDecoder(encoding).decode(bytes);
    if (!text.trim() || text.includes("\0")) invalid();
    // Allow embedded newlines and escaped quotes in quoted fields.
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      if (text[i] !== '"') continue;
      if (quoted && text[i + 1] === '"') i++;
      else if (quoted || i === 0 || ",;\t\r\n".includes(text[i - 1])) quoted = !quoted;
    }
    if (quoted) invalid();
  } else if (extension === "xlsx") {
    if (!starts(0x50, 0x4b, 0x03, 0x04)) invalid();
  } else if (extension === "xls") {
    // Compound Excel files and the older standalone BIFF formats.
    if (!starts(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1) &&
        !(bytes[0] === 0x09 && [0, 2, 4, 8].includes(bytes[1]))) invalid();
  } else invalid();

  let workbook;
  try {
    workbook = XLSX.read(buffer, { ...options, type: "array" });
  } catch {
    invalid();
  }
  if (!workbook.SheetNames.some(sheet => {
    const ref = workbook.Sheets[sheet]?.["!ref"];
    if (!ref) return false;
    const { s, e } = XLSX.utils.decode_range(ref);
    return e.r > s.r || e.c > s.c;
  })) invalid();
  return workbook;
}
