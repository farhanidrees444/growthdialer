/**
 * Version 2 lead import: read a spreadsheet export in the browser, guess which
 * column is which, and write a clean file the import endpoint understands.
 * Pure functions, so they are tested.
 */

export type LeadField = 'name' | 'first_name' | 'last_name' | 'phone' | 'company' | 'title' | 'email' | 'notes';

export const LEAD_FIELDS: Array<{ key: LeadField; label: string; required?: boolean }> = [
  { key: 'phone', label: 'Phone number', required: true },
  { key: 'name', label: 'Full name' },
  { key: 'first_name', label: 'First name' },
  { key: 'last_name', label: 'Last name' },
  { key: 'company', label: 'Company' },
  { key: 'title', label: 'Job title' },
  { key: 'email', label: 'Email' },
  { key: 'notes', label: 'Notes' },
];

/** Comma, semicolon or tab: whichever splits the header row into the most columns. */
export function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  let best = ',';
  let bestCount = 0;
  for (const d of [',', ';', '\t']) {
    const count = firstLine.split(d).length;
    if (count > bestCount) { best = d; bestCount = count; }
  }
  return best;
}

/** Parse delimited text. Handles quotes, doubled quotes and line breaks inside quotes. */
export function parseDelimited(text: string, delimiter = detectDelimiter(text)): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell.trim()); cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell.trim()); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

const HINTS: Record<LeadField, RegExp> = {
  phone: /^(phone|mobile|cell|tel|telephone|direct|number|contact number|phone number|mobile phone|work phone|direct dial|corporate phone)/,
  first_name: /^(first|first name|firstname|given name|fname)$/,
  last_name: /^(last|last name|lastname|surname|family name|lname)$/,
  name: /^(name|full name|fullname|contact|contact name|lead|lead name|person)$/,
  company: /^(company|company name|organisation|organization|account|account name|business|employer)/,
  title: /^(title|job title|position|role|designation)$/,
  email: /^(email|e mail|email address|work email)/,
  notes: /^(notes?|comments?|description|remarks)$/,
};

/** For each lead field, the index of the column that looks like it, or -1. */
export function guessColumns(headers: string[]): Record<LeadField, number> {
  const clean = headers.map((h) => h.toLowerCase().replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim());
  const out = {} as Record<LeadField, number>;
  const used = new Set<number>();
  for (const field of ['phone', 'first_name', 'last_name', 'name', 'company', 'title', 'email', 'notes'] as LeadField[]) {
    const index = clean.findIndex((h, i) => !used.has(i) && HINTS[field].test(h));
    out[field] = index;
    if (index >= 0) used.add(index);
  }
  return out;
}

function csvCell(value: string): string {
  const flat = value.replace(/[\r\n]+/g, ' ').trim();
  return /[",]/.test(flat) ? `"${flat.replace(/"/g, '""')}"` : flat;
}

/**
 * Build the clean file to send: one header row with standard names, one line
 * per lead. Rows with no phone number are left out and counted.
 */
export function buildLeadCsv(rows: string[][], mapping: Record<LeadField, number>, extra: Array<{ index: number; label: string }> = []): { csv: string; kept: number; noPhone: number } {
  const fields = LEAD_FIELDS.map((f) => f.key).filter((key) => mapping[key] >= 0 || (key === 'notes' && extra.length > 0));
  // Columns without a field of their own are kept in the notes, each with its name.
  const notesOf = (row: string[]) => [mapping.notes >= 0 ? row[mapping.notes] ?? '' : '', ...extra.map((x) => { const v = (row[x.index] ?? '').trim(); return v ? `${x.label}: ${v}` : ''; })].map((v) => v.trim()).filter(Boolean).join('; ');
  const lines = [fields.join(',')];
  let noPhone = 0;
  for (const row of rows) {
    const phone = (row[mapping.phone] ?? '').trim();
    if (!phone) { noPhone += 1; continue; }
    lines.push(fields.map((key) => csvCell(key === 'notes' ? notesOf(row) : row[mapping[key]] ?? '')).join(','));
  }
  return { csv: lines.join('\n'), kept: lines.length - 1, noPhone };
}
