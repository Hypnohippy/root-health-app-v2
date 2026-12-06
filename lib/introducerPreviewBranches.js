export const INTRODUCER_PREVIEW_BRANCH = "codex/professional-introducer-demo";
export const INTRODUCER_APPROVED_RELEASE_BRANCH = "codex/introducer-shared-ai-budget";
export const INTRODUCER_AI_BUDGET_ADMIN_BRANCH = "codex/introducer-ai-budget-admin";

const APPROVED_INTRODUCER_PREVIEW_BRANCHES = new Set([
  INTRODUCER_PREVIEW_BRANCH,
  INTRODUCER_APPROVED_RELEASE_BRANCH,
  INTRODUCER_AI_BUDGET_ADMIN_BRANCH,
]);

export function isApprovedIntroducerPreviewBranch(branch) {
  return APPROVED_INTRODUCER_PREVIEW_BRANCHES.has(String(branch || "").trim());
}

