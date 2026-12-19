'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Eye, FolderPlus, Loader2, Pencil, Save, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Markdown } from '@/components/admin/markdown';
import { pillBtn } from '@/components/admin/reminder-controls';
import { createKbFolder, createSectionNote, deleteKbDoc, deleteKbFolder, renameKbFolder, saveKbDoc } from '@/app/(admin)/admin/actions';
import type { SectionFolderSlug } from '@/lib/admin/sections';
import { cn } from '@/lib/utils';

export function NewFolderForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [pending, start] = useTransition();
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await createKbFolder(name);
          if (!res.ok) return void toast.error(res.error);
          setName('');
          router.push(`/admin/knowledge?folder=${res.id}`);
          router.refresh();
        });
      }}
    >
      <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New folder" aria-label="New folder name" className="h-7 text-[12.5px]" maxLength={120} />
      <button type="submit" className={pillBtn} disabled={pending || !name.trim()} aria-label="Create folder">
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <FolderPlus className="h-3.5 w-3.5" aria-hidden />}
      </button>
    </form>
  );
}

export function FolderActions({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className={pillBtn}
        disabled={pending}
        onClick={() => {
          const next = window.prompt('Rename folder', name);
          if (!next || next.trim() === name) return;
          start(async () => {
            const res = await renameKbFolder(id, next);
            if (!res.ok) return void toast.error(res.error);
            router.refresh();
          });
        }}
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden /> Rename
      </button>
      <button
        type="button"
        className={cn(pillBtn, 'hover:text-gd-danger')}
        disabled={pending}
        onClick={() => {
          if (!window.confirm(`Delete folder “${name}”? Its documents are kept and move to Unfiled.`)) return;
          start(async () => {
            const res = await deleteKbFolder(id);
            if (!res.ok) return void toast.error(res.error);
            router.push('/admin/knowledge');
            router.refresh();
          });
        }}
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete folder
      </button>
    </div>
  );
}

/** Create / edit a KB document with a live preview. */
export function KbEditor({
  doc,
  folders,
  defaultFolderId,
  backHref = '/admin/knowledge',
}: {
  doc?: { id: string; title: string; folder_id: string | null; body_md: string } | null;
  folders: { id: string; name: string }[];
  defaultFolderId?: string | null;
  backHref?: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(doc?.title ?? '');
  const [folderId, setFolderId] = useState<string>(doc?.folder_id ?? defaultFolderId ?? '');
  const [body, setBody] = useState(doc?.body_md ?? '');
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const [pending, start] = useTransition();
  const dirty = !doc || title !== doc.title || body !== doc.body_md || (folderId || null) !== doc.folder_id;

  const save = () =>
    start(async () => {
      const res = await saveKbDoc({ id: doc?.id ?? null, title, folderId: folderId || null, bodyMd: body });
      if (!res.ok) return void toast.error(res.error);
      toast.success('Saved');
      if (!doc && res.id) router.replace(`/admin/knowledge/${res.id}`);
      router.refresh();
    });

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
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
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title, e.g. Pricing facts"
          aria-label="Title"
          required
          maxLength={200}
          className="h-9 flex-1 text-[15px] font-medium"
        />
        <select
          value={folderId}
          onChange={(e) => setFolderId(e.target.value)}
          aria-label="Folder"
          className="h-9 rounded-lg border border-input bg-transparent px-2.5 text-[13px] text-gd-fg outline-none focus-visible:border-ring dark:bg-input/30"
        >
          <option value="">Unfiled</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-gd-lg border border-gd-line bg-gd-panel">
        <div className="flex items-center justify-between border-b border-gd-line px-2 py-1.5">
          <div role="tablist" aria-label="Editor mode" className="inline-flex gap-0.5 rounded-gd-md bg-gd-sunken p-0.5">
            {(['write', 'preview'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={cn(
                  'inline-flex h-6 items-center gap-1 rounded-[6px] px-2 text-xs font-medium capitalize',
                  mode === m ? 'bg-gd-panel text-gd-fg shadow-gd-1' : 'text-gd-fg-subtle hover:text-gd-fg',
                )}
              >
                {m === 'preview' ? <Eye className="h-3 w-3" aria-hidden /> : <Pencil className="h-3 w-3" aria-hidden />}
                {m}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-gd-fg-subtle">Markdown · {body.trim() ? body.trim().split(/\s+/).length : 0} words · ⌘S to save</span>
        </div>
        {mode === 'write' ? (
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-label="Document body (Markdown)"
            placeholder={'## Feature → benefit\n- Parallel dialing → 3× more conversations per hour\n\n## FAQ\n**Is there a free trial?** …'}
            className="min-h-[420px] rounded-none border-0 bg-transparent font-mono text-[13px] leading-relaxed focus-visible:ring-0 dark:bg-transparent"
            maxLength={200_000}
          />
        ) : (
          <div className="min-h-[420px] p-4">
            {body.trim() ? <Markdown source={body} /> : <p className="text-[13px] text-gd-fg-subtle">Nothing to preview.</p>}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={pending || !title.trim() || !dirty}
            className="inline-flex h-8 items-center gap-1.5 rounded-gd-md bg-gd-accent px-3 text-[13px] font-medium text-gd-accent-fg outline-none transition-colors hover:bg-gd-accent-hover focus-visible:shadow-[var(--gd-ring)] disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
            {doc ? 'Save' : 'Create document'}
          </button>
          {doc && !dirty && <span className="text-[12px] text-gd-fg-subtle">All changes saved</span>}
        </div>
        {doc && (
          <button
            type="button"
            className={cn(pillBtn, 'hover:text-gd-danger')}
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`Delete “${doc.title}”? This cannot be undone.`)) return;
              start(async () => {
                const res = await deleteKbDoc(doc.id);
                if (!res.ok) return void toast.error(res.error);
                toast.success('Deleted');
                router.push(backHref);
                router.refresh();
              });
            }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
          </button>
        )}
      </div>
    </form>
  );
}

/** "Start checklist" / "New note" for the fixed note sections. */
export function SectionNoteButton({
  section,
  title,
  body,
  label,
  primary = false,
}: {
  section: SectionFolderSlug;
  title: string;
  body: string;
  label: string;
  primary?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await createSectionNote(section, title, body);
          if (!res.ok) return void toast.error(res.error);
          router.push(`/admin/knowledge/${res.id}`);
        })
      }
      className={
        primary
          ? 'inline-flex h-8 items-center gap-1.5 rounded-gd-md bg-gd-accent px-3 text-[13px] font-medium text-gd-accent-fg outline-none transition-colors hover:bg-gd-accent-hover focus-visible:shadow-[var(--gd-ring)] disabled:opacity-50'
          : pillBtn
      }
    >
      {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
      {label}
    </button>
  );
}
