// StudyFlow agent worker. Runs on the owner's Mac under launchd, polls the
// owner's agentJobs in Firestore, asks Claude (the owner's own Claude Code
// login) for a proposal and stores it for review on the Agent page.
//
// It only ever touches studyflow_v1/{STUDYFLOW_OWNER_UID}: it reads that
// account's study data and writes only the job and the heartbeat. It never
// writes subjects, sessions, plans or reminders; the owner applies each
// change from the Agent page, under their own Firebase session and rules.
import { FieldValue, Timestamp } from '@google-cloud/firestore';
import { randomUUID } from 'node:crypto';
import { AGENT_LIMITS } from '../src/agent/toolSchemas.js';
import { hardenProposal } from '../src/agent/proposal.js';
import { buildSnapshot, todayIn, SESSION_LOOKBACK_DAYS } from '../src/agent/snapshot.js';
import { subjectKey } from '../src/utils/plan.js';
import { shiftDateStr } from '../src/utils/sessions.js';
import { buildPrompt, historyFromJobs, promptParts } from './prompt.mjs';
import { runClaude } from './claude.mjs';
import { runCodex } from './codex.mjs';
import { checkJob, checkOwnerUid } from './guard.mjs';
import { chatIdOf } from '../src/agent/chats.js';
import { MODEL_CHOICES, WORKER_VERSION, requestedModel } from '../src/agent/model.js';
import { connect } from './firestore.mjs';
import { workerProblem } from './guard.mjs';
import { readCanvasPlanner } from './canvas.mjs';
import { canvasForAgent, readCalendarContext } from '../src/agent/sources.js';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const VERSION = WORKER_VERSION;
const POLL_MS = 30_000;
const LEASE_MS = 240_000;

const uid = checkOwnerUid(process.env.STUDYFLOW_OWNER_UID);
const account = process.env.STUDYFLOW_GOOGLE_ACCOUNT;
const projectId = process.env.STUDYFLOW_PROJECT_ID;
if (!account || !projectId) throw new Error('Set STUDYFLOW_GOOGLE_ACCOUNT and STUDYFLOW_PROJECT_ID.');

// Firestore access uses the owner's gcloud login (see firestore.mjs).
const db = connect({ account, projectId });
const root = db.collection('studyflow_v1').doc(uid);
const jobs = root.collection('agentJobs');
const status = root.collection('agentStatus').doc('mac');
const stamp = () => FieldValue.serverTimestamp();

let busy = false;
let state = 'ready';
let problem = '';
const startedAt = Timestamp.now();
// The page reads this every time it opens: updatedAt older than 2 minutes
// shows "Mac offline", and message explains an error state.
const heartbeat = () => status.set({
  state,
  message: state === 'busy' ? 'Working on a request.' : state === 'error' ? problem : 'Ready.',
  version: VERSION,
  startedAt,
  updatedAt: stamp(),
});

const docs = snapshot => snapshot.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The step the Agent page shows while it waits (keys from src/agent/jobStatus.js).
// A job deleted or stopped meanwhile just ignores it.
const setStage = (ref, stage, note = '') => ref.update({ stage, stageNote: note.slice(0, 160) }).catch(() => {});

async function propose(ref, jobId, signal) {
  const stopped = () => { if (signal?.aborted) throw new Error('Stopped.'); };
  const job = (await ref.get()).data();
  const { message, timeZone } = checkJob(job);
  const { today } = todayIn(timeZone);
  await setStage(ref, 'reading');
  const [subjects, planEntries, sessions, reminders, recent] = await Promise.all([
    root.collection('subjects').get().then(docs),
    root.collection('planEntries').get().then(docs),
    root.collection('sessions').where('date', '>=', shiftDateStr(today, -SESSION_LOOKBACK_DAYS)).get().then(docs),
    root.collection('reminders').where('done', '==', false).get().then(docs),
    // Newest across all chats; history keeps only this chat's, so look wider than one chat holds.
    jobs.orderBy('createdAt', 'desc').limit(60).get(),
  ]);
  const subjectIds = subjects.map(subjectKey);
  const names = new Map(subjects.map(s => [subjectKey(s), String(s.name || '').slice(0, AGENT_LIMITS.SUBJECT_NAME_MAX)]));
  const subjectName = id => names.get(id) || 'a subject';
  const history = historyFromJobs(recent.docs.map(d => ({ id: d.id, data: d.data() })), jobId, { subjectIds, subjectName, today, chatId: chatIdOf(job) });
  const snapshot = buildSnapshot({ subjects, sessions, planEntries, reminders, today, timeZone });
  await setStage(ref, 'reading', `${plural(subjects.length, 'subject')}, ${plural(reminders.length, 'open reminder')}, ${plural(sessions.length, 'recent session')}`);
  stopped();
  const settings = (await root.get()).data();
  if (settings?.agentCanvasEnabled === true) {
    await setStage(ref, 'canvas');
    const token = await readFile(join(homedir(), '.config', 'studyflow', 'canvas-token'), 'utf8').catch(() => '');
    if (!token.trim()) throw new Error('Canvas is enabled, but its access token is missing on your Mac. Open Settings for setup.');
    const planner = await readCanvasPlanner({ token: token.trim(), today });
    snapshot.canvas = { items: canvasForAgent(planner.items, reminders, timeZone), truncated: planner.truncated };
    const fresh = snapshot.canvas.items.filter(item => !item.in_reminders).length;
    await setStage(ref, 'canvas', `${plural(planner.items.length, 'assignment')} due, ${fresh} not on your reminders`);
  }
  // Calendar events the page attached (only while Calendar is connected in that tab).
  const calendar = readCalendarContext(job.context?.calendar);
  if (calendar) {
    snapshot.calendar = calendar;
    await setStage(ref, 'calendar', `${plural(calendar.events.length, 'event')} in the next two weeks`);
  }
  stopped();
  // The model the student picked on the page, if it is one we offer; else the worker's default.
  const picked = requestedModel(job.model) || undefined;
  const prompt = buildPrompt({ message, history, snapshot });
  const label = MODEL_CHOICES.find(choice => choice.id && choice.id === picked)?.label.replace('Codex · ', '');
  await setStage(ref, 'thinking', `${label ? `With ${label}` : 'With your default model'}${history.length ? `, ${plural(history.length, 'earlier turn')} in mind` : ''}`);
  const { proposal: raw, model, usage } = picked?.startsWith('gpt-')
    ? await runCodex(prompt, { model: picked, signal })
    : await runClaude(prompt, { model: picked, signal });
  stopped();
  await setStage(ref, 'checking');
  // Claude's answer is untrusted: narrow it to changes the app accepts.
  const draft = hardenProposal(raw, { subjectIds, today });
  if (!draft.reply && draft.actions.length === 0) throw new Error('The model returned an empty answer. Try again.');
  const draftJson = JSON.stringify(draft);
  if (draftJson.length > AGENT_LIMITS.MAX_DRAFT_CHARS) throw new Error('The answer was too long. Ask for less at once.');
  return { draftJson, count: draft.actions.length, dropped: draft.dropped, model, usage: usage && { ...usage, parts: promptParts(prompt) } };
}

let again = false;
async function poll() {
  if (busy) { again = true; return; }
  busy = true;
  try {
    state = 'ready';
    await heartbeat();
    const waiting = await jobs.where('status', 'in', ['queued', 'processing']).get();
    for (const doc of waiting.docs) {
      const claim = randomUUID();
      const claimed = await db.runTransaction(async tx => {
        const job = (await tx.get(doc.ref)).data();
        if (!job || job.archived || !['queued', 'processing'].includes(job.status)) return false;
        if (job.leaseUntil && job.leaseUntil.toMillis() > Date.now()) return false;
        tx.update(doc.ref, { status: 'processing', workerId: claim, leaseUntil: Timestamp.fromMillis(Date.now() + LEASE_MS), updatedAt: stamp() });
        return true;
      });
      if (!claimed) continue;
      state = 'busy';
      await heartbeat();
      // Stop on the page (status cancelled) or deleting the chat ends the run at once.
      const abort = new AbortController();
      const unwatch = doc.ref.onSnapshot(snap => {
        const job = snap.data();
        if (!job || job.status !== 'processing' || job.workerId !== claim) abort.abort();
      }, () => {});
      const started = Date.now();
      try {
        const { draftJson, count, dropped, model, usage } = await propose(doc.ref, doc.id, abort.signal);
        const spent = { ...(usage || {}), durationMs: Date.now() - started };
        await db.runTransaction(async tx => {
          const job = (await tx.get(doc.ref)).data();
          if (job?.workerId === claim && job.status === 'processing' && !job.archived) {
            tx.update(doc.ref, { status: 'review', draftJson, model, usage: spent, error: '', workerId: '', leaseUntil: null, updatedAt: stamp() });
          }
        });
        console.log(`${new Date().toISOString()} job ${doc.id}: proposed ${count} change(s), dropped ${dropped}`);
      } catch (error) {
        if (abort.signal.aborted) {
          console.log(`${new Date().toISOString()} job ${doc.id}: stopped from the page`);
          unwatch();
          state = 'ready';
          await heartbeat();
          continue;
        }
        const message = error instanceof Error ? error.message.slice(0, 500) : 'The request failed. Try again.';
        await db.runTransaction(async tx => {
          const job = (await tx.get(doc.ref)).data();
          if (job?.workerId === claim && job.status === 'processing' && !job.archived) {
            tx.update(doc.ref, { status: 'error', error: message, workerId: '', leaseUntil: null, updatedAt: stamp() });
          }
        });
        console.error(`${new Date().toISOString()} job ${doc.id}: ${message}`);
      }
      unwatch();
      state = 'ready';
      await heartbeat();
    }
  } catch (error) {
    state = 'error';
    problem = workerProblem(error);
    // Only the message: an exec error's stdout could hold a token.
    const cause = error instanceof Error ? error.message.replace(/\s+/g, ' ').slice(0, 300) : String(error);
    console.error(`${new Date().toISOString()} Worker problem: ${problem} (${cause})`);
    await heartbeat().catch(() => {});
  } finally {
    busy = false;
    if (again) { again = false; void poll(); }
  }
}

console.log(`${new Date().toISOString()} StudyFlow agent worker ${VERSION} started.`);
await poll();
setInterval(poll, POLL_MS);
// A new request starts at once instead of waiting for the next poll. The
// interval stays as the fallback (lapsed leases, a dropped listener).
jobs.where('status', 'in', ['queued', 'processing']).onSnapshot(
  () => void poll(),
  error => console.error(`${new Date().toISOString()} Listener error: ${String(error?.message ?? error).replace(/\s+/g, ' ').slice(0, 200)}`),
);
setInterval(() => { if (busy) void heartbeat().catch(() => {}); }, POLL_MS);
