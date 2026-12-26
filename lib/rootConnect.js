// Catalogue and quotes only. Neither implies a grant or authorises a sync.
export const providers = Object.freeze([
  { id: "google-sheets", name: "Google Sheets", category: "spreadsheet" },
  { id: "excel-cloud", name: "Microsoft Excel (cloud)", category: "spreadsheet" },
  { id: "breathe", name: "Breathe HR", category: "standard" },
  { id: "peoplehr", name: "PeopleHR", category: "standard" },
].map(provider => Object.freeze({ ...provider, status: "dormant" })));

// Integer pence. Only the employer's previous standard API activations count.
export function activationQuote(category, previousStandard) {
  const fixed = pence => ({ currency: "GBP", basis: "fixed", pence });
  switch (category) {
    case "manual":
    case "upload":
    case "standard-sync":
      return fixed(0);
    case "spreadsheet":
      return fixed(49500);
    case "standard":
      if (!Number.isSafeInteger(previousStandard) || previousStandard < 0)
        throw new Error("Check previous standard API activations.");
      return fixed(previousStandard === 0 ? 155000 : 75000);
    case "bespoke":
      return { currency: "GBP", basis: "from", pence: 400000 };
    case "enterprise":
      return { currency: "GBP", basis: "quote", pence: null };
    default:
      throw new Error("Unknown connection category.");
  }
}
