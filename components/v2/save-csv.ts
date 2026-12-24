import { toast } from 'sonner';

/** A cell that starts like a formula is written as text, so a spreadsheet never runs it. */
const cell = (v: string | number | null | undefined) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (typeof v === 'string' && /^[=@\t\r]|^[+-](?!\d[\d\s().-]*$)/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (head: string[], rows: Array<Array<string | number | null | undefined>>) => [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');

/** Hands the user a spreadsheet file of what they are looking at. */
export function saveCsv(name: string, head: string[], rows: Array<Array<string | number | null | undefined>>) {
  const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(head, rows)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${name}.csv`; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast(`${rows.length.toLocaleString()} ${rows.length === 1 ? 'row' : 'rows'} exported`);
}
