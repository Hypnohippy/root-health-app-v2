export function latestOrganisationReviews(supabase, organisationId) {
  return supabase.from("organisation_learning_reviews").select("*")
    .eq("organisation_id", organisationId)
    .order("review_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false }).limit(24);
}

export function chronologicalReviews(reviews = []) {
  const time = value => Number.isFinite(Date.parse(value)) ? Date.parse(value) : -Infinity;
  return [...reviews].sort((a, b) =>
    (time(a.review_date) - time(b.review_date)) ||
    (time(a.created_at) - time(b.created_at)) ||
    String(a.id || "").localeCompare(String(b.id || "")));
}

// Find the most recent prior numeric measurement of the same kind.
// Reviews that only record selected priorities or organisation events
// are not falsely treated as zero-valued business measurements.
export function previousRecordedBusinessValue(orderedReviews = [], key) {
  if (!Array.isArray(orderedReviews) || orderedReviews.length < 2) return null;
  for (let index = orderedReviews.length - 2; index >= 0; index -= 1) {
    const raw = orderedReviews[index]?.[key];
    if (raw === null || raw === undefined || raw === "") continue;
    const value = Number(raw);
    if (Number.isFinite(value)) return value;
  }
  return null;
}

// A context-only review does not replace the latest observation.
export function recordedPair(reviews,key){
  const valid=reviews.filter(r=>r?.[key]!=null && String(r[key]).trim()!=="" && Number.isFinite(Number(r[key])));
  const latest=valid.at(-1);
  return {current:latest?Number(latest[key]):null,date:latest?.review_date??null,
    previous:previousRecordedBusinessValue(valid,key)};
}
