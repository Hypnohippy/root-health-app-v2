// Static, UK-local hours. No location lookup, saved choices or provider-supplied links.
export const nations = ["England", "Scotland", "Wales", "Northern Ireland"];
const [E,S,W,N] = nations;
const GB = [E,S,W];
const always = "24 hours, every day";
function service(name, purpose, phone, website, regions = nations, hours = always) {
  return { name, purpose, phone, website, regions, hours, country: "GB", verified: "2026-12-17" };
}

export const contacts = {
  emergency: service("Emergency services", "Immediate danger or a life-threatening emergency", "999", "https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers"),
  mind: service("Mind Support line", "Listening and help finding specialist mental health support. Not a crisis service. Call charges may apply", "0300 102 1234", "https://www.mind.org.uk/information-support/helplines/", [E,W], "Mon–Fri 9am–6pm except bank holidays. Check the website for holiday changes"),
  listening: service("Samaritans", "Someone to listen when life feels difficult or you’re thinking about suicide", "116 123", "https://www.samaritans.org/how-we-can-help/contact-samaritan/talk-us-phone/"),
  england: service("NHS 111", "Urgent medical advice. For mental health support choose the mental health option", "111", "https://www.nhs.uk/nhs-services/mental-health-services/where-to-get-urgent-help-for-mental-health/", [E]),
  scotland: service("NHS 24", "Urgent medical advice. Choose the mental health option for the Mental Health Hub", "111", "https://www.nhsinform.scot/illnesses-and-conditions/mental-health/mental-health-support/get-urgent-mental-health-help", [S]),
  wales: service("NHS 111 Wales", "Urgent medical advice. Press 2 for mental health support", "111", "https://cavuhb.nhs.wales/news/latest-news/time-to-talk-things-through-new-campaign-promoting-247-urgent-mental-health-service/", [W]),
  lifeline: service("Lifeline", "Crisis support for distress or despair", "0808 808 8000", "https://www.nidirect.gov.uk/articles/mental-health-emergency-if-youre-crisis-or-despair", [N]),
  gp: service("GP out of hours", "Urgent care when your surgery is closed. Find your local number", null, "https://www.nidirect.gov.uk/articles/gp-out-hours-service", [N], "Weekdays 6.30pm–8am, weekends and bank holidays all day"),
  acas: service("Acas", "Independent advice on bullying, harassment, discrimination and rights at work", "0300 123 1100", "https://www.acas.org.uk/contact/get-advice", GB, "Mon–Fri 8am–6pm"),
  lra: service("Labour Relations Agency", "Workplace Information Service for employment rights and disputes", "03300 555 300", "https://www.economy-ni.gov.uk/contacts/employment-rights-contact", [N], "Mon–Fri 9am–5pm, excluding public holidays"),
  refuge: service("Refuge", "National Domestic Abuse Helpline for women and people supporting them", "0808 2000 247", "https://refuge.org.uk/i-need-help-now/how-we-can-help-you/national-domestic-abuse-helpline/", [E]),
  scotAbuse: service("Scotland’s Domestic Abuse and Forced Marriage Helpline", "Support for anyone affected", "0800 027 1234", "https://www.sdafmh.org.uk/", [S]),
  liveFree: service("Live Fear Free", "Domestic abuse and sexual violence support", "0808 80 10 800", "https://www.gov.wales/live-fear-free/contact-live-fear-free", [W]),
  dsa: service("Domestic and Sexual Abuse Helpline", "Help for anyone aged 18 or over", "0808 802 1414", "https://dsahelpline.org/", [N]),
  men: service("Respect Men’s Advice Line", "Domestic abuse support for men", "0808 801 0327", "https://mensadviceline.org.uk/contact-us/", nations, "Mon–Fri 10am–5pm"),
  galop: service("Galop", "Support for LGBT+ people experiencing abuse or violence", "0800 999 5428", "https://www.galop.org.uk/helpline", nations, "Mon–Fri 9.15am–1pm and 2–4.30pm (reduced hours)"),
  cruse: service("Cruse Bereavement Support", "Talk through grief after a death", "0808 808 1677", "https://www.cruse.org.uk/get-support/helpline/", [E,W,N], "Mon, Wed–Fri 9.30am–5pm, Tue 1–8pm"),
  cruseScot: service("Cruse Scotland", "Support after a bereavement", "0808 802 6161", "https://www.crusescotland.org.uk/get-support/free-bereavement-helpline/", [S], "Mon and Thu 9am–8pm, Tue, Wed and Fri 9am–5pm"),
  debt: service("StepChange", "Free advice about debt, arrears and money worries", "0800 138 1111", "https://www.stepchange.org/how-we-help/debt-helpline.aspx", nations, "Mon–Fri 8am–8pm, Sat 9am–2pm"),
  drink: service("Drinkline", "Talk about your drinking or someone else’s", "0300 123 1110", "https://www.drinkaware.co.uk/where-and-how-to-find-alcohol-support/support-lines", nations, "Mon–Fri 9am–8pm, weekends 11am–4pm"),
  drugs: service("Narcotics Anonymous UK", "Peer support for drug addiction", "0300 999 1212", "https://helpline.ukna.org/", nations, "Daily 10am–midnight"),
  dan: service("DAN 24/7", "Advice about drugs and alcohol", "0808 808 2234", "https://dan247.org.uk/", [W]),
};

export const topics = {
  emergency: ["Immediate danger", "emergency"],
  listening: ["Emotional support or suicidal thoughts", "listening", "lifeline"],
  mental: ["Mental health support and listening", "mind", "listening"],
  urgent: ["Urgent mental health support", "england", "scotland", "wales", "lifeline"],
  medical: ["Urgent medical advice", "england", "scotland", "wales", "gp"],
  work: ["Bullying, harassment or discrimination at work", "acas", "lra"],
  abuse: ["Domestic abuse", "refuge", "scotAbuse", "liveFree", "dsa"],
  men: ["Domestic abuse support for men", "men"],
  lgbt: ["LGBT+ abuse support", "galop"],
  grief: ["Bereavement", "cruse", "cruseScot"],
  money: ["Money worries and debt", "debt"],
  alcohol: ["Alcohol", "dan", "drink"],
  drugs: ["Drug use", "dan", "drugs"],
};

export function supportFor(topic, nation) {
  const options = (topics[topic] || []).slice(1).map(key => contacts[key]);
  if (!nation && options.length > 2) return []; // Ask, never guess a nation.
  return options.filter(item => !nation || item.regions.includes(nation)).slice(0, 2);
}

export function isNumberFollowUp(text) {
  return /\b(?:(?:read(?: out)?|repeat|say|tell me|give me|remind me of)\s+(?:(?:their|that|the|this|its)\s+)?(?:(?:phone|telephone|helpline|contact|support)\s+)?number(?: again)?|what(?:['’]s| is| was)\s+(?:that|their|the|its)\s+(?:helpline |phone )?number(?: again)?|(?:that|their|the) number again)\b/i.test(text);
}

export function asksForContact(text) {
  if (isNumberFollowUp(text) || /\b(?:reach|contact|call|phone|ring|number for)\s+(?:mind|samaritans|acas|stepchange|galop|refuge|cruse)\b|\bmind['’]?s? (?:support line|number)\b/i.test(text)) return true;
  return /\b(?:(?:phone|contact|telephone|helpline|hotline|crisis|support) numbers?|(?:who|where) (?:can|should|do) i (?:call|phone|ring)|(?:give|find|tell|show) me (?:a |the )?(?:number|helpline)|(?:what(?:'s| is)|need) (?:the |a )?number (?:for|to)|(?:call|ring|phone) (?:a |the )?(?:helpline|samaritans)|helpline|hotline)\b/i.test(text);
}

export function supportTopic(text, level) {
  if (level === "urgent") return "emergency";
  if (level === "check") return "listening";
  if (/\b(?:mental health support|mind['’]?s? (?:support line|helpline|number))\b/i.test(text) && !/\burgent\b/i.test(text)) return "mental";
  if (asksForContact(text) && /\bmind\b/i.test(text)) return "mental";
  if (asksForContact(text) && /\bstepchange\b/i.test(text)) return "money";
  if (asksForContact(text) && /\bcruse\b/i.test(text)) return "grief";
  if (asksForContact(text) && /\brefuge\b/i.test(text)) return "abuse";
  if (asksForContact(text) && /\bgalop\b/i.test(text)) return "lgbt";
  if (/\b(galop|lgbt\+?|lgbtq\+?)\b/i.test(text) && /abuse|violence|helpline/i.test(text)) return "lgbt";
  if (/men[’']?s advice line|(?:male|man|men).*domestic abuse|domestic abuse.*(?:for men|male victims)/i.test(text)) return "men";
  if (/\b(domestic (abuse|violence)|abusive partner|coercive control|(?:partner|husband|wife) (?:hit|hits|hurts|threatens|controls) me)\b/i.test(text)) return "abuse";
  if (/\b(bereav\w*|grieving|grief|passed away|died)\b/i.test(text)) return "grief";
  if (/\b(debts?|arrears|can’t afford|can't afford|money worries|financial hardship|struggling to pay)\b/i.test(text)) return "money";
  if (/\b(alcohol|drinking problem|drink too much|stop drinking)\b/i.test(text)) return "alcohol";
  if (/\b(drug (?:use|problem|addiction)|substance (?:use|misuse)|addicted to drugs)\b/i.test(text)) return "drugs";
  if (/\b(bullied|bullying|harass\w*|discriminat\w*|humiliat\w*)\b/i.test(text) && /\b(work\w*|boss|manager|colleague|job|employer|office)\b/i.test(text)) return "work";
  if (/\burgent (medical|health) (help|advice|care)\b/i.test(text)) return "medical";
  if (/\burgent mental health\b/i.test(text)) return "urgent";
  if (/\b(acas|labour relations agency)\b/i.test(text)) return "work";
  if (/\b(helpline|someone to talk to|someone to listen|samaritans|emotional support)\b/i.test(text)) return "listening";
  return asksForContact(text) ? "listening" : "";
}

// Keep only the current directory choice in memory. Never read user-supplied digits.
export function voiceContact(text, previous) {
  const named = Object.entries({
    mind: /\bmind\b/i, listening: /\bsamaritans\b/i, acas: /\bacas\b/i,
    debt: /\bstepchange\b/i, galop: /\bgalop\b/i, refuge: /\brefuge\b/i,
  }).filter(([,pattern]) => pattern.test(text));
  const repeat = isNumberFollowUp(text) && !named.length && !/\b(?:for|of) [a-z]/i.test(text);
  const topic = repeat ? previous?.topic : supportTopic(text, "routine");
  const nation = topic && topic === previous?.topic ? previous.nation : "";
  const items = topic ? supportFor(topic, nation) : [];
  const service = named.length === 1 ? contacts[named[0][0]]
    : named.length ? null : repeat && previous?.service ? previous.service
    : items.length === 1 ? items[0] : null;
  return {topic: topic || "", nation, service: items.includes(service) ? service : null};
}
