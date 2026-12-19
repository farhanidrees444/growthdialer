'use client';

import { useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { replyToFinding } from '@/lib/data/agent-actions';
import { useAction } from '@/components/kit';
import { btn, inputCls } from '@/components/ui';
import { cn } from '@/lib/cn';

export function ReplyForm({ id }: { id: string }) {
  const [text, setText] = useState('');
  const { pending, run } = useAction();
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => replyToFinding(id, text), 'Note added', () => setText(''));
      }}
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        maxLength={4000}
        placeholder="Reply or leave a note for the thread (stays in the console)"
        aria-label="Reply"
        className={cn(inputCls, 'h-auto min-h-[2.5rem] py-1.5')}
      />
      <button type="submit" disabled={pending || !text.trim()} className={cn(btn.base, btn.primary, btn.sm)}>
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Send className="h-3.5 w-3.5" aria-hidden />}
        Reply
      </button>
    </form>
  );
}
