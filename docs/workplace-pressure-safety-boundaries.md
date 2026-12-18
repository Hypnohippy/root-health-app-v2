# Workplace pressure support: safety and privacy boundaries

## Purpose

Root Coach and Root Voice offer non-clinical reflection and practical choices for workplace pressure. They do not diagnose, determine whether allegations are true, investigate, provide therapy, or replace a qualified human or emergency response.

## Typed conversations

The browser applies the shared safety decision helper before saving an investigation event or sending an ordinary coach request. The Root Coach API repeats that decision before checking the AI provider configuration or making a provider call. Identified risk cues receive a deterministic, non-AI response. Ordinary messages receive the shared supportive instructions as part of the coach prompt; typed workplace replies also pass through a narrow output check for common diagnosis, adjudication, forced-action, detail-seeking and multiple-question patterns. Provider failures return a generic message and leave the Safety & Boundaries page available. These checks are limited safeguards, not proof that every unsafe model response is detected.

## Spoken conversations

The Realtime session-start endpoint authenticates the existing Supabase bearer session, confirms that the requested profile belongs to that Auth user, and rejects malformed or oversized requests before contacting the provider. The endpoint's session-start check cannot inspect speech that occurs later.

Realtime is configured with automatic responses disabled. After the provider reports a completed input-audio transcription, the browser applies the same shared decision helper before requesting an ordinary spoken response or continuing playbook handling. When a risk cue is detected, the page displays the deterministic support text immediately. Root displays directory contacts locally. Direct contact requests and risk cues use fixed acknowledgements with a local UK English device voice if available, otherwise visual guidance. They never request a generated number. A disclosure does not close Voice. After disconnection the user can restart Voice or type. The remote audio stream is live, so a prompt cannot guarantee the provider will never speak an unsolicited contact number.

This spoken gate runs in the browser after transcription. It is not a server-side monitor of live audio, does not inspect the initial session for future disclosures, and can be unavailable if transcription or the browser fails. It is a bounded mitigation, not a reliable crisis detector or a guarantee that all risk language will be recognised. Do not describe it as deterministic safeguarding or use it to justify clinical or trauma-treatment claims.

## Escalation information

The UK directory in lib/supportDirectory.js holds regional eligibility, phone numbers, source links, normal hours and dates checked. Review contact details against the linked services before release and after announced changes. Journal links to support on request only. Mind checks the current thought when the user asks for a reframe.

## Privacy and release dependency

This change does not add employer notifications, employer reporting, partner activity, or Global Admin data flows. It does not establish technical confidentiality. Stage C remains enabled. Both coach routes require authenticated profile ownership and bounded requests. No directory selection is persisted.
