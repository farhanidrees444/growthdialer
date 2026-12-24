/** Day and hour in one time zone. One reader per request: building a date formatter for every call is slow. */
export function localReader(tz: string | null) {
  const options = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' } as const;
  let format: Intl.DateTimeFormat;
  try { format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: tz ?? 'UTC' }); } catch { format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }); }
  return (iso: string) => {
    const p: Record<string, string> = {};
    for (const part of format.formatToParts(new Date(iso))) p[part.type] = part.value;
    return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 };
  };
}
