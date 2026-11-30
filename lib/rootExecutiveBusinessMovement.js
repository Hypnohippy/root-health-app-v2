// Only employer-reported, organisation-level figures from the authorised
// Root aggregate snapshot. Never infer a causal link with employee outcomes.
export function buildExecutiveBusinessMovement(measures = []) {
  if (!Array.isArray(measures)) return [];
  return measures.filter((item) => item && typeof item.key === "string")
    .map((item) => {
      const current = item.current === null || item.current === undefined || item.current === "" ? null : Number(item.current);
      const previous = item.previous === null || item.previous === undefined || item.previous === "" ? null : Number(item.previous);
      const currentValid = Number.isFinite(current);
      const previousValid = Number.isFinite(previous);
      const delta = currentValid && previousValid ? current - previous : null;
      const isMoney = item.key === "agency_spend";
      const format = (number) => isMoney
        ? new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }).format(number)
        : new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(number);
      const status = !currentValid ? "Not recorded in latest review"
        : !previousValid ? "Current baseline — comparison pending"
        : delta === 0 ? "No recorded change"
        : delta < 0 ? "Decreased" : "Increased";
      return {
        key: item.key,
        label: item.label,
        current: currentValid ? format(current) : "—",
        previous: previousValid ? format(previous) : "—",
        movement: delta === null ? "—" : delta === 0 ? "0" : (delta > 0 ? "+" : "−") + format(Math.abs(delta)),
        status,
        direction: delta === null ? "unavailable" : delta === 0 ? "stable" : delta < 0 ? "down" : "up",
      };
    });
}
