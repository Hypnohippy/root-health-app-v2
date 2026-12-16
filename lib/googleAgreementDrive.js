import { MASTER_DOCUMENT_ID, replacements, validateTemplate, validateMerged, hash } from './introducerGoogleAgreementTerms.js';

const DRIVE='https://www.googleapis.com/drive/v3';
const DOCS='https://docs.googleapis.com/v1/documents';
const validId = value => /^[\w-]+$/.test(value || '');
// Never persist Google's free text, addresses, resource IDs or arbitrary codes.
async function permissionFailure(response) {
  const diagnostic={status:null,reason:null,category:null};
  try {
    const {error}=await response.json();
    const statuses=['INVALID_ARGUMENT','FAILED_PRECONDITION','PERMISSION_DENIED','UNAUTHENTICATED',
      'NOT_FOUND','RESOURCE_EXHAUSTED','INTERNAL','UNAVAILABLE'];
    const reasons=['invalidSharingRequest','badRequest','invalid','domainPolicy','forbidden',
      'insufficientFilePermissions','insufficientPermissions','sharingRateLimitExceeded',
      'rateLimitExceeded','userRateLimitExceeded','ACCESS_TOKEN_SCOPE_INSUFFICIENT'];
    if(statuses.includes(error?.status)) diagnostic.status=error.status;
    const errors=Array.isArray(error?.errors)?error.errors:[];
    const details=Array.isArray(error?.details)?error.details:[];
    const match=[...errors,...details].find(item=>reasons.includes(item?.reason));
    if(match) diagnostic.reason=match.reason;
    // Drive uses the same reason for several different sharing failures.
    if(diagnostic.reason==='invalidSharingRequest' &&
       [match.message,error.message].some(message=>message==='Bad Request. User message: "ACL change not allowed."'))
      diagnostic.category='acl_change_not_allowed';
  } catch { /* Non-JSON and missing bodies leave the HTTP status as the only evidence. */ }
  return diagnostic;
}
export function googleAgreementConfig(env=process.env) {
  const config={clientId:env.GOOGLE_AGREEMENTS_CLIENT_ID,clientSecret:env.GOOGLE_AGREEMENTS_CLIENT_SECRET,
    refreshToken:env.GOOGLE_AGREEMENTS_REFRESH_TOKEN,folderId:env.GOOGLE_AGREEMENTS_FOLDER_ID};
  if(Object.values(config).some(v=>!v) || !validId(config.folderId)) throw new Error('Google agreement connection is not configured.');
  return config;
}
export function createAgreementDrive(config, fetcher=fetch) {
  const permissionDiagnostics=new WeakMap();
  let token;
  async function accessToken() {
    if(!token) {
      const response=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(15000),
        body:new URLSearchParams({client_id:config.clientId,client_secret:config.clientSecret,refresh_token:config.refreshToken,grant_type:'refresh_token'})});
      if(!response.ok) throw new Error('Google authorisation failed. Reconnect the Root account.');
      token=(await response.json()).access_token;
      if(!token) throw new Error('Google authorisation failed.');
    }
    return token;
  }
  async function request(url,options={},binary=false) {
    const response=await fetcher(url,{...options,signal:AbortSignal.timeout(20000),headers:{Authorization:`Bearer ${await accessToken()}`,...options.headers}});
    if(!response.ok) {
      const error=new Error(`Google agreement operation failed (HTTP ${response.status}).`);
      error.status=response.status;
      if(options.method==='POST' && url.startsWith(DRIVE+'/files/') && url.includes('/permissions?'))
        permissionDiagnostics.set(error,await permissionFailure(response));
      throw error;
    }
    if(binary) return Buffer.from(await response.arrayBuffer());
    return response.status===204 ? {} : response.json();
  }
  const json = (method,body) => ({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const metadata = id => request(`${DRIVE}/files/${id}?fields=id,name,mimeType,ownedByMe,owners(emailAddress),capabilities,parents,appProperties,version,webViewLink,trashed`);
  async function permissions(id) {
    const rows=[]; let next='';
    do { const page=await request(`${DRIVE}/files/${id}/permissions?fields=nextPageToken,permissions(id,type,role,emailAddress,permissionDetails(inherited,inheritedFrom,permissionType,role))&pageSize=100${next?'&pageToken='+encodeURIComponent(next):''}`);
      rows.push(...(page.permissions || [])); next=page.nextPageToken;
    } while(next);
    return rows;
  }
  const permission = (id,permissionId) =>
    request(`${DRIVE}/files/${id}/permissions/${permissionId}?fields=id,type,role,emailAddress,permissionDetails`);
  // Owner access is evidence only when Google bound this exact ID to the requested recipient.
  const usableRecipientGrant = (grant,permissionId=null) => grant && grant.type==='user' &&
    (['writer','reader'].includes(grant.role) || (grant.role==='owner' && permissionId && grant.id===permissionId));
  function recipientGrant(grants,recipient,permissionId=null) {
    const exact=grants.find(p=>usableRecipientGrant(p) && p.emailAddress?.toLowerCase()===recipient?.toLowerCase());
    if(exact) return exact;
    if(permissionId) return grants.find(p=>usableRecipientGrant(p,permissionId) && p.id===permissionId);
    return null;
  }
  const recipientHash = recipient => hash(recipient.trim().toLowerCase());
  const inheritedGrant = grant => Array.isArray(grant.permissionDetails) &&
    grant.permissionDetails.some(detail=>detail.inherited===true || Boolean(detail.inheritedFrom));
  const boundPermission = (file,recipient) => file.appProperties?.rootAgreementRecipientHash===recipientHash(recipient)
    ? file.appProperties.rootAgreementRecipientPermissionId : null;
  async function rememberRecipientPermission(id,file,permissionId,recipient) {
    if(!permissionId || boundPermission(file,recipient)===permissionId) return;
    const appProperties={...(file.appProperties || {}),rootAgreementRecipientPermissionId:permissionId,
      rootAgreementRecipientHash:recipientHash(recipient)};
    await request(`${DRIVE}/files/${id}?fields=id,appProperties`,json('PATCH',{appProperties}));
    file.appProperties=appProperties;
  }
  async function privateFile(id,recipient=null,permissionId=null,requiredRole=null) {
    const file=await metadata(id);
    if(!file.ownedByMe || file.trashed) throw new Error('Root must own the agreement file/folder.');
    const grants=await permissions(id);
    const owners=grants.filter(p=>p.role==='owner');
    const ownerEmail=file.owners?.length===1 ? file.owners[0].emailAddress?.toLowerCase() : null;
    if(owners.length!==1 || !ownerEmail || owners[0].emailAddress?.toLowerCase()!==ownerEmail)
      throw new Error('Agreement sharing is broader than Root.');
    // Old unbound appProperties may have been populated by the unsafe sole-user fallback.
    const allowed=recipient ? recipientGrant(grants,recipient,permissionId || boundPermission(file,recipient)) : null;
    if(!grants.some(p=>p.role==='owner') || grants.some(p=>p.role!=='owner' && (!allowed || p.id!==allowed.id)))
      throw new Error('Agreement sharing is broader than Root and the intended recipient.');
    if(requiredRole && (!allowed || (requiredRole==='writer' && allowed.role!=='writer')))
      throw new Error('Recipient does not have access to this agreement.');
    return file;
  }
  async function ensurePrivateDraft(id) {
    const file=await metadata(id);
    if(!file.ownedByMe || file.trashed) throw new Error('Root must own the agreement file/folder.');
    const ownerEmail=file.owners?.length===1 ? file.owners[0].emailAddress?.toLowerCase() : null;
    if(!ownerEmail) throw new Error('Agreement sharing is broader than Root.');
    // Remove stale direct shares from partial or legacy draft attempts. Inherited
    // shares cannot be safely removed at the file level; never alter the parent.
    const grants=await permissions(id);
    for(const grant of grants.filter(item=>item.role!=='owner' && !inheritedGrant(item))) {
      if(!grant.id) throw new Error('Agreement sharing is broader than Root.');
      await request(`${DRIVE}/files/${id}/permissions/${grant.id}`,{method:'DELETE'});
    }
    const remaining=await permissions(id);
    const owners=remaining.filter(item=>item.role==='owner');
    if(owners.length!==1 || owners[0].emailAddress?.toLowerCase()!==ownerEmail || remaining.some(item=>item.role!=='owner'))
      throw new Error('Agreement sharing is broader than Root.');
    return file;
  }
  async function folder() {
    const f=await privateFile(config.folderId);
    if(f.mimeType!=='application/vnd.google-apps.folder' || f.name!=='Root Health Introducer Agreements')
      throw new Error('Select the private Root Health Introducer Agreements folder.');
  }
  const document = id => request(`${DOCS}/${id}?includeTabsContent=true`);
  async function findCopy(operationId) {
    const q=`'${config.folderId}' in parents and trashed = false and appProperties has { key='rootAgreementOperation' and value='${operationId}' }`;
    const found=await request(`${DRIVE}/files?q=${encodeURIComponent(q)}&fields=files(id),nextPageToken`);
    if(found.nextPageToken || found.files?.length>1) throw new Error('Multiple operation copies found; Root must reconcile them.');
    return found.files?.[0]?.id;
  }
  async function generate(operation,checkpoint) {
    await folder();
    const values=replacements(operation.payload.terms);
    let id=operation.progress.document_id;
    if(!id && operation.progress.copy_started) {
      id=await findCopy(operation.id);
      if(!id) throw new Error('Copy outcome uncertain. Reconcile Google Drive before retrying; no second copy was created.');
    }
    if(!id) {
      const source=await metadata(MASTER_DOCUMENT_ID);
      if(source.mimeType!=='application/vnd.google-apps.document' || !source.capabilities?.canCopy) throw new Error('Master template cannot be copied.');
      const master=await document(MASTER_DOCUMENT_ID);
      validateTemplate(master,values);
      await checkpoint({copy_started:true,template_revision:master.revisionId || source.version});
      const copy=await request(`${DRIVE}/files/${MASTER_DOCUMENT_ID}/copy?ignoreDefaultVisibility=true&fields=id`,json('POST',{
        name:`Root Health Introducer Agreement - ${operation.payload.terms.introducer_name}`,
        parents:[config.folderId],writersCanShare:false,appProperties:{rootAgreementOperation:operation.id},
      }));
      id=copy.id;
    }
    await checkpoint({document_id:id});
    await ensurePrivateDraft(id);
    if(!operation.progress.merged) {
      const doc=await document(id);
      if(!operation.progress.merge_started) validateTemplate(doc,values);
      await checkpoint({merge_started:true});
      // Literal replacement is safe to repeat after a lost response: existing values contain no tokens.
      await request(`${DOCS}/${id}:batchUpdate`,json('POST',{writeControl:{requiredRevisionId:doc.revisionId},requests:
        Object.entries(values).map(([key,value])=>({replaceAllText:{containsText:{text:`{{${key}}}`,matchCase:true},replaceText:value}}))}));
      validateMerged(await document(id));
      await checkpoint({merged:true});
    }
    await ensurePrivateDraft(id);
    return {document_id:id,document_url:`https://docs.google.com/document/d/${id}/edit`,template_revision:operation.progress.template_revision};
  }
  async function grantRecipientAccess(agreement,recipient,checkpoint=async()=>{},progress={}) {
    await folder();
    const id=agreement.document_id;
    const storedId=progress.recipient_permission_id;
    const storedHash=progress.recipient_email_hash;
    if(storedId && storedHash===recipientHash(recipient) && !progress.recipient_access_revoked) {
      try {
        const grant=await permission(id,storedId);
        if(grant.id!==storedId || !usableRecipientGrant(grant,storedId) ||
          (grant.role==='writer' && grant.type!=='user')) throw new Error('Recipient does not have access to this agreement.');
        const verifiedFile=await privateFile(id,recipient,storedId,grant.role==='writer'?'writer':'access');
        await rememberRecipientPermission(id,verifiedFile,storedId,recipient);
        await checkpoint({recipient_stage:'verified',recipient_access_revoked:false});
        return {permissionId:storedId};
      } catch(error) {
        // An expired, missing or unbound receipt is never adopted. Remove any
        // direct recipient grant before starting a new, confirmed send attempt.
        await ensurePrivateDraft(id);
        await checkpoint({recipient_access_revoked:true});
      }
    }
    await ensurePrivateDraft(id);
    let permissionId=null;
    try {
      await checkpoint({recipient_stage:'create_requested',recipient_create_started:true,recipient_create_diagnostic:null});
      const created=await request(`${DRIVE}/files/${id}/permissions?sendNotificationEmail=false&fields=id`,
        json('POST',{type:'user',role:'writer',emailAddress:recipient}));
      permissionId=typeof created.id==='string' && created.id ? created.id : null;
      await checkpoint({recipient_stage:'create_returned',recipient_create_has_id:Boolean(permissionId),
        recipient_permission_id:permissionId,recipient_email_hash:recipientHash(recipient)});
      if(!permissionId) throw new Error('Recipient does not have access to this agreement.');
      await checkpoint({recipient_stage:'get_requested'});
      const grant=await permission(id,permissionId);
      await checkpoint({recipient_stage:'get_returned',recipient_id_matches:grant.id===permissionId,
        recipient_type:['user','group','domain','anyone'].includes(grant.type)?grant.type:'missing_or_unknown',
        recipient_role:['writer','reader','owner','commenter','organizer','fileOrganizer'].includes(grant.role)?grant.role:'missing_or_unknown'});
      if(grant.id!==permissionId || !usableRecipientGrant(grant,permissionId) ||
        (grant.role==='writer' && grant.type!=='user'))
        throw new Error('Recipient does not have access to this agreement.');
      await checkpoint({recipient_stage:'list_verification'});
      const verifiedFile=await privateFile(id,recipient,permissionId,grant.role==='writer'?'writer':'access');
      await rememberRecipientPermission(id,verifiedFile,permissionId,recipient);
      await checkpoint({recipient_stage:'verified',recipient_access_revoked:false});
      return {permissionId};
    } catch(error) {
      try { await ensurePrivateDraft(id); }
      catch { throw new Error('Recipient access could not be safely revoked. Stop and review the private agreement document permissions.'); }
      await checkpoint({recipient_http_status:Number.isInteger(error.status)?error.status:null,recipient_access_revoked:true,
        ...(permissionDiagnostics.has(error) ? {recipient_create_diagnostic:permissionDiagnostics.get(error)} : {})});
      throw error;
    }
  }
  async function revokeRecipientAccess(agreement) {
    await ensurePrivateDraft(agreement.document_id);
    return true;
  }
  async function verifyPrivateDraft(agreement) {
    await folder();
    await ensurePrivateDraft(agreement.document_id);
    validateMerged(await document(agreement.document_id));
  }
  async function verifyDocument(agreement,recipient) {
    await folder();
    await privateFile(agreement.document_id,recipient,null,'access');
    validateMerged(await document(agreement.document_id));
  }
  async function reviewSnapshot(agreement) {
    await verifyDocument(agreement,agreement.terms_snapshot.contact_email);
    const before=await metadata(agreement.document_id);
    const bytes=await request(`${DRIVE}/files/${agreement.document_id}/export?mimeType=application%2Fpdf`,{},true);
    const after=await metadata(agreement.document_id);
    if(before.version!==after.version)throw new Error('Document changed during export. Review the document and retry.');
    if(bytes.length>10*1024*1024 || !bytes.subarray(0,5).equals(Buffer.from('%PDF-')))throw new Error('Invalid or oversized PDF export.');
    return {pdf_base64:bytes.toString('base64'),pdf_sha256:hash(bytes),source_revision:before.version};
  }
  async function archive(operation,agreement,checkpoint,frozen=null) {
    if(frozen)await folder();else await verifyDocument(agreement,agreement.terms_snapshot.contact_email);
    let pdfId=operation.progress.pdf_id;
    if(!pdfId) {
      const ids=await request(`${DRIVE}/files/generateIds?count=1&space=drive&type=files`);
      pdfId=ids.ids[0];
      await checkpoint({pdf_id:pdfId});
    }
    let saved=null;
    if(operation.progress.pdf_started) {
      try {saved=await privateFile(pdfId);} catch(error) {if(error.status!==404)throw error;}
    }
    if(saved) {
      if(saved.mimeType!=='application/pdf' || saved.appProperties?.rootAgreementOperation!==operation.id) throw new Error('Archive identity mismatch.');
      const bytes=await request(`${DRIVE}/files/${pdfId}?alt=media`,{},true);
      if(hash(bytes)!==operation.progress.pdf_hash) throw new Error('Archive hash mismatch.');
    } else {
      const before=frozen?{version:frozen.sourceRevision}:await metadata(agreement.document_id);
      const bytes=frozen?frozen.bytes:await request(`${DRIVE}/files/${agreement.document_id}/export?mimeType=application%2Fpdf`,{},true);
      const after=frozen?before:await metadata(agreement.document_id);
      if(before.version!==after.version) throw new Error('Document changed during export. Review the returned document and retry.');
      if(bytes.length>10*1024*1024 || !bytes.subarray(0,5).equals(Buffer.from('%PDF-'))) throw new Error('Invalid or oversized PDF export.');
      const sha=hash(bytes);
      if(operation.progress.pdf_hash && (operation.progress.pdf_hash!==sha || operation.progress.source_revision!==before.version))
        throw new Error('Archive source changed after an interrupted upload. Root must reconcile the pending snapshot.');
      await checkpoint({pdf_started:true,pdf_hash:sha,source_revision:before.version});
      const boundary=`root_agreement_${operation.id}`;
      const meta={id:pdfId,name:`Accepted Agreement - ${agreement.terms_snapshot.introducer_name} - v${agreement.version}.pdf`,
        mimeType:'application/pdf',parents:[config.folderId],appProperties:{rootAgreementOperation:operation.id}};
      const body=Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`),bytes,Buffer.from(`\r\n--${boundary}--`)]);
      await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&ignoreDefaultVisibility=true&fields=id',
        {method:'POST',headers:{'Content-Type':`multipart/related; boundary=${boundary}`},body});
      await privateFile(pdfId);
      const readback=await request(`${DRIVE}/files/${pdfId}?alt=media`,{},true);
      if(hash(readback)!==sha) throw new Error('Uploaded PDF hash verification failed.');
    }
    return {pdf_document_id:pdfId,pdf_document_url:`https://drive.google.com/file/d/${pdfId}/view`,pdf_sha256:operation.progress.pdf_hash,
      source_revision:operation.progress.source_revision};
  }
  return {generate,grantRecipientAccess,revokeRecipientAccess,verifyPrivateDraft,archive,verifyDocument,reviewSnapshot};
}
