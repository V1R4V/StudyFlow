// What the student sets on a chat (its name, pin, place in the pinned list,
// archived) lives in agentChats/{chatId}. A chat without a document uses the
// defaults: its first message as the name, unpinned, in the recent list.
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../services/firebase';
import { metaDoc } from './chats.js';

const chatsRef = uid => collection(db, 'studyflow_v1', uid, 'agentChats');
const chatRef = (uid, chatId) => doc(db, 'studyflow_v1', uid, 'agentChats', chatId);

export function watchChatMeta(uid, onChange) {
  return onSnapshot(chatsRef(uid),
    snap => onChange(Object.fromEntries(snap.docs.map(d => [d.id, d.data()]))),
    () => onChange({}));
}

export function saveChatMeta(uid, chatId, current, patch) {
  return setDoc(chatRef(uid, chatId), { ...metaDoc(current, patch), updatedAt: serverTimestamp() });
}

// orders: [[chatId, order]] for the pinned chats whose place changed.
export async function saveChatOrder(uid, orders, meta) {
  const batch = writeBatch(db);
  for (const [chatId, order] of orders) batch.set(chatRef(uid, chatId), { ...metaDoc(meta[chatId], { order, pinned: true }), updatedAt: serverTimestamp() });
  await batch.commit();
}

export function deleteChatMeta(uid, chatId) {
  return deleteDoc(chatRef(uid, chatId));
}
