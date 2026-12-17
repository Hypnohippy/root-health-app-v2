import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { publicAgreementState } from '../lib/introducerGoogleAgreementServer.js';
import { ACCEPTANCE_TEXT,AUTHORITY_TEXT } from '../lib/introducerAgreementConsent.js';

const failedOperation={id:'c1e4fb5c-4b17-410d-9a6e-9f0ca24c4758',introducer_id:'2fc71a5f-1e53-4928-8ab1-aa53b38639af',
  agreement_id:'33333333-3333-4333-8333-333333333333',action:'generate',state:'failed',lease_until:null,
  progress:{merged:true,document_id:'151MRw3eX2wxmxmTkSUZcqWzaygSHbw-kyp-8Xjnu-JU',copy_started:true,merge_started:true,
    failure_reason:'recipient_access',template_revision:'synthetic-revision'}};
const mapperState={introducer:{id:failedOperation.introducer_id,name:'Synthetic Partner',contact_name:'Jo Test',contact_email:'test@example.test',
  introducer_market:'both',introducer_type:'practitioner',referral_code:'synthetic'},
  policies:[{commission_percent:20,commission_structure:'recurring',commission_basis:'collected_subscription_revenue',effective_from:'2020-01-01'}],
  agreements:[],operations:[failedOperation]};
const validPublicState=publicAgreementState(mapperState);
const invalidPublicState=publicAgreementState({...mapperState,policies:[]});

const require=createRequire(import.meta.url);
process.env.NEXT_IGNORE_INCORRECT_LOCKFILE='1';
const swc=require('next/dist/build/swc');await swc.loadBindings();
const source=fs.readFileSync('components/IntroducerGoogleAgreement.js','utf8');
const {code}=await swc.transform(source,{filename:'IntroducerGoogleAgreement.js',jsc:{parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'classic'}}},module:{type:'commonjs'}});
const scripts=['react/umd/react.development.js','react-dom/umd/react-dom.development.js'].map(p=>fs.readFileSync(path.join(path.dirname(require.resolve(p.split('/')[0]+'/package.json')),...p.split('/').slice(1)),'utf8')).join('\n');
const folder=fs.mkdtempSync(path.join(os.tmpdir(),'root-google-agreement-ui-'));
const chrome=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const component=code.replaceAll('</script','<\/script');
const {fictionalPdf,fictionalText,sampleTerms}=await import('./fixtures/privateAgreement.mjs');
const uiTerms={...sampleTerms,introducer_name:'Synthetic Partner With A Long Organisation Name'};
const pdf=await fictionalPdf(fictionalText(uiTerms));
const sha256=(await import('node:crypto')).createHash('sha256').update(pdf).digest('hex');
const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:20px;font:15px Arial;background:#f5f7f8;color:#1b2730}main{max-width:800px;margin:auto}button:disabled{opacity:.5;cursor:default}a{text-decoration:none;display:inline-block}*{box-sizing:border-box}summary{cursor:pointer}h1{font-size:22px}</style></head><body><main><h1>Introducer fixture</h1><div id="root"></div><pre id="result" hidden></pre></main><script>window.addEventListener('error',event=>{document.getElementById('result').textContent=JSON.stringify({scriptError:event.message});});</script><script>${scripts}</script><script>
const intro={id:'11111111-1111-4111-8111-111111111111',name:'Synthetic Partner With A Long Organisation Name'};
const retryMode=new URLSearchParams(location.search).has('retry');
const scenario=new URLSearchParams(location.search).get('scenario') || 'valid';
if(retryMode)intro.id='2fc71a5f-1e53-4928-8ab1-aa53b38639af';
const publicState=scenario==='terms_error'?${JSON.stringify(invalidPublicState)}:${JSON.stringify(validPublicState)};
const pending=publicState.operations[0];
document.body.style.width=new URLSearchParams(location.search).get('width')+'px';
document.body.style.maxWidth='100%';
const terms=${JSON.stringify(uiTerms)};
let row=null,writes=[],confirmations=[],shouldConfirm=true;
let sessionCalls=0;
window.confirm=text=>{confirmations.push(text);return shouldConfirm;};
window.fetch=async(url,options)=>{
  if(options.method==='POST') {
    const body=JSON.parse(options.body);writes.push(body);
    if(body.action==='generate')row={id:'a',version:1,status:'draft',document_url:'https://docs.google.com/document/d/fixture/edit',terms_snapshot:terms,generated_at:'2026-10-04T12:00:00Z'};
    if(body.action==='review')return {ok:true,json:async()=>({pdf:'${pdf.toString("base64")}',sha256:scenario==='corrupt'?'corrupt':'${sha256}',fingerprint:'review-proof'})};
    if(body.action==='approve' && body.confirmed && body.fingerprint==='review-proof')row={...row,approvedAt:'2026-10-04T12:00:30Z'};
    if(body.action==='send')row={...row,status:'sent',sent_at:'2026-10-04T12:01:00Z'};
    if(body.action==='accept')row={...row,status:'accepted',accepted_at:'2026-10-04T12:02:00Z',pdf_document_url:'https://drive.google.com/file/d/fixture-pdf/view'};
    return {ok:true,json:async()=>({success:true})};
  }
  return {ok:true,json:async()=>({...publicState,agreements:row?[row]:[],operations:retryMode&&!row?[pending]:[],googleConfigured:scenario!=='unconfigured'})};
};
function require(name){if(name==='react')return React;if(name.includes('IntroducerDemoAccess'))return ()=>null;if(name.includes('supabase'))return {supabase:{auth:{getSession:async()=>{
  sessionCalls++;
  if(sessionCalls===2 && scenario==='pending_session')return new Promise(()=>{});
  if(sessionCalls===2 && scenario==='missing_session')return {data:{session:null}};
  return {data:{session:{access_token:'fixture-token'}}};
}}}};throw Error(name);}
const module={exports:{}};const exports=module.exports;
${component}
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(module.exports.default,{introducer:intro}));
const wait=()=>new Promise(resolve=>setTimeout(resolve,50));
const click=label=>{const button=[...document.querySelectorAll('button')].find(b=>b.textContent===label);if(!button||button.disabled)throw Error('Missing enabled '+label);button.click();};
(async()=>{try{
  for(let attempt=0;attempt<30 && !document.querySelector('textarea');attempt++)await wait();
  const retryButton=[...document.querySelectorAll('button')].find(b=>b.textContent==='Retry Pending Operation');
  const disabledBefore=retryButton?.disabled;
  if(retryMode)retryButton.click();else click('Generate Agreement');
  await wait();const draft=document.body.textContent.includes('Agreement: Draft');
  const privateDraft=document.body.textContent.includes('Private draft: the Google document stays private to Root. Send Agreement emails a secure Root link to review and accept a frozen PDF.');
  if(retryMode){document.getElementById('result').textContent=JSON.stringify({draft,body:writes[0],count:writes.length,disabledBefore,
    disabledAfter:retryButton.disabled,sessionCalls,alerts:[...document.querySelectorAll('[role="alert"]')].map(e=>e.textContent)});return;}
  const send=()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Send Agreement');
  if(!send().disabled)throw Error('Send enabled before review');
  click('Review Final PDF');
  for(let i=0;i<20 && !document.querySelector('dialog[open]');i++)await wait();
  const modal=document.querySelector('dialog[open]');
  if(scenario==='corrupt'){
    document.getElementById('result').textContent=JSON.stringify({blocked:!modal && send().disabled && document.body.textContent.includes('PDF verification failed')});return;
  }
  if((parent!==window && innerWidth!==390) || !modal || modal.getBoundingClientRect().right>innerWidth || !modal.querySelector('iframe').src.startsWith('blob:') || modal.scrollWidth>modal.clientWidth+1 ||
    modal.querySelector('header').getBoundingClientRect().top<0 || !modal.textContent.includes(terms.contact_email) ||
    !modal.textContent.includes('Version 1') || !modal.textContent.includes('20%'))throw Error('Review layout or identity invalid');
  if(![...modal.querySelectorAll('button')].find(b=>b.textContent==='Approve PDF for Sending').disabled)throw Error('Approval missing explicit consent');
  if(modal.textContent.includes('legal clearance') || !modal.textContent.includes('agreement wording, recipient and commercial terms'))throw Error('Incorrect approval statement');
  const panel=modal.querySelector('[data-review-body]');
  const header=modal.querySelector('header').getBoundingClientRect();
  const recipient=panel.querySelector('p').getBoundingClientRect();
  if(panel.scrollTop || panel.getBoundingClientRect().top<header.bottom-1 || recipient.top<header.bottom ||
    recipient.bottom>innerHeight || panel.scrollWidth>panel.clientWidth+1)throw Error('Recipient obscured by heading');
  if(scenario==='preview'){
    document.getElementById('result').textContent=JSON.stringify({opened:true});return;
  }
  panel.scrollTop=panel.scrollHeight;
  if(modal.querySelector('header').getBoundingClientRect().bottom!==header.bottom ||
    panel.querySelector('button').getBoundingClientRect().bottom>innerHeight)throw Error('Approval inaccessible after scroll');
  modal.querySelector('input').click();await wait();click('Approve PDF for Sending');await wait();
  if(document.querySelector('dialog[open]') || send().disabled)throw Error('Approval did not unlock Send');
  shouldConfirm=false;click('Send Agreement');await wait();const declined=writes.length===3;
  shouldConfirm=true;click('Send Agreement');await wait();const sent=document.body.textContent.includes('Agreement: Sent');
  if([...document.querySelectorAll('button')].some(b=>b.textContent==='Accept Agreement'))throw Error('Acceptance available before return');
  row={...row,status:'accepted',accepted_at:'2026-10-05T12:00:00Z',pdf_document_url:'https://drive.google.com/file/d/fixture-pdf/view',acceptance:{accepted_at:'2026-10-05T12:00:00Z',archive_state:'archived',evidence:{full_name:'Jo Test',email:'test@example.test'},deliveries:{}}};
  click('Refresh');await wait();
  const accepted=document.body.textContent.includes('Agreement: Accepted');
  document.getElementById('result').textContent=JSON.stringify({draft,privateDraft,sent,accepted,declined,actions:writes.map(w=>w.action),confirmed:writes.filter(w=>['approve','send'].includes(w.action)).every(w=>w.confirmed),pdf:!![...document.querySelectorAll('a')].find(a=>a.textContent==='Open PDF'),overflow:document.documentElement.scrollWidth>innerWidth,confirmations});
}catch(error){document.getElementById('result').textContent=JSON.stringify({error:error.message});}})();
</script></body></html>`;
fs.writeFileSync(path.join(folder,'index.html'),html);
// Chrome may enforce a minimum top-level window width. Size the mobile layout independently.
const mobile=html.replaceAll('new URLSearchParams(location.search)','new URLSearchParams(parent.location.search)')
  .replace('<pre id="result" hidden></pre>',`<pre id="result" hidden></pre><script>
    new MutationObserver(()=>parent.document.getElementById('result').textContent=document.getElementById('result').textContent)
      .observe(document.getElementById('result'),{childList:true});
  </script>`);
fs.writeFileSync(path.join(folder,'mobile.html'),`<!doctype html><body style="margin:0"><pre id="result" hidden></pre>
  <iframe style="width:390px;height:844px;border:none" srcdoc="${mobile.replaceAll('&','&amp;').replaceAll('"','&quot;')}"></iframe></body>`);
for(const [width,retry,scenario='valid'] of [[390,false],[1280,false],[390,false,'preview'],[1280,false,'preview'],[390,false,'corrupt'],[1280,true],[1280,true,'terms_error'],[1280,true,'unconfigured'],[1280,true,'missing_session'],[1280,true,'pending_session']]) test(retry?'retry public-state UI path: '+scenario:`agreement UI actions and readable layout at ${width}px ${scenario}`,{skip:!fs.existsSync(chrome)},()=>{
  const run=spawnSync(chrome,['--headless=new','--disable-gpu','--no-sandbox','--disable-extensions',`--user-data-dir=${path.join(folder,'profile-'+width+'-'+retry+'-'+scenario)}`,`--window-size=${width},1100`,'--virtual-time-budget=2500','--dump-dom',`--screenshot=${path.join(folder,width+'-'+retry+'-'+scenario+'.png')}`,pathToFileURL(path.join(folder,width===390?'mobile.html':'index.html')).href+'?width='+width+(retry?'&retry=1':'')+'&scenario='+scenario],{encoding:'utf8',timeout:30000,maxBuffer:5000000});
  assert.equal(run.status,0,run.stderr);
  const raw=run.stdout.match(/<pre id="result"[^>]*>([^<]+)<\/pre>/)?.[1];assert.ok(raw,'fixture completed: '+run.stdout.slice(Math.max(0,run.stdout.indexOf('<pre id="result"')),Math.max(0,run.stdout.indexOf('<pre id="result"'))+400));
  const result=JSON.parse(raw.replaceAll('&quot;','"').replaceAll('&amp;','&'));
  if(scenario==='preview'){assert.equal(result.opened,true);return;}
  if(scenario==='corrupt'){assert.equal(result.blocked,true);return;}
  if(retry){
    if(scenario!=='valid'){
      assert.equal(result.error,undefined);assert.equal(result.count,0);
      if(['terms_error','unconfigured'].includes(scenario)){
        assert.equal(result.disabledBefore,true);assert.equal(result.sessionCalls,1);
      } else {
        assert.equal(result.disabledBefore,false);
        if(scenario==='pending_session'){assert.equal(result.sessionCalls,2);assert.equal(result.disabledAfter,true);}
        else assert.ok(result.alerts.includes('Please sign in again.'));
      }
      return;
    }
    assert.equal(result.error,undefined);assert.equal(result.count,1);assert.equal(result.draft,true);
    assert.deepEqual(result.body,{requestId:'c1e4fb5c-4b17-410d-9a6e-9f0ca24c4758',action:'generate',introducerId:'2fc71a5f-1e53-4928-8ab1-aa53b38639af',agreementId:'33333333-3333-4333-8333-333333333333',confirmed:true,specialTerms:'None'});
    return;
  }
  assert.equal(result.error,undefined);assert.equal(result.draft,true);assert.equal(result.privateDraft,true);assert.equal(result.sent,true);assert.equal(result.accepted,true);
  assert.equal(result.declined,true);assert.equal(result.confirmed,true);assert.equal(result.pdf,true);assert.equal(result.overflow,false);
  assert.equal(result.confirmations.length,2);assert.ok(result.confirmations.every(text=>text.includes('Google document stays private to Root. The recipient reviews a frozen PDF on Root.')));
  assert.deepEqual(result.actions,['generate','review','approve','send']);
  console.log('Agreement UI screenshot: '+path.join(folder,width+'-'+retry+'-'+scenario+'.png'));
});

test('public agreement form retains fragment in memory and accepts only after identity and consent',{skip:!fs.existsSync(chrome)},async()=>{
  const source=fs.readFileSync('app/introducer-agreement/accept/page.js','utf8');
  const {code}=await swc.transform(source,{filename:'AcceptAgreement.js',jsc:{parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'classic'}}},module:{type:'commonjs'}});
  const gate=await swc.transform(fs.readFileSync('components/AuthGate.js','utf8'),{filename:'AuthGate.js',jsc:{parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'classic'}}},module:{type:'commonjs'}});
  const navigator=await swc.transform(fs.readFileSync('lib/rootNavigator.js','utf8'),{filename:'rootNavigator.js',jsc:{parser:{syntax:'ecmascript'}},module:{type:'commonjs'}});
  const page=`<!doctype html><html><body><div id="root"></div><pre id="result" hidden></pre><script>${scripts}</script><script>
    const redirects=[];
    const navigationModule={exports:{}};(()=>{const module=navigationModule,exports=module.exports;${navigator.code}})();
    const gateModule={exports:{}};(()=>{const module=gateModule,exports=module.exports;${gate.code}})();
    let writes=[];window.fetch=async(url,options)=>{const body=JSON.parse(options.body);writes.push({url,body});return {ok:true,json:async()=>body.action==='review'
      ? {accepted:false,version:1,email:'jo@example.test',pdf_base64:btoa('%PDF-fixture'),review_hash:'review-hash'}:{accepted:true}};};
    function require(name){if(name==='react')return React;if(name==='next/navigation')return {usePathname:()=>'/introducer-agreement/accept',useRouter:()=>({replace:url=>redirects.push(url)})};
      if(name.includes('RootContext'))return {useRoot:()=>({identity:null,loading:false})};if(name.includes('rootNavigator'))return navigationModule.exports;
      if(name.includes('introducerAgreementConsent'))return ${JSON.stringify({ACCEPTANCE_TEXT,AUTHORITY_TEXT})};throw Error(name);}
    const module={exports:{}},exports=module.exports;
    ${code}
    ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(React.StrictMode,null,React.createElement(gateModule.exports.default,null,React.createElement(module.exports.default))));
    const wait=()=>new Promise(resolve=>setTimeout(resolve,50));
    (async()=>{try{
      for(let i=0;i<30&&!document.querySelector('form');i++)await wait();
      const initial=writes.map(w=>w.body.action),cleared=location.hash==='';
      const inputs=[...document.querySelectorAll('input')];
      const set=(element,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(element,value);element.dispatchEvent(new Event('input',{bubbles:true}));};
      set(inputs[0],'Jo Test');await wait();set(inputs[2],'Individual');await wait();set(inputs[4],'2026-10-05');await wait();
      const disabled=document.querySelector('button').disabled;
      document.querySelector('input[type=checkbox]').click();await wait();document.querySelector('button').click();await wait();
      document.getElementById('result').textContent=JSON.stringify({initial,cleared,disabled,writes,redirects,done:document.body.textContent.includes('Your Root Health Introducer Agreement has been accepted.')});
    }catch(error){document.getElementById('result').textContent=JSON.stringify({error:error.message});}})();
    </script></body></html>`;
  const file=path.join(folder,'acceptance.html');fs.writeFileSync(file,page);
  const run=spawnSync(chrome,['--headless=new','--disable-gpu','--no-sandbox','--disable-extensions','--user-data-dir='+path.join(folder,'acceptance-profile'),
    '--virtual-time-budget=3500','--dump-dom',pathToFileURL(file).href+'#synthetic-capability'],{encoding:'utf8',timeout:30000,maxBuffer:5000000});
  assert.equal(run.status,0,run.stderr);
  const raw=run.stdout.match(/<pre id="result" hidden="">([^<]+)<\/pre>/)?.[1];assert.ok(raw);
  const result=JSON.parse(raw.replaceAll('&quot;','"').replaceAll('&amp;','&'));
  assert.equal(result.error,undefined);assert.deepEqual(result.initial,['review']);assert.equal(result.cleared,true);assert.equal(result.disabled,true);assert.equal(result.done,true);
  assert.deepEqual(result.redirects,[]);
  assert.deepEqual(result.writes.map(w=>w.body.action),['review','accept']);
  assert.ok(result.writes.every(w=>w.body.token==='synthetic-capability' && !w.url.includes('synthetic-capability')));
  assert.equal(result.writes[1].body.evidence.confirmed,true);assert.equal(result.writes[1].body.evidence.full_name,'Jo Test');
});
