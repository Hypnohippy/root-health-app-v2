import { PDFDocument } from 'pdf-lib';
import { replacements } from '../../lib/introducerGoogleAgreementTerms.js';

// Synthetic clauses only. Never use this fixture to generate a customer agreement.
export const sampleTerms={introducer_name:'Synthetic Partner',contact_name:'Jo Test',contact_email:'jo@example.test',
  market:'both',introducer_type:'practitioner',referral_code:'jo-test',commission_percent:20,
  commission_structure:'recurring',vat_registered:false,special_terms:'None'};
export function fictionalText(terms=sampleTerms) {
  const fields=replacements(terms);
  return `ROOT HEALTH INTRODUCER AGREEMENT
Version: 2026-10-v1
Fictional agreement between Example Root and the training partner. Test only.
COMMERCIAL TERMS
Introducer / organisation: {{INTRODUCER_NAME}}
Contact name: {{CONTACT_NAME}}
Contact email: {{CONTACT_EMAIL}}
Approved market: {{MARKET}}
Introducer type: {{INTRODUCER_TYPE}}
Referral code: {{REFERRAL_CODE}}
Commission: {{COMMISSION_PERCENT}}%
Commission structure: {{COMMISSION_STRUCTURE}}
Commission basis: {{COMMISSION_BASIS}}
VAT registered: {{VAT_STATUS}}
VAT number: {{VAT_NUMBER}}
Agreement start: {{AGREEMENT_START}}
Agreement end: {{AGREEMENT_END}}
Special terms: {{SPECIAL_TERMS}}
1. APPOINTMENT
Root appoints the Introducer to refer fictional customers in this training example.
2. INTRODUCER MARKET
The Introducer may be approved for the market shown in the schedule.
3. REFERRAL METHOD
Qualifying referrals must be recorded against the stated referral code.
4. COMMERCIAL TERMS
The Commercial Terms shown above describe the illustrative commission arrangement.
5. WHEN COMMISSION IS EARNED
Commission becomes payable only when the example conditions have been met.
6. CANCELLATIONS, REFUNDS AND ADJUSTMENTS
Where Root refunds qualifying fees, the example balance is adjusted.
7. PAYMENT
Commission will be paid using the fictional account on file.
8. FROZEN TERMS FOR QUALIFYING REFERRALS
The commercial terms applying to a referral are recorded at qualification.
9. INTRODUCER CONDUCT
The Introducer must act honestly when describing the example service.
10. PERSONAL REFERRALS
Where the Introducer refers individuals, the example referral link is used.
11. MARKETING AND ADVERTISING
Where the Introducer promotes the service, descriptions must be accurate.
12. DATA PROTECTION
Each party is responsible for protecting information in this example.
13. CONFIDENTIALITY
Each party must keep the other party's confidential information secure.
14. INTELLECTUAL PROPERTY
Root retains ownership of its example marketing materials.
15. ANTI-BRIBERY AND UNLAWFUL CONDUCT
The Introducer must not offer an improper incentive for a referral.
16. SELF-REFERRAL, FRAUD AND ABUSE
Root may withhold, cancel or recover rewards on fictitious self-referrals.
17. TERM AND TERMINATION
Either party may terminate this fictional arrangement by giving notice.
18. COMMISSION AFTER TERMINATION
Where the agreed Commercial Terms provide continuing payments, those terms apply.
19. LIABILITY
Neither party excludes liability where exclusion is prohibited.
20. CHANGES
Any material change to the schedule is recorded in writing.
21. ENTIRE AGREEMENT
This Agreement together with the schedule describes the example arrangement.
22. GOVERNING LAW
This Agreement is governed by the laws stated in this fictional example.
ACCEPTANCE
I confirm that I have reviewed these example terms and have authority to accept.
Full name: ______
Organisation (if applicable): ______
Role / capacity: ______
Email: ______
Date: ______
Accepted by: ______
To accept this agreement, use the secure Root link in your invitation and select Accept Agreement. No email return is needed.
End of Agreement`.replace(/\{\{(\w+)\}\}/g,(_,key)=>fields[key]);
}
export async function fictionalPdf(text=fictionalText()) {
  const pdf=await PDFDocument.create();
  let page=pdf.addPage(),y=790;
  for(const line of text.split('\n')){
    if(y<55 || line.startsWith('10. PERSONAL REFERRALS')){page=pdf.addPage();y=790;}
    page.drawText(line,{x:36,y,size:line===line.toUpperCase()?11:9,maxWidth:515,lineHeight:11});
    y-=line.length>100?32:17;
  }
  return Buffer.from(await pdf.save());
}
