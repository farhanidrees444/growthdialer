'use client';

import { useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { addExpense, deleteExpense } from '@/lib/data/actions';
import { cn } from '@/lib/cn';
import { btn, inputCls } from '@/components/ui';
import { useAction } from '@/components/kit';

export function AddExpenseForm({ defaultMonth }: { defaultMonth: string }) {
  const { pending, run } = useAction();
  const [form, setForm] = useState({ month: defaultMonth, label: '', amount: '' });
  return (
    <form
      className="grid gap-2 sm:grid-cols-[150px_minmax(0,1fr)_120px_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addExpense(form), 'Expense added', () => setForm((f) => ({ ...f, label: '', amount: '' })));
      }}
    >
      <input type="month" value={form.month} onChange={(e) => setForm((f) => ({ ...f, month: e.target.value }))} aria-label="Month" required className={cn(inputCls, 'h-8 text-[13px]')} />
      <input
        value={form.label}
        onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
        placeholder="Label, e.g. hosting, voice usage, ads"
        aria-label="Label"
        maxLength={120}
        required
        className={cn(inputCls, 'h-8 text-[13px]')}
      />
      <input
        value={form.amount}
        onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
        placeholder="USD"
        aria-label="Amount in USD"
        inputMode="decimal"
        required
        className={cn(inputCls, 'h-8 text-[13px] tnum')}
      />
      <button type="submit" className={cn(btn.base, btn.primary)} disabled={pending}>
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
        Add
      </button>
    </form>
  );
}

export function DeleteExpenseButton({ id, label }: { id: string; label: string }) {
  const { pending, run } = useAction();
  return (
    <button
      type="button"
      className="grid h-6 w-6 place-items-center rounded-md text-subtle hover:bg-hover hover:text-bad"
      disabled={pending}
      aria-label={`Delete expense ${label}`}
      onClick={() => {
        if (window.confirm(`Delete “${label}”?`)) run(() => deleteExpense(id), 'Deleted');
      }}
    >
      <Trash2 className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}
