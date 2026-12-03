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
function newJob({ message, timeZone, chatId, model, calendar = '' }) {
  const now = serverTimestamp();
  const picked = requestedModel(model);
  return {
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
  };
}

export async function queueAgentJob(uid, request) {
  const ref = await addDoc(jobsRef(uid), newJob(request));
  return ref.id;
}

// Edit and regenerate: the turn and every later turn in its chat are removed
// and the new message is queued in their place, in one write. Changes already
// applied from the removed turns stay in the app.
export async function replaceTurns(uid, removeIds, request) {
  const batch = writeBatch(db);
  for (const id of removeIds) batch.delete(jobRef(uid, id));
  const ref = doc(jobsRef(uid));
  batch.set(ref, newJob(request));
  await batch.commit();
  return ref.id;
}

// Stop: the worker drops its run and never writes the answer back.
export function cancelAgentJob(uid, jobId) {
  return updateDoc(jobRef(uid, jobId), { status: 'cancelled', updatedAt: serverTimestamp() });
}

export function retryAgentJob(uid, jobId) {
  return updateDoc(jobRef(uid, jobId), { status: 'queued', error: '', updatedAt: serverTimestamp() });
}

// Deletes a whole chat. A request the worker is still answering just loses its
// reply: the worker only writes back to a job that still exists.
export async function deleteAgentChat(uid, jobIds, chatId) {
  const batch = writeBatch(db);
  for (const id of jobIds) batch.delete(jobRef(uid, id));
  if (chatId) batch.delete(doc(db, 'studyflow_v1', uid, 'agentChats', chatId));
  await batch.commit();
}

// One transaction on the job's results. change(results) edits them in place and
// returns what the caller gets back; the job is done once every action in
// allIds has an outcome.
function updateResults(uid, jobId, allIds, change) {
  return runTransaction(db, async tx => {
    const snap = await tx.get(jobRef(uid, jobId));
    const job = snap.data();
    if (!job || job.archived || !['review', 'done'].includes(job.status)) return null;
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

// Records how each claimed change ended, or how an undo went.
// outcomes: { [actionId]: { status, error?, undo? } }; undo is what it takes
// to reverse an applied change (see executor.undo).
export function recordActions(uid, jobId, outcomes, allIds) {
  return updateResults(uid, jobId, allIds, results => {
    for (const [id, { status, error, undo }] of Object.entries(outcomes)) {
      results[id] = { status, ...(error ? { error: String(error).slice(0, 200) } : {}), ...(undo ? { undo } : {}) };
    }
    return true;
  });
}
