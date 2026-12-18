export function invoiceSubscriptionId(invoice) {
  const value = invoice?.parent?.subscription_details?.subscription ?? invoice?.subscription;
  return typeof value === "string" ? value : value?.id || null;
}

// These products sell a single recurring period. Never extend coverage from
// an unpaid renewal or confuse a cancellation timestamp with a paid end.
export function verifiedPeriodEnd(subscription) {
  if (subscription?.status === "trialing") {
    return timestamp(subscription.trial_end);
  }
  if (subscription?.status !== "active" || subscription.latest_invoice?.status !== "paid") return null;
  const ends = new Set((subscription.items?.data || []).map(item => item.current_period_end));
  const end = subscription.current_period_end ?? (ends.size === 1 ? [...ends][0] : null);
  return timestamp(end);
}

function timestamp(seconds) {
  return Number.isSafeInteger(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : null;
}
