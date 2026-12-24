'use client';

import { track } from '@/lib/analytics/client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowRight, CircleAlert, CircleCheck, FileSpreadsheet } from 'lucide-react';
import { Avatar, PageHeader } from '@/components/v2/ui';
import { Pic } from '@/components/v2/pic';
import { Select } from '@/components/v2/controls';
import { PhoneNumber } from '@/components/v2/phone-number';
import { toE164 } from '@/lib/phone';
import { LEAD_FIELDS, buildLeadCsv, guessColumns, parseDelimited, type LeadField } from '@/lib/v2/csv';

const MAX_ROWS = 5000;
const MAX_BYTES = 3_000_000;

interface Sheet { fileName: string; headers: string[]; rows: string[][] }
interface Result { inserted: number; skipped: number; invalidPhones: number; noPhone: number }

export default function ImportLeadsPage() {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [listTitle, setListTitle] = useState('');
  /** Columns without a field of their own that go into the notes. */
  const [kept, setKept] = useState<number[]>([]);
  const [mapping, setMapping] = useState<Record<LeadField, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [over, setOver] = useState(false);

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
    const guess = guessColumns(headers);
    setMapping(guess);
    // Nothing in the file is lost by default: what has no field of its own is kept in the notes.
    const taken = new Set(Object.values(guess));
    setKept(headers.map((_, i) => i).filter((i) => !taken.has(i) && headers[i].trim() && body.some((row) => (row[i] ?? '').trim())));
    setListTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 60));
  };

  const prepared = useMemo(
    () => (sheet && mapping && mapping.phone >= 0 ? buildLeadCsv(sheet.rows, mapping, kept.map((index) => ({ index, label: sheet.headers[index] }))) : null),
    [sheet, mapping, kept],
  );
  const hasName = mapping ? mapping.name >= 0 || mapping.first_name >= 0 || mapping.last_name >= 0 : false;

  const send = async () => {
    if (!prepared || prepared.kept === 0 || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch('/api/leads/import', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: prepared.csv, defaultCountry: 'US', list: listTitle.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { inserted?: number; skipped?: number; invalidPhones?: number };
      if (res.status === 429) {
        setError('You have imported several files in a few minutes. Wait about 10 minutes and try again.');
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      track('leads_imported', { count: data.inserted ?? 0, skipped: data.skipped ?? 0, invalid: data.invalidPhones ?? 0 });
      setResult({ inserted: data.inserted ?? 0, skipped: data.skipped ?? 0, invalidPhones: data.invalidPhones ?? 0, noPhone: prepared.noPhone });
      setSheet(null);
      setMapping(null);
    } catch {
      setError('We could not import this file. Nothing was added. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  /** Which of our fields a column of the file fills, if any. */
  const fieldOf = (col: number): string => (mapping ? LEAD_FIELDS.find((f) => mapping[f.key] === col)?.key ?? '' : '');
  const assign = (col: number, field: string) => {
    if (!mapping) return;
    const next = { ...mapping };
    for (const f of LEAD_FIELDS) if (next[f.key] === col) next[f.key] = -1;
    if (field) next[field as LeadField] = col;
    setMapping(next);
  };
  const matched = sheet ? sheet.headers.filter((_, i) => fieldOf(i)).length : 0;
  const cell = (row: string[], key: LeadField) => (mapping && mapping[key] >= 0 ? (row[mapping[key]] ?? '').trim() : '');
  const preview = sheet && mapping && mapping.phone >= 0 ? sheet.rows.filter((row) => cell(row, 'phone')).slice(0, 10) : [];
  const again = () => { setSheet(null); setMapping(null); setError(null); };

  return (
    <div className="fit">
      <PageHeader title="Import leads" sub="">
        <Link href="/v2/leads" className="btn btn-lg no-underline">Cancel</Link>
        {sheet && <button type="button" className="btn btn-lg btn-primary" disabled={!prepared || prepared.kept === 0 || sending} onClick={() => void send()}>{sending ? 'Adding…' : prepared ? `Add ${prepared.kept.toLocaleString()} ${prepared.kept === 1 ? 'lead' : 'leads'}` : 'Add leads'}</button>}
      </PageHeader>
      {error && <div role="alert" className="strip bad bleed">{error}</div>}

      {result ? (
        <div className="q-scroll bleed empty">
          <span className="empty-pic" style={result.inserted > 0 ? { background: 'var(--ok-soft)', color: 'var(--ok)' } : undefined}><CircleCheck size={28} aria-hidden="true" /></span>
          <h2 role="status">{result.inserted > 0 ? `${result.inserted.toLocaleString()} ${result.inserted === 1 ? 'lead' : 'leads'} added` : 'No new leads were added'}</h2>
          {result.skipped > 0 && <p>{result.skipped.toLocaleString()} left out: that number is already in your leads or is twice in the file.</p>}
          {result.invalidPhones > 0 && <p>{result.invalidPhones.toLocaleString()} added with a number that does not look right. Fix those before calling.</p>}
          {result.noPhone > 0 && <p>{result.noPhone.toLocaleString()} rows had no phone number and were left out.</p>}
          <div className="flex flex-wrap justify-center gap-2"><Link href="/v2/dialer" className="btn btn-lg btn-primary no-underline">Start calling</Link><Link href="/v2/leads" className="btn btn-lg no-underline">See your leads</Link><button type="button" className="btn btn-lg btn-ghost" onClick={() => setResult(null)}>Import another file</button></div>
        </div>
      ) : !sheet ? (
        <div className="q-scroll bleed bleed-pad" style={{ paddingTop: 24, paddingBottom: 24 }}>
          <label
            htmlFor="lead-file" className="drop" data-over={over}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); void readFile(e.dataTransfer.files[0]); }}
          >
            <Pic name="upload" />
            <b>Drop your file here, or choose one</b>
            <span className="mute">A CSV file with one lead per row and names for the columns on top. Up to {MAX_ROWS.toLocaleString()} leads. Only the phone number is needed.</span>
            <span className="btn btn-lg btn-primary">Choose a file</span>
            <span className="mute text-xs">In Excel or Google Sheets, choose File, then Download or Save as, then CSV.</span>
          </label>
          <input id="lead-file" type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      ) : mapping && (
        <>
          <div className="filebar bleed">
            <FileSpreadsheet size={26} color="var(--violet)" aria-hidden="true" />
            <div style={{ lineHeight: 1.35 }}><b className="font-semibold">{sheet.fileName}</b><small className="mute block text-xs">{sheet.rows.length.toLocaleString()} rows, {sheet.headers.length} columns</small></div>
            <button type="button" className="btn btn-sm" disabled={sending} onClick={again}>Choose another file</button>
            <label className="list-name">List name<input className="field" value={listTitle} maxLength={60} placeholder="For example Dentists in Texas" onChange={(e) => setListTitle(e.target.value)} /></label>
          </div>
          <div className="imp bleed">
            <section>
              <h2 className="h15">Match your columns <span className="mute font-normal">We matched {matched} of {sheet.headers.length}</span></h2>
              <div className="maprow head"><span>In your file</span><span className="w-[200px] pl-8">In GrowthDialer</span></div>
              {sheet.headers.map((h, i) => {
                const field = fieldOf(i);
                const example = sheet.rows.find((row) => (row[i] ?? '').trim())?.[i];
                return (
                  <div key={i} className="maprow">
                    <div className="min-w-0 flex-1" style={{ lineHeight: 1.4 }}><b className="block truncate font-semibold">{h || `Column ${i + 1}`}</b><small className="mute block truncate text-xs">{example ? `For example: ${example}` : 'Empty'}</small></div>
                    <ArrowRight size={16} color={field || kept.includes(i) ? 'var(--violet)' : '#a9a9b5'} aria-hidden="true" />
                    <Select label={`${h || `Column ${i + 1}`} goes to`} value={field || (kept.includes(i) ? 'keep' : '')} onChange={(v) => { setKept((k) => (v === 'keep' ? [...k.filter((x) => x !== i), i].sort((a, b) => a - b) : k.filter((x) => x !== i))); assign(i, v === 'keep' ? '' : v); }} className={`btn-40 w-[184px] ${field || kept.includes(i) ? '' : 'btn-dashed'}`} options={[...LEAD_FIELDS.map((f) => ({ value: f.key as string, label: f.label })), { value: 'keep', label: 'Keep in notes' }, { value: '', label: 'Leave out' }]} />
                  </div>
                );
              })}
              <h2 className="h15" style={{ margin: '28px 0 10px' }}>Before you add them</h2>
              <ul className="ticks">
                {mapping.phone < 0 ? <li role="alert"><CircleAlert size={17} color="var(--bad)" aria-hidden="true" />Choose which column holds the phone number.</li>
                  : prepared && <li><CircleCheck size={17} color="var(--ok)" aria-hidden="true" />{prepared.kept.toLocaleString()} {prepared.kept === 1 ? 'lead is' : 'leads are'} ready to add</li>}
                {prepared && prepared.noPhone > 0 && <li><CircleAlert size={17} color="var(--wait)" aria-hidden="true" />{prepared.noPhone.toLocaleString()} {prepared.noPhone === 1 ? 'row has' : 'rows have'} no phone number and will be left out</li>}
                {mapping.phone >= 0 && !hasName && <li><CircleAlert size={17} color="var(--wait)" aria-hidden="true" />No name column is chosen, so you will see phone numbers instead of names</li>}
                {mapping.phone >= 0 && <li><CircleCheck size={17} color="#8a8a98" aria-hidden="true" />Numbers already in your leads are skipped</li>}
              </ul>
            </section>
            <section className="imp-look">
              <h2 className="h15">This is how they will look {prepared && <span className="mute font-normal">First {preview.length} of {prepared.kept.toLocaleString()}</span>}</h2>
              <table className="q">
                <thead><tr><th scope="col" style={{ width: '42%' }}>Lead</th><th scope="col" style={{ width: '25%' }}>Job title</th><th scope="col" style={{ width: '33%' }}>Phone</th></tr></thead>
                <tbody>
                  {preview.map((row, i) => {
                    const name = cell(row, 'name') || [cell(row, 'first_name'), cell(row, 'last_name')].filter(Boolean).join(' ');
                    return (
                      <tr key={i}>
                        <th scope="row"><div className="who"><Avatar name={name || null} /><div className="min-w-0">{name ? <b>{name}</b> : <span className="mute">No name</span>}{cell(row, 'company') && <small>{cell(row, 'company')}</small>}</div></div></th>
                        <td>{cell(row, 'title')}</td>
                        <td><PhoneNumber value={toE164(cell(row, 'phone')) ?? cell(row, 'phone')} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
