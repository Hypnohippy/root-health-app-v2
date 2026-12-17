import { extractText } from 'unpdf';
import { replacements, OLD_RETURN_INSTRUCTION, ELECTRONIC_ACCEPTANCE } from './introducerGoogleAgreementTerms.js';

// Structural markers from the configured Root master, 2026-10-v1.
// These checks establish completeness, never legal approval.
const sections=[
  ["1. APPOINTMENT","Root appoints the Introducer"],
  ["2. INTRODUCER MARKET","The Introducer may be"],
  ["3. REFERRAL METHOD","Qualifying referrals must be"],
  ["4. COMMERCIAL TERMS","The Commercial Terms shown"],
  ["5. WHEN COMMISSION IS EARNED","Commission becomes payable only"],
  ["6. CANCELLATIONS, REFUNDS AND ADJUSTMENTS","Where Root refunds qualifying"],
  ["7. PAYMENT","Commission will be paid"],
  ["8. FROZEN TERMS FOR QUALIFYING REFERRALS","The commercial terms applying"],
  ["9. INTRODUCER CONDUCT","The Introducer must act"],
  ["10. PERSONAL REFERRALS","Where the Introducer refers"],
  ["11. MARKETING AND ADVERTISING","Where the Introducer promotes"],
  ["12. DATA PROTECTION","Each party is responsible"],
  ["13. CONFIDENTIALITY","Each party must keep"],
  ["14. INTELLECTUAL PROPERTY","Root retains ownership of"],
  ["15. ANTI-BRIBERY AND UNLAWFUL CONDUCT","The Introducer must not"],
  ["16. SELF-REFERRAL, FRAUD AND ABUSE","Root may withhold, cancel"],
  ["17. TERM AND TERMINATION","Either party may terminate"],
  ["18. COMMISSION AFTER TERMINATION","Where the agreed Commercial"],
  ["19. LIABILITY","Neither party excludes liability"],
  ["20. CHANGES","Any material change to"],
  ["21. ENTIRE AGREEMENT","This Agreement together with"],
  ["22. GOVERNING LAW","This Agreement is governed"],
  ["ACCEPTANCE","I confirm that I"],
  ['End of Agreement'],
];
const commercial=[
  "Introducer / organisation: {{INTRODUCER_NAME}}",
  "Contact name: {{CONTACT_NAME}}",
  "Contact email: {{CONTACT_EMAIL}}",
  "Approved market: {{MARKET}}",
  "Introducer type: {{INTRODUCER_TYPE}}",
  "Referral code: {{REFERRAL_CODE}}",
  "Commission: {{COMMISSION_PERCENT}}%",
  "Commission structure: {{COMMISSION_STRUCTURE}}",
  "Commission basis: {{COMMISSION_BASIS}}",
  "VAT registered: {{VAT_STATUS}}",
  "VAT number: {{VAT_NUMBER}}",
  "Agreement start: {{AGREEMENT_START}}",
  "Agreement end: {{AGREEMENT_END}}",
  "Special terms: {{SPECIAL_TERMS}}",
];
function compact(value) {
  return value.normalize('NFKC').replace(/[\s\u00ad\u200b\ufeff\u2022]/gu,'')
    .replace(/[\u2010\u2011]/g,'-');
}
function reject() {
  throw Error('Agreement PDF incomplete or inconsistent. Check the private document and commercial terms before review.');
}
export async function verifyContract(bytes,terms,sourceText) {
  if(!/%%EOF\s*$/.test(bytes.subarray(-1024).toString('latin1')))reject();
  let pages;
  try {
    const result=await extractText(new Uint8Array(bytes));
    pages=result.text;
  } catch { reject(); }
  if(!pages?.length || pages.some(page=>!/[a-z0-9]/i.test(page)))reject();
  const text=compact(pages.join(''));
  if(!text || /\{\{|\}\}|\uFFFD/.test(text) ||
     (sourceText!==undefined && compact(sourceText)!==text))reject();
  if(text.includes(compact(OLD_RETURN_INSTRUCTION)))throw Error('Agreement PDF incomplete or inconsistent. The draft still asks for an email return. Update the private source before review.');
  const values=replacements(terms);
  const schedule=compact('COMMERCIAL TERMS'+commercial.map(line=>line.replace(/\{\{(\w+)\}\}/g,(_,key)=>{
    const value=values[key];
    if(typeof value!=='string' || !value.trim())reject();
    return value;
  })).join(''));
  const start=text.indexOf(schedule);
  const title=compact('ROOT HEALTH INTRODUCER AGREEMENT Version: 2026-10-v1');
  if(!text.startsWith(title) || start<=title.length || !/[a-z]/i.test(text.slice(title.length,start)))reject();
  // Match the entire labelled schedule through the first heading. A prefix
  // match (e.g. 2 instead of 20, or truncated special terms) is insufficient.
  let cursor=start+schedule.length;
  for(let i=0;i<sections.length-1;i++) {
    const [name,opening]=sections[i];
    const heading=compact(name);
    if(!text.startsWith(heading,cursor))reject();
    cursor+=heading.length;
    const next=text.indexOf(compact(sections[i+1][0]),cursor);
    if(next<0)reject();
    const body=text.slice(cursor,next);
    if(!body.startsWith(compact(opening)) || !/[A-Za-z]+[.!?]/u.test(body.slice(compact(opening).length)))reject();
    if(name==='ACCEPTANCE' && !body.includes(compact(ELECTRONIC_ACCEPTANCE)))reject();
    if(name==='ACCEPTANCE' &&
      !['Full name:','Organisation (if applicable):','Role / capacity:','Email:','Date:','Accepted by:'].every(label=>body.includes(compact(label))))reject();
    cursor=next;
  }
}
