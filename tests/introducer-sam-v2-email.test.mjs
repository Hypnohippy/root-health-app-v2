import test from "node:test";
import assert from "node:assert/strict";
import { agreementMail, agreementMailer } from "../lib/introducerAgreementEmail.js";

const recipient = "hello@samrehan.com";
const secureLink = "https://witkwlgldxjwwxmpcyva.supabase.co/auth/v1/verify?token=synthetic-no-send-token&type=invite&redirect_to=https%3A%2F%2Froothealth.app%2Fintroducer-agreement%2Faccept";
const samAgreement = (overrides = {}) => ({
  id: "5cb37845-32db-4b29-a956-a590090cf8a5",
  introducer_id: "0276ae16-5075-4fe3-b32d-4c2d5b9e94f2",
  version: 2,
  status: "draft",
  terms_snapshot: {
    contact_name: "Sam Rehan",
    contact_email: recipient,
    introducer_name: "Wellbeing & Ease Ltd",
    referral_code: "wellbeing-east-ltd",
    commission_percent: 15,
    commission_structure: "recurring",
    commission_basis: "collected_subscription_revenue",
    special_terms: "None",
  },
  ...overrides,
});

test("Sam's exact Version 2 draft generates David's approved single invitation email with its secure link", () => {
  const message = agreementMail(samAgreement(), recipient, secureLink);
  assert.equal(message.to, recipient);
  assert.equal(message.subject, "A correction to your Root Health introducer agreement");
  assert.equal(message.text, `Hi Sam,

I wanted to come back to you personally about the difficulty you've experienced accepting your introducer agreement.

Having looked into it, I've discovered that I made a mistake when entering your company's name into our system. I recorded it as Wellbeing & East Ltd rather than Wellbeing & Ease Ltd.

It seems such a small thing, but our system checks the details against the agreement, and that appears to be why your acceptance wasn't registered.

I'm genuinely sorry, particularly as you kindly took the time to complete the process twice.

I've arranged for the details to be corrected and have included the revised agreement for you to review. Nothing else in the agreement has changed.

As the original acceptance wasn't registered, could I ask you to review and accept the corrected agreement once more using the secure link below? I appreciate you've already taken the time to do this twice, and I'm sorry to have to ask you again.

${secureLink}

Thank you for your patience, Sam. I really appreciate it, and I'm looking forward to working together.

Warm regards,

David`);
  assert.equal(message.text.split(secureLink).length - 1, 1);
});

test("other introducers and Sam's Version 1 retain the standard invitation template", () => {
  const standard = agreementMail(samAgreement({ version: 1, id: "another-agreement-id" }), recipient, secureLink);
  assert.equal(standard.subject, "Your Root Health Introducer Agreement");
  assert.match(standard.text, /Please review your Root Health Introducer Agreement and Commercial Terms/);
  assert.doesNotMatch(standard.text, /I wanted to come back to you personally/);

  const other = agreementMail({
    ...samAgreement(),
    id: "other-version-2",
    introducer_id: "11111111-1111-4111-8111-111111111111",
    terms_snapshot: { ...samAgreement().terms_snapshot, contact_email: "other@example.test", contact_name: "Other Partner" },
  }, "other@example.test", secureLink);
  assert.equal(other.subject, "Your Root Health Introducer Agreement");
  assert.match(other.text, /Hi Other Partner/);
  assert.doesNotMatch(other.text, /I wanted to come back to you personally/);
});

test("Sam's pinned Version 2 fails closed if the approved terms or HTTPS invitation link differ", () => {
  assert.throws(
    () => agreementMail(samAgreement({ terms_snapshot: { ...samAgreement().terms_snapshot, referral_code: "changed-code" } }), recipient, secureLink),
    /does not match its approved details/
  );
  assert.throws(() => agreementMail(samAgreement(), recipient, "http://unsafe.example/accept"), /does not match its approved details/);
  assert.throws(() => agreementMail(samAgreement(), recipient), /does not match its approved details/);
});

test("the existing Send Agreement mailer makes one mocked delivery call and includes the generated link", async () => {
  let calls = 0;
  let submitted;
  const mail = agreementMailer({ RESEND_API_KEY: "test-only-not-a-real-key" }, async (_url, options) => {
    calls += 1;
    submitted = JSON.parse(options.body);
    return new Response(JSON.stringify({ id: "mock-message-id" }), { status: 200 });
  });

  const result = await mail(samAgreement(), recipient, "test-operation-id", secureLink);
  assert.equal(calls, 1);
  assert.equal(result.message_id, "mock-message-id");
  assert.equal(submitted.subject, "A correction to your Root Health introducer agreement");
  assert.equal(submitted.text.split(secureLink).length - 1, 1);
  assert.equal(submitted.to[0], recipient);
});
