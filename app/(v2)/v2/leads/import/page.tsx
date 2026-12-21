'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Card, PageHeader } from '@/components/v2/ui';
import { LEAD_FIELDS, buildLeadCsv, guessColumns, parseDelimited, type LeadField } from '@/lib/v2/csv';

const MAX_ROWS = 5000;
const MAX_BYTES = 3_000_000;

interface Sheet { fileName: string; headers: string[]; rows: string[][] }
interface Result { inserted: number; skipped: number; invalidPhones: number; noPhone: number }

export default function ImportLeadsPage() {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<Record<LeadField, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const readFile = async (file: File | undefined) => {
    setError(null);
    setResult(null);
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError('This file is too large. Split it into files of up to 5,000 leads each.');
      return;
    }
    if (/\.(xlsx?|numbers)$/i.test(file.name)) {
      setError('This is a spreadsheet file. In your spreadsheet app choose File, then Download or Save as, then CSV, and upload that file.');
      return;
    }
    const rows = parseDelimited(await file.text());
    if (rows.length < 2) {
      setError('We could not find any leads in this file. It needs a header row and at least one lead.');
      return;
    }
    const [headers, ...body] = rows;
    if (body.length > MAX_ROWS) {
      setError(`This file has ${body.length.toLocaleString()} leads. The limit is ${MAX_ROWS.toLocaleString()} per file; split it and import each part.`);
      return;
    }
    setSheet({ fileName: file.name, headers, rows: body });
    setMapping(guessColumns(headers));
  };

  const prepared = useMemo(
    () => (sheet && mapping && mapping.phone >= 0 ? buildLeadCsv(sheet.rows, mapping) : null),
    [sheet, mapping],
  );
  const hasName = mapping ? mapping.name >= 0 || mapping.first_name >= 0 || mapping.last_name >= 0 : false;

  const send = async () => {
    if (!prepared || prepared.kept === 0 || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch('/api/leads/import', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: prepared.csv, defaultCountry: 'US' }),
      });
      const data = (await res.json().catch(() => ({}))) as { inserted?: number; skipped?: number; invalidPhones?: number };
      if (res.status === 429) {
        setError('You have imported several files in a few minutes. Wait about 10 minutes and try again.');
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      setResult({ inserted: data.inserted ?? 0, skipped: data.skipped ?? 0, invalidPhones: data.invalidPhones ?? 0, noPhone: prepared.noPhone });
      setSheet(null);
      setMapping(null);
    } catch {
      setError('We could not import this file. Nothing was added. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageHeader title="Import leads" sub="Upload a list from a spreadsheet. You choose which column is which before anything is added.">
        <Link href="/v2/leads" className="btn no-underline">Back to Leads</Link>
      </PageHeader>

      {error && <div role="alert" className="card px-5 py-4 text-sm text-[var(--bad)]">{error}</div>}

      {result && (
        <Card className="px-6 py-5">
          <h2 className="m-0 text-base font-semibold" role="status">
            {result.inserted > 0 ? `${result.inserted.toLocaleString()} leads added` : 'No new leads were added'}
          </h2>
          <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-sm text-[var(--mute)]">
            {result.skipped > 0 && <li>{result.skipped.toLocaleString()} left out because that phone number is already in your leads or appears twice in the file.</li>}
            {result.invalidPhones > 0 && <li>{result.invalidPhones.toLocaleString()} added with a phone number that does not look valid. Fix those before calling.</li>}
            {result.noPhone > 0 && <li>{result.noPhone.toLocaleString()} rows had no phone number and were left out.</li>}
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/v2/leads" className="btn btn-primary no-underline">See your leads</Link>
            <Link href="/v2/dialer" className="btn no-underline">Start calling</Link>
          </div>
        </Card>
      )}

      {!sheet && (
        <Card className="px-6 py-6">
          <h2 className="m-0 text-base font-semibold">1. Choose your file</h2>
          <p className="m-0 mt-1 text-sm text-[var(--mute)]">
            A CSV file with one lead per row and a header row at the top. Up to {MAX_ROWS.toLocaleString()} leads per file. The only column you must have is a phone number.
          </p>
          <label htmlFor="lead-file" className="btn btn-primary mt-4 cursor-pointer">Choose a CSV file</label>
          <input id="lead-file" type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ''; }} />
          <p className="m-0 mt-4 text-[13px] text-[var(--mute)]">
            Using Excel or Google Sheets? Choose File, then Download or Save as, then CSV.
          </p>
        </Card>
      )}

      {sheet && mapping && (
        <>
          <Card className="px-6 py-5">
            <h2 className="m-0 text-base font-semibold">2. Match your columns</h2>
            <p className="m-0 mt-1 text-sm text-[var(--mute)]">
              {sheet.fileName}: {sheet.rows.length.toLocaleString()} rows. We matched what we could; check each one.
            </p>
            <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {LEAD_FIELDS.map((f) => (
                <div key={f.key}>
                  <label htmlFor={`map-${f.key}`} className="block text-[13px] font-semibold">
                    {f.label}{f.required ? ' (required)' : ''}
                  </label>
                  <select
                    id={`map-${f.key}`}
                    value={mapping[f.key]}
                    onChange={(e) => setMapping({ ...mapping, [f.key]: Number(e.target.value) })}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-3 text-sm"
                  >
                    <option value={-1}>Not in my file</option>
                    {sheet.headers.map((h, i) => <option key={`${h}-${i}`} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </select>
                </div>
              ))}
            </div>
            {mapping.phone < 0 && <p role="alert" className="m-0 mt-3 text-sm text-[var(--bad)]">Choose which column holds the phone number.</p>}
            {mapping.phone >= 0 && !hasName && <p className="m-0 mt-3 text-sm text-[var(--wait)]">No name column is chosen. Leads will show their company or phone number instead of a name.</p>}
          </Card>

          {prepared && (
            <Card className="overflow-x-auto" delay={0.05}>
              <div className="px-5 pt-4 text-base font-semibold">3. Check the first rows</div>
              <table className="mt-2">
                <thead><tr><th>Name</th><th>Phone</th><th>Company</th><th>Job title</th></tr></thead>
                <tbody>
                  {sheet.rows.filter((r) => (r[mapping.phone] ?? '').trim()).slice(0, 5).map((r, i) => {
                    const name = mapping.name >= 0 ? r[mapping.name] : [r[mapping.first_name] ?? '', r[mapping.last_name] ?? ''].join(' ').trim();
                    return (
                      <tr key={i}>
                        <td className="font-semibold">{name || <span className="font-normal text-[var(--mute)]">No name</span>}</td>
                        <td className="num">{r[mapping.phone]}</td>
                        <td>{(mapping.company >= 0 && r[mapping.company]) || '—'}</td>
                        <td>{(mapping.title >= 0 && r[mapping.title]) || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary" disabled={!prepared || prepared.kept === 0 || sending} onClick={() => void send()}>
              {sending ? 'Importing…' : prepared ? `Import ${prepared.kept.toLocaleString()} leads` : 'Import leads'}
            </button>
            <button type="button" className="btn" disabled={sending} onClick={() => { setSheet(null); setMapping(null); setError(null); }}>Choose another file</button>
            {prepared && prepared.noPhone > 0 && <span className="text-[13px] text-[var(--mute)]">{prepared.noPhone === 1 ? "1 row has no phone number and will be left out." : `${prepared.noPhone.toLocaleString()} rows have no phone number and will be left out.`}</span>}
          </div>
        </>
      )}
    </div>
  );
}
