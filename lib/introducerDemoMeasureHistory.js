// Only used for a verified introducer's fictional employer form.
// The source is saved organisation review history, never real employer data.
// A watch-only review must not make previously recorded figures disappear.
export const DEMO_MEASURE_KEYS = Object.freeze([
  "sickness_days", "turnover", "agency_spend", "overtime_hours", "vacancies",
]);
export function latestRecordedFictionalMeasures(reviews = []) {
  const values = Object.fromEntries(DEMO_MEASURE_KEYS.map(key => [key, ""]));
  if (!Array.isArray(reviews)) return values;
  // The protected GET returns newest reviews first. Preserve the most recent
  // non-null value for each field; do not treat zero as an empty value.
  for (const review of reviews) {
    for (const key of DEMO_MEASURE_KEYS) {
      if (values[key] !== "") continue;
      const candidate = review?.[key];
      if (candidate === null || candidate === undefined || candidate === "") continue;
      const number = Number(candidate);
      if (Number.isFinite(number) && number >= 0) values[key] = String(number);
    }
  }
  return values;
}
