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
export async function queueAgentJob(uid, { message, timeZone, chatId, model }) {
  const now = serverTimestamp();
  const picked = requestedModel(model);
  const ref = await addDoc(jobsRef(uid), {
    chatId,
    ...(picked ? { model: picked } : {}),
    status: 'queued',
    message: message.slice(0, AGENT_LIMITS.MAX_USER_TEXT_CHARS),
    context: { timeZone: String(timeZone || 'UTC').slice(0, 64) },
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

// Claims one proposed change before it runs. Returns false if it was already
// claimed or decided (another tab, or a double click), so it never runs twice.
export async function claimAction(uid, jobId, actionId) {
  return runTransaction(db, async tx => {
    const snap = await tx.get(jobRef(uid, jobId));
    const job = snap.data();
    if (!job || job.archived || job.status !== 'review') return false;
    const results = parseResults(job.resultsJson);
    if (results[actionId]) return false;
    results[actionId] = { status: 'applying' };
    tx.update(snap.ref, { resultsJson: JSON.stringify(results), updatedAt: serverTimestamp() });
    return true;
  });
}

// Records how a change ended. allIds: every action in the proposal, so the
// job is marked done once each has an outcome.
export async function recordAction(uid, jobId, actionId, outcome, allIds) {
  return runTransaction(db, async tx => {
    const snap = await tx.get(jobRef(uid, jobId));
    const job = snap.data();
    if (!job || job.archived || job.status !== 'review') return false;
    const results = parseResults(job.resultsJson);
    if (outcome.status === 'skipped' && results[actionId]) return false;
    results[actionId] = outcome.error ? { status: outcome.status, error: String(outcome.error).slice(0, 200) } : { status: outcome.status };
    const finished = allIds.every(id => results[id] && results[id].status !== 'applying');
    tx.update(snap.ref, {
      resultsJson: JSON.stringify(results),
      status: finished ? 'done' : 'review',
      updatedAt: serverTimestamp(),
    });
    return true;
  });
}
