'use client';

import { useState } from 'react';
import { MessageCircleReply, Pencil, X } from 'lucide-react';
import { MAX_ANSWER, OBJECTIONS, type ObjectionKey } from '@/lib/v2/objections';
import { fillScript } from '@/lib/v2/script-text';

const KEY = 'gd_v2_answers';
type Own = Partial<Record<ObjectionKey, string>>;
const read = (): Own => { try { const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? (v as Own) : {}; } catch { return {}; } };

/** The user's own answers, over the ones we start with. Kept in this browser, like the script. */
export function useAnswers() {
  const [own, setOwn] = useState<Own>(read);
  const answer = (key: ObjectionKey) => (typeof own[key] === 'string' && own[key]!.trim() ? own[key]! : OBJECTIONS.find((o) => o.key === key)!.answer);
  const save = (key: ObjectionKey, text: string) => {
    const next = { ...own, [key]: text.trim() };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* it stays for this visit */ }
    setOwn(next);
  };
  return { answer, save };
}
export type Answers = ReturnType<typeof useAnswers>;

/** Shown by itself when they push back during the call. */
export function AnswerNow({ of, answers, name, company, onClose }: { of: ObjectionKey; answers: Answers; name: string | null; company: string | null; onClose: () => void }) {
  return (
    <div className="answer-now bleed" role="status">
      <MessageCircleReply size={20} aria-hidden="true" />
      <div><small>They said: {OBJECTIONS.find((o) => o.key === of)!.label.toLowerCase()}</small><p>{fillScript(answers.answer(of), { name, company })}</p></div>
      <button type="button" className="btn btn-icon btn-ghost" aria-label="Close this answer" title="Close" onClick={onClose}><X size={16} aria-hidden="true" /></button>
    </div>
  );
}

/** Every answer, one press away. Works without live words. */
export function AnswerList({ answers, name, company }: { answers: Answers; name: string | null; company: string | null }) {
  const [open, setOpen] = useState<ObjectionKey | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="answers">
      <h2 className="h15">If they say</h2>
      <div className="answer-keys">{OBJECTIONS.map((o) => <button key={o.key} type="button" className="btn btn-sm" aria-pressed={open === o.key} onClick={() => { setDraft(null); setOpen(open === o.key ? null : o.key); }}>{o.label}</button>)}</div>
      {open && (draft === null ? (
        <div className="answer-open"><p>{fillScript(answers.answer(open), { name, company })}</p><button type="button" className="btn btn-sm" onClick={() => setDraft(answers.answer(open))}><Pencil size={14} aria-hidden="true" />Edit answer</button></div>
      ) : (
        <form className="answer-open" onSubmit={(e) => { e.preventDefault(); answers.save(open, draft); setDraft(null); }}>
          <label htmlFor="answer-draft" className="mute">Your answer. {'{name}'} and {'{company}'} fill themselves in.</label>
          <textarea id="answer-draft" autoFocus className="field" rows={4} maxLength={MAX_ANSWER} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex gap-2"><button type="submit" className="btn btn-sm btn-primary">Save answer</button><button type="button" className="btn btn-sm" onClick={() => setDraft(null)}>Cancel</button></div>
        </form>
      ))}
    </div>
  );
}
