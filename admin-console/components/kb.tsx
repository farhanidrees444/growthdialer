'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FolderPlus, Loader2, Pencil, Save, Sparkles, Trash2 } from 'lucide-react';
import { Markdown } from '@/components/markdown';
import { btn, inputCls } from '@/components/ui';
import { toast, useAction } from '@/components/kit';
import { createKbFolder, createSectionNote, deleteKbDoc, deleteKbFolder, renameKbFolder, saveKbDoc } from '@/lib/data/actions';
import type { SectionFolderSlug } from '@/lib/logic/sections';
import { cn } from '@/lib/cn';

const chip = cn(btn.base, btn.secondary, btn.sm);

export function NewFolderForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const { pending, run } = useAction();
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createKbFolder(name), 'Folder created', (res) => {
          setName('');
          if (res.id) router.push(`/knowledge?folder=${res.id}`);
        });
      }}
    >
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="New folder"
        aria-label="New folder name"
        maxLength={120}
        className={cn(inputCls, 'h-8 text-[12.5px]')}
      />
      <button type="submit" className={chip} disabled={pending || !name.trim()} aria-label="Create folder">
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <FolderPlus className="h-3.5 w-3.5" aria-hidden />}
      </button>
    </form>
  );
}

export function FolderActions({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className={chip}
        disabled={pending}
        onClick={() => {
          const next = window.prompt('Rename folder', name);
          if (!next || next.trim() === name) return;
          run(() => renameKbFolder(id, next), 'Renamed');
        }}
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden /> Rename
      </button>
      <button
        type="button"
        className={cn(chip, 'hover:text-bad')}
        disabled={pending}
        onClick={() => {
          if (!window.confirm(`Delete folder “${name}”? Its documents are kept and move to Unfiled.`)) return;
          run(() => deleteKbFolder(id), 'Folder deleted', () => router.push('/knowledge'));
        }}
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
      </button>
    </div>
  );
}

/** Create / edit a document with write + preview. `section` saves into a fixed section folder. */
export function KbEditor({
  doc,
  folders,
  defaultFolderId,
  section,
  afterSaveHref,
}: {
  doc?: { id: string; title: string; folder_id: string | null; body_md: string } | null;
  folders: { id: string; name: string }[];
  defaultFolderId?: string | null;
  section?: SectionFolderSlug;
  afterSaveHref?: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(doc?.title ?? '');
  const [folderId, setFolderId] = useState<string>(doc?.folder_id ?? defaultFolderId ?? '');
  const [body, setBody] = useState(doc?.body_md ?? '');
  const [mode, setMode] = useState<'write' | 'split' | 'preview'>('split');
  const { pending, run } = useAction();
  const dirty = !doc || title !== doc.title || body !== doc.body_md || (folderId || null) !== doc.folder_id;

  const save = () =>
    run(
      () =>
        section && !doc
          ? createSectionNote(section, title, body)
          : saveKbDoc({ id: doc?.id ?? null, title, folderId: folderId || null, bodyMd: body }),
      'Saved',
      (res) => {
        if (afterSaveHref) router.push(afterSaveHref);
        else if (!doc && res.id) router.replace(`/knowledge/${res.id}`);
      },
    );

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return toast.error('Add a title.');
        save();
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          if (!pending && title.trim()) save();
        }
      }}
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title, e.g. Pricing facts"
          aria-label="Title"
          required
          maxLength={200}
          className={cn(inputCls, 'h-10 flex-1 font-display text-[16px] font-semibold')}
        />
        {!section && (
          <select value={folderId} onChange={(e) => setFolderId(e.target.value)} aria-label="Folder" className={cn(inputCls, 'h-10 w-auto sm:w-56')}>
            <option value="">Unfiled</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="overflow-hidden rounded-lg border border-line bg-panel">
        <div className="flex items-center justify-between gap-2 border-b border-line px-2 py-1.5">
          <div role="tablist" aria-label="Editor mode" className="inline-flex gap-0.5 rounded-md bg-sunken p-0.5">
            {(['write', 'split', 'preview'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={cn('rounded-[5px] px-2.5 py-1 text-[12px] capitalize', mode === m ? 'bg-raised text-fg' : 'text-subtle hover:text-muted')}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden font-mono text-[10.5px] text-subtle sm:inline">Markdown · ⌘S saves</span>
            <button type="submit" disabled={pending || !dirty || !title.trim()} className={cn(btn.base, btn.primary, btn.sm)}>
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Save className="h-3.5 w-3.5" aria-hidden />}
              Save
            </button>
          </div>
        </div>
        <div className={cn('grid min-h-[420px]', mode === 'split' && 'lg:grid-cols-2')}>
          {mode !== 'preview' && (
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              aria-label="Document body (Markdown)"
              placeholder={'## Heading\n- [ ] A task\n- A bullet with **bold** and a [link](https://…)'}
              spellCheck
              className={cn(
                'min-h-[420px] w-full resize-y bg-transparent p-4 font-mono text-[13px] leading-relaxed text-fg placeholder:text-subtle outline-none',
                mode === 'split' && 'lg:border-r lg:border-line',
              )}
            />
          )}
          {mode !== 'write' && (
            <div className="min-w-0 overflow-y-auto p-4">
              {body.trim() ? <Markdown source={body} /> : <p className="text-[13px] text-subtle">Nothing to preview yet.</p>}
            </div>
          )}
        </div>
      </div>
    </form>
  );
}

export function DeleteDocButton({ id, title, backHref = '/knowledge' }: { id: string; title: string; backHref?: string }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <button
      type="button"
      className={cn(chip, 'hover:text-bad')}
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Delete “${title}”? This cannot be undone.`)) return;
        run(() => deleteKbDoc(id), 'Deleted', () => router.push(backHref));
      }}
    >
      <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
    </button>
  );
}

/** One click: save the suggested starter checklist into a section folder. */
export function StartChecklistButton({ section, title, body }: { section: SectionFolderSlug; title: string; body: string }) {
  const { pending, run } = useAction();
  return (
    <button type="button" className={cn(btn.base, btn.primary)} disabled={pending} onClick={() => run(() => createSectionNote(section, title, body), 'Checklist added')}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
      Start with “{title}”
    </button>
  );
}
