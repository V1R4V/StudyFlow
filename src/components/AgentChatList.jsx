import { useEffect, useRef, useState } from 'react';
import { Button, Form } from 'react-bootstrap';
import { relativeTime } from '../agent/chats';
import {
  IconArchive, IconArrowDown, IconArrowUp, IconGrip, IconMore, IconPencil, IconPin, IconPlus, IconTrash, IconUndo,
} from './ReminderIcons';

// The Agent page's chat list: pinned chats in the student's order (drag, or
// Move up/down in the menu), recent chats newest first, archived ones tucked
// away at the bottom. Every change is saved by the page through the callbacks.
export default function AgentChatList({
  pinned, recent, archived, activeId, now, loaded, busy, query, onQuery,
  onOpen, onNew, onRename, onPin, onMove, onArchive, onDelete,
}) {
  const [menuId, setMenuId] = useState(null);
  const [menuUp, setMenuUp] = useState(false); // opens upward near the bottom of the list
  const [renamingId, setRenamingId] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const [drag, setDrag] = useState(null); // { id, over: index in pinned }
  const total = pinned.length + recent.length + archived.length;

  // A menu closes on a click outside it or Escape.
  useEffect(() => {
    if (!menuId) return undefined;
    const close = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !e.target.closest?.('.sf-chat-menu, .sf-chat-more')) setMenuId(null); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [menuId]);

  const act = fn => () => { setMenuId(null); fn(); };

  // Dropping above or below the hovered pinned row.
  function overRow(e, index) {
    if (!drag) return;
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const over = e.clientY < box.top + box.height / 2 ? index : index + 1;
    if (over !== drag.over) setDrag({ ...drag, over });
  }
  function drop(e) {
    e.preventDefault();
    e.stopPropagation(); // a row's drop would otherwise reach the list's too
    if (drag && drag.over != null) {
      const from = pinned.findIndex(chat => chat.id === drag.id);
      // Indexes past the dragged row shift up by one once it leaves its place.
      onMove(drag.id, from >= 0 && drag.over > from ? drag.over - 1 : drag.over);
    }
    setDrag(null);
  }

  const row = (chat, section, index) => {
    const active = chat.id === activeId;
    const isPinned = section === 'pinned';
    if (confirmId === chat.id) {
      return (
        <li key={chat.id} className="sf-chat-row is-confirm">
          <div className="sf-agent-confirm" role="alert">
            <span>Delete “{chat.title}” and its replies?</span>
            <span className="sf-agent-confirm-actions">
              <Button size="sm" variant="link" className="sf-linkbtn" onClick={() => setConfirmId(null)}>Cancel</Button>
              <Button size="sm" variant="danger" disabled={busy} onClick={() => { setConfirmId(null); onDelete(chat); }}>Delete</Button>
            </span>
          </div>
        </li>
      );
    }
    return (
      <li key={chat.id}
        className={`sf-chat-row${active ? ' is-active' : ''}${drag?.id === chat.id ? ' is-dragging' : ''}${isPinned && drag && drag.over === index ? ' drop-before' : ''}${isPinned && drag && drag.over === index + 1 && index === pinned.length - 1 ? ' drop-after' : ''}`}
        draggable={section !== 'archived' && renamingId !== chat.id}
        onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', chat.id); setDrag({ id: chat.id, over: null }); }}
        onDragEnd={() => setDrag(null)}
        onDragOver={isPinned ? e => overRow(e, index) : undefined}
        onDrop={isPinned ? drop : undefined}>
        {isPinned && <span className="sf-chat-grip" aria-hidden="true"><IconGrip size={14} /></span>}
        {renamingId === chat.id ? (
          <RenameField chat={chat} onDone={title => { setRenamingId(null); if (title !== null) onRename(chat, title); }} />
        ) : (
          <button type="button" className="sf-chat-open" onClick={() => onOpen(chat.id)} aria-current={active ? 'true' : undefined}
            onDoubleClick={() => setRenamingId(chat.id)}>
            <span className="sf-chat-title">{chat.title}</span>
            <span className="sf-chat-meta">{relativeTime(chat.updatedAt, now)} · {chat.jobs.length === 1 ? '1 message' : `${chat.jobs.length} messages`}</span>
          </button>
        )}
        {renamingId !== chat.id && (
          <button type="button" className={`sf-chat-more${menuId === chat.id ? ' is-open' : ''}`} aria-haspopup="menu" aria-expanded={menuId === chat.id}
            aria-label={`Options for ${chat.title}`} onClick={e => {
              const list = e.currentTarget.closest('.sf-chat-sections')?.getBoundingClientRect();
              setMenuUp(Boolean(list) && e.currentTarget.getBoundingClientRect().bottom + 230 > list.bottom);
              setMenuId(menuId === chat.id ? null : chat.id);
            }}>
            <IconMore size={16} />
          </button>
        )}
        {menuId === chat.id && (
          <div className={`sf-chat-menu${menuUp ? ' is-up' : ''}`} role="menu" aria-label={`Options for ${chat.title}`}>
            <button type="button" role="menuitem" onClick={act(() => setRenamingId(chat.id))}><IconPencil size={15} />Rename</button>
            {section !== 'archived' && (
              <button type="button" role="menuitem" onClick={act(() => onPin(chat, !isPinned))}><IconPin size={15} />{isPinned ? 'Unpin' : 'Pin to top'}</button>
            )}
            {isPinned && index > 0 && (
              <button type="button" role="menuitem" onClick={act(() => onMove(chat.id, index - 1))}><IconArrowUp size={15} />Move up</button>
            )}
            {isPinned && index < pinned.length - 1 && (
              <button type="button" role="menuitem" onClick={act(() => onMove(chat.id, index + 1))}><IconArrowDown size={15} />Move down</button>
            )}
            <button type="button" role="menuitem" onClick={act(() => onArchive(chat, section !== 'archived'))}>
              {section === 'archived' ? <><IconUndo size={15} />Restore</> : <><IconArchive size={15} />Archive</>}
            </button>
            <hr />
            <button type="button" role="menuitem" className="is-danger" onClick={act(() => setConfirmId(chat.id))}><IconTrash size={15} />Delete</button>
          </div>
        )}
      </li>
    );
  };

  const searching = query.trim().length > 0;
  return (
    <>
      <div className="sf-history-top">
        <Button variant="outline-secondary" size="sm" className="sf-agent-new" onClick={onNew}>
          <IconPlus size={15} />New chat
        </Button>
        {total > 5 && (
          <Form.Control type="search" size="sm" className="sf-agent-search" placeholder="Search chats" value={query}
            onChange={e => onQuery(e.target.value)} aria-label="Search chats" />
        )}
      </div>
      <div className="sf-chat-sections">
        {(pinned.length > 0 || (drag && !searching)) && (
          <section aria-label="Pinned chats">
            <h2 className="sf-chat-heading">Pinned</h2>
            <ul className={`sf-chat-list is-pinned${drag ? ' is-target' : ''}`}
              onDragOver={e => { if (drag && !pinned.length) { e.preventDefault(); if (drag.over !== 0) setDrag({ ...drag, over: 0 }); } }}
              onDrop={drop}>
              {pinned.map((chat, i) => row(chat, 'pinned', i))}
              {!pinned.length && <li className="sf-chat-drophint">Drop here to pin</li>}
            </ul>
          </section>
        )}
        <section aria-label="Recent chats">
          {pinned.length > 0 && <h2 className="sf-chat-heading">Recent</h2>}
          <ul className="sf-chat-list">
            {recent.map((chat, i) => row(chat, 'recent', i))}
            {!loaded && [0, 1, 2].map(n => (
              <li key={n} className="sf-skeleton-row" aria-hidden="true">
                <span className="sf-skeleton-line is-w2" />
                <span className="sf-skeleton-line is-w3" />
              </li>
            ))}
            {loaded && !recent.length && !pinned.length && (
              <li className="sf-agent-chatempty">{searching ? 'No chats match.' : 'No chats yet. Your conversations will show up here.'}</li>
            )}
          </ul>
        </section>
        {archived.length > 0 && (
          <section aria-label="Archived chats" className="sf-chat-archived">
            <button type="button" className="sf-chat-heading is-toggle" aria-expanded={showArchived} onClick={() => setShowArchived(v => !v)}>
              Archived <span>{archived.length}</span>
            </button>
            {showArchived && <ul className="sf-chat-list">{archived.map((chat, i) => row(chat, 'archived', i))}</ul>}
          </section>
        )}
      </div>
    </>
  );
}

// Enter or leaving the field saves; Escape cancels; an empty name goes back
// to the first message.
function RenameField({ chat, onDone }) {
  const [value, setValue] = useState(chat.title);
  const done = useRef(false);
  const finish = title => { if (!done.current) { done.current = true; onDone(title); } };
  return (
    <input className="sf-chat-rename" value={value} maxLength={80} autoFocus aria-label="Chat name"
      onChange={e => setValue(e.target.value)} onFocus={e => e.target.select()}
      onBlur={() => finish(value.trim() === chat.title ? null : value)}
      onKeyDown={e => {
        if (e.key === 'Enter') { e.preventDefault(); finish(value.trim() === chat.title ? null : value); }
        if (e.key === 'Escape') { e.preventDefault(); finish(null); }
      }} />
  );
}
