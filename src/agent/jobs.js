// Browser side of the agent queue in Firestore. Every path is built from the
// signed-in user's own uid, and firestore.rules decide every read and write.
import {
  addDoc, collection, doc, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, updateDoc, writeBatch,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { AGENT_LIMITS } from './toolSchemas';
import { parseResults } from './proposal';
import { requestedModel } from './model';

// The newest requests across all chats. Chats are built from these, so this is
// also how far back the history list reaches.
export const JOBS_SHOWN = 100;
// The worker checks in every 30 seconds; after this long it counts as off.
export const OFFLINE_AFTER_MS = 2 * 60 * 1000;

const jobsRef = uid => collection(db, 'studyflow_v1', uid, 'agentJobs');
const jobRef = (uid, jobId) => doc(db, 'studyflow_v1', uid, 'agentJobs', jobId);

export function watchAgentStatus(uid, onChange) {
  return onSnapshot(doc(db, 'studyflow_v1', uid, 'agentStatus', 'mac'),
    snap => onChange(snap.exists() ? snap.data() : null),
    () => onChange(null));
}

// Newest first, archived jobs left out.
export function watchAgentJobs(uid, onChange, onError) {
  const q = query(jobsRef(uid), orderBy('createdAt', 'desc'), limit(JOBS_SHOWN));
  return onSnapshot(q,
    snap => onChange(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(job => !job.archived)),
    err => onError?.(err));
}

// model: the alias picked on the page ('' or left out = the worker's default).
// Until the worker answers, a job's model field holds that pick; the worker
// then replaces it with the id of the model that answered.
// calendar: the JSON from calendarContext(), or '' when Calendar isn't connected.
export async function queueAgentJob(uid, { message, timeZone, chatId, model, calendar = '' }) {
  const now = serverTimestamp();
  const picked = requestedModel(model);
  const ref = await addDoc(jobsRef(uid), {
    chatId,
    ...(picked ? { model: picked } : {}),
    status: 'queued',
    message: message.slice(0, AGENT_LIMITS.MAX_USER_TEXT_CHARS),
    context: { timeZone: String(timeZone || 'UTC').slice(0, 64), ...(calendar ? { calendar } : {}) },
    draftJson: '',
    resultsJson: '',
    error: '',
    workerId: '',
    leaseUntil: null,
    archived: false,
    createdAt: now,
    updatedAt: now,
  });
  return ref.id;
}

export function retryAgentJob(uid, jobId) {
  return updateDoc(jobRef(uid, jobId), { status: 'queued', error: '', updatedAt: serverTimestamp() });
}

// Deletes a whole chat. A request the worker is still answering just loses its
// reply: the worker only writes back to a job that still exists.
export async function deleteAgentChat(uid, jobIds) {
  const batch = writeBatch(db);
  for (const id of jobIds) batch.delete(jobRef(uid, id));
  await batch.commit();
}

// One transaction on the job's results. change(results) edits them in place and
// returns what the caller gets back; the job is done once every action in
// allIds has an outcome.
function updateResults(uid, jobId, allIds, change) {
  return runTransaction(db, async tx => {
    const snap = await tx.get(jobRef(uid, jobId));
    const job = snap.data();
    if (!job || job.archived || job.status !== 'review') return null;
    const results = parseResults(job.resultsJson);
    const out = change(results);
    const finished = allIds.every(id => results[id] && results[id].status !== 'applying');
    tx.update(snap.ref, { resultsJson: JSON.stringify(results), status: finished ? 'done' : 'review', updatedAt: serverTimestamp() });
    return out;
  });
}

// Claims the changes to run and skips the ones left out, in one write. Returns
// the ids this tab now owns: one already claimed or decided (another tab, an
// earlier click) is left out, so a change never runs twice.
export async function claimActions(uid, jobId, runIds, skipIds, allIds) {
  const claimed = await updateResults(uid, jobId, allIds, results => {
    const mine = runIds.filter(id => !results[id]);
    for (const id of mine) results[id] = { status: 'applying' };
    for (const id of skipIds) if (!results[id]) results[id] = { status: 'skipped' };
    return mine;
  });
  return claimed || [];
}

// Records how each claimed change ended. outcomes: { [actionId]: { status, error? } }.
export function recordActions(uid, jobId, outcomes, allIds) {
  return updateResults(uid, jobId, allIds, results => {
    for (const [id, { status, error }] of Object.entries(outcomes)) {
      results[id] = error ? { status, error: String(error).slice(0, 200) } : { status };
    }
    return true;
  });
}
