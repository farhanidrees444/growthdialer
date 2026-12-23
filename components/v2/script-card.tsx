'use client';

import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { fillScript, MAX_SCRIPT, STARTER_SCRIPT } from '@/lib/v2/script-text';

const KEY = 'gd_v2_script';
const read = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };

/** The rep's talk track beside the call. Kept in this browser. */
export function ScriptCard({ name, company }: { name: string | null; company: string | null }) {
  const [script, setScript] = useState(read);
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    const next = (draft ?? '').trim();
    try { localStorage.setItem(KEY, next); } catch { /* it stays for this visit */ }
    setScript(next); setDraft(null);
  };
  if (draft !== null) {
    return (
      <form className="flex flex-col gap-2.5" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label htmlFor="script-draft" className="mute">Write {'{name}'} and {'{company}'} where the lead’s details go.</label>
        <textarea id="script-draft" autoFocus className="field w-full" style={{ minHeight: 230, padding: '12px 14px', lineHeight: 1.55 }} maxLength={MAX_SCRIPT} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <div className="flex gap-2"><button type="submit" className="btn btn-primary">Save script</button><button type="button" className="btn" onClick={() => setDraft(null)}>Cancel</button></div>
      </form>
    );
  }
  if (!script) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="mute m-0">Keep your opening line and questions here. They show on every call with the lead’s name filled in.</p>
        <button type="button" className="btn btn-primary" onClick={() => setDraft(STARTER_SCRIPT)}>Write my script</button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-3">
      <div className="script-text">{fillScript(script, { name, company })}</div>
      <button type="button" className="btn btn-sm" onClick={() => setDraft(script)}><Pencil size={14} aria-hidden="true" />Edit script</button>
    </div>
  );
}
