import { personalSteps } from "./rootNavigator.js";

// Advance only the current owner's expected step. A stale tab cannot rewind progress.
export async function advancePersonalJourney(client, identity, step) {
  const { data: { user }, error } = await client.auth.getUser();
  const personal = identity?.personal;
  const index = personalSteps.indexOf(step);
  if (error || !user || user.id !== identity?.user?.id || !personal ||
      personal.orientationCompleted || index < 0 ||
      (personal.orientationStep ?? "orientation") !== step) return false;

  const next = personalSteps[index + 1] ?? null;
  const patch = next ? { orientation_step: next } :
    { orientation_completed: true, orientation_step: null };
  let query;
  if (!personal.hasProfile) {
    if (step !== "orientation" || personal.profileLookupFailed || !personal.subscription) return false;
    // Never create on an ambiguous lookup or derive a key from an employer.
    const check = await client.from("profiles").select("user_id").eq("user_id", user.id).maybeSingle();
    if (check.error || check.data) return false;
    query = client.from("profiles").insert({
      user_id: user.id, profile_key: crypto.randomUUID(), email: user.email || "",
      name: user.user_metadata?.name || user.user_metadata?.full_name || "",
      orientation_completed: false, ...patch,
    });
  } else {
    if (!personal.profileKey) return false;
    query = client.from("profiles").update(patch)
      .eq("user_id", user.id).eq("profile_key", personal.profileKey)
      .not("orientation_completed", "is", true);
    query = index === 0 ? query.is("orientation_step", null) : query.eq("orientation_step", step);
  }
  const result = await query.select("orientation_step, orientation_completed").single();
  return !result.error && result.data?.orientation_step === next &&
    Boolean(result.data.orientation_completed) === !next;
}
