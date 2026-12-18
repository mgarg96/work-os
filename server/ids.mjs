// Server-side id minting. Match the prototype's loose convention so the
// frontend reducer doesn't have to special-case server-minted ids.
function rand(n = 6) {
  return Math.random().toString(36).slice(2, 2 + n);
}

export function newAppId()           { return `app_${rand(8)}`; }
export function newCvDocId(appId)    { return `doc_cv_${appId}`; }
export function newClDocId(appId)    { return `doc_cl_${appId}`; }
export function newEmailDocId(appId)    { return `doc_email_${appId}`; }
export function newLinkedinDocId(appId) { return `doc_li_${appId}`; }
// Unlike the other doc-id minters, an application can have MANY referral-
// question docs (one per pasted-in question), so this needs a random
// component rather than a deterministic appId-keyed id.
export function newReferralQuestionDocId(appId) { return `doc_rq_${appId}_${rand(6)}`; }
export function newVersionId()       { return `v${Date.now()}`; }
export function newLogId()           { return `log-${Date.now()}-${rand(3)}`; }
export function newCandidateId()     { return `cand_${Date.now().toString(36)}_${rand(4)}`; }
export function newJobId()           { return `job_${Date.now()}_${rand(4)}`; }
