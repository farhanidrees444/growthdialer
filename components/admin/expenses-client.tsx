'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { pillBtn } from '@/components/admin/reminder-controls';
import { addExpense, deleteExpense } from '@/app/(admin)/admin/actions';
import { cn } from '@/lib/utils';

export function AddExpenseForm({ defaultMonth }: { defaultMonth: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState({ month: defaultMonth, label: '', amount: '' });

  return (
    <form
      className="grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)_120px_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await addExpense(form);
          if (!res.ok) return void toast.error(res.error);
          toast.success('Expense added');
          setForm((f) => ({ ...f, label: '', amount: '' }));
          router.refresh();
        });
      }}
    >
      <Input
        type="month"
        value={form.month}
        onChange={(e) => setForm((f) => ({ ...f, month: e.target.value }))}
        aria-label="Month"
        required
        className="h-8 text-[13px]"
      />
      <Input
        value={form.label}
        onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
        placeholder="Label, e.g. Vercel, voice usage, ads"
        aria-label="Label"
        maxLength={120}
        required
        className="h-8 text-[13px]"
      />
      <Input
        value={form.amount}
        onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
        placeholder="USD"
        aria-label="Amount in USD"
        inputMode="decimal"
        required
        className="h-8 text-[13px] tabular-nums"
      />
      <button type="submit" className={cn(pillBtn, 'h-8')} disabled={pending}>
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
        Add
      </button>
    </form>
  );
}

export function DeleteExpenseButton({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={cn(pillBtn, 'h-6 px-1.5 hover:text-gd-danger')}
      disabled={pending}
      aria-label={`Delete expense ${label}`}
      onClick={() => {
        if (!window.confirm(`Delete “${label}”?`)) return;
        start(async () => {
          const res = await deleteExpense(id);
          if (!res.ok) return void toast.error(res.error);
          router.refresh();
        });
      }}
    >
      <Trash2 className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}
