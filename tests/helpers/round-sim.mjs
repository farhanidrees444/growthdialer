/** Runs the real code of a round of several calls against a small stand-in database and voice service. */
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
export const world = globalThis.__round = { tables: {}, actions: [], news: [], recorded: [], joinFails: 0, message: false, rows: [] };

const stubs = {
  '@/lib/telephony': `export const getTelephonyProvider = () => ({ isConfigured: () => true, makeCall: (p) => globalThis.__round.place(p), hangupCall: async (id) => { globalThis.__round.actions.push(['hangup', id]); } });`,
  '@/lib/recordings/auto-start': `export const maybeAutoStartRecording = async (_s, row) => { globalThis.__round.recorded.push(row.id); };`,
  '@/lib/inbound/browser-credential': `export const resolveInboundBrowserCredential = async () => ({ sipUsername: 'gencredX' });`,
  '@/lib/voice/configure-connection': `export const getActiveCallControlAppId = async () => 'app';`,
  '@/lib/voice/read-env': `export const voiceApiBearerToken = () => 'x';`,
  '@/lib/inbound/telnyx-actions': `
    export const dialVoiceLeg = async (p) => { globalThis.__round.actions.push(['dial', p.to, p.headers]); return { ok: true, call_control_id: 'line1' }; };
    export const telnyxCallActionDetailed = async (id, action, body) => { const w = globalThis.__round; w.actions.push([action, id, body.call_control_id, body.park_after_unbridge]); if (action === 'bridge' && w.joinFails > 0) { w.joinFails -= 1; return { ok: false, status: 422 }; } return { ok: true }; };`,
  '@/lib/telephony/telnyx/http': `
    export class TelephonyHttpError extends Error { constructor(status, body) { super('voice'); this.status = status; this.body = body; } }
    export const telephonyRequest = async (path, init) => { const w = globalThis.__round, b = JSON.parse(init.body); w.actions.push([path, b.call_control_id]); if (path === '/conferences') w.onRoom?.(); if (w.roomFails && path.endsWith(w.roomFails)) throw new TelephonyHttpError(422, 'no'); return { data: { id: 'room1' } }; };`,
  '@/lib/webhooks/log-call-event': `export const logCallEvent = async (_s, row) => { globalThis.__round.rows.push(row); };`,
  '@/lib/supabase/service': `export const createServiceClient = () => ({ channel: () => ({ send: async (m) => { globalThis.__round.news.push(m.payload); return 'ok'; } }), removeChannel: async () => {} });`,
  '@/lib/voicemail/drop-on-call': `export const savedMessage = async () => globalThis.__round.message ? { id: 'm' } : null; export const playMessageAndHangup = async (_s, _u, id) => { globalThis.__round.actions.push(['message', id]); };`,
  '@/lib/phone': `export const toE164 = (x) => x;`,
  '@/lib/dialer/queue-query': `export const fetchDialerQueueLeads = async (_s, _u, c) => ({ data: globalThis.__round.leads.filter((l) => !c.onlyIds || c.onlyIds.includes(l.id)), error: null });`,
  '@/lib/dialer/resolve-caller-id': `export const noteCallerIdUsed = () => {}; export const prefetchUserCallerNumbers = async () => ({ numbers: [{ phone_number: '+15415550100' }] }); export const resolveCallerIdFromCache = () => ({ fromNumber: '+15415550100', allCapped: false });`,
  '@/lib/dialer/caller-id-caps': `export const CALLER_ID_CAP_MESSAGE = 'cap', CALLER_ID_CAP_REASON = 'caller_id_cap';`,
  '@/lib/compliance/workspace-trust': `export const resolveWorkspaceOutboundTrust = async () => ({});`,
  '@/lib/voice/webhook-url': `export const resolveVoiceWebhookUrl = () => 'https://example.com';`,
  '@/lib/v2/call-cover-server': `export const callCover = async () => () => null;`,
  '@/lib/v2/plan-server': `export const planOf = async () => ({ trial: null });`,
  '@/lib/compliance/dial-guard': `export const checkDialAllowed = async (_s, x) => globalThis.__round.unchecked.includes(x.leadId) ? { allowed: false, reason: 'unchecked', message: 'not checked' } : { allowed: true };`,
  './leg-tracking': `export const triggerParallelLegTrackingAsync = () => {};`,
  './dial-batch': `export const cancelRingingLegs = async (s, id) => { const w = globalThis.__round; for (const l of w.tables.parallel_dial_legs) if (l.session_id === id && !l.is_winner && ['dialing','ringing','answered'].includes(l.status)) { w.actions.push(['hangup', l.telnyx_call_id]); l.status = 'canceled'; } };`,
};
const loader = `
const stubs = ${JSON.stringify(stubs)}; const root = ${JSON.stringify(pathToFileURL(root).href)};
export async function resolve(spec, ctx, next) {
  if (stubs[spec]) return { url: 'stub:' + encodeURIComponent(spec), shortCircuit: true };
  if (spec.startsWith('@/')) return next(root + '/' + spec.slice(2) + '.ts', ctx);
  if (spec.startsWith('.') && !/\\.\\w+$/.test(spec)) return next(spec + '.ts', ctx);
  return next(spec, ctx);
}
export async function load(url, ctx, next) {
  if (url.startsWith('stub:')) return { format: 'module', source: stubs[decodeURIComponent(url.slice(5))], shortCircuit: true };
  return next(url, ctx);
}`;
register('data:text/javascript,' + encodeURIComponent(loader), import.meta.url);

/** Just enough of the database client: filters, conditional updates and what they return. */
class Query {
  constructor(table) { this.rows = world.tables[table] ??= []; this.tests = []; this.change = null; this.sort = null; this.max = Infinity; this.wants = false; }
  select() { this.wants = true; return this; }
  insert(v) { const row = { id: `new-${this.rows.length + 1}`, is_winner: false, telnyx_call_id: null, call_id: null, hangup_cause: null, created_at: new Date().toISOString(), ...v }; this.rows.push(row); this.tests.push((r) => r === row); return this; }
  update(v) { this.change = v; return this; }
  delete() { this.gone = true; return this; }
  eq(k, v) { this.tests.push((r) => r[k] === v); return this; }
  neq(k, v) { this.tests.push((r) => r[k] !== v); return this; }
  in(k, v) { this.tests.push((r) => v.includes(r[k])); return this; }
  is(k, v) { this.tests.push((r) => (r[k] ?? null) === v); return this; }
  not(k, _op, v) { this.tests.push((r) => (r[k] ?? null) !== v); return this; }
  order(k, o) { this.sort = [k, o?.ascending !== false]; return this; }
  limit(n) { this.max = n; return this; }
  run() {
    let hit = this.rows.filter((r) => this.tests.every((t) => t(r)));
    if (this.change) { for (const r of hit) Object.assign(r, structuredClone(this.change)); }
    if (this.gone) for (const r of hit) this.rows.splice(this.rows.indexOf(r), 1);
    if (this.sort) hit = [...hit].sort((a, b) => ((a[this.sort[0]] ?? '') < (b[this.sort[0]] ?? '') ? -1 : 1) * (this.sort[1] ? 1 : -1));
    return hit.slice(0, this.max).map((r) => structuredClone(r));
  }
  async wait() { await new Promise((r) => setTimeout(r, Math.random() * 4)); }
  async maybeSingle() { await this.wait(); return { data: this.run()[0] ?? null, error: null }; }
  single() { return this.maybeSingle(); }
  then(ok, no) { return this.wait().then(() => ({ data: this.run(), error: null })).then(ok, no); }
}
export const db = { from: (table) => new Query(table) };

export function round(legs, more = {}) {
  Object.assign(world, { actions: [], news: [], recorded: [], rows: [], joinFails: 0, roomFails: null, onRoom: null, message: false, leads: [], unchecked: [] });
  world.tables = {
    parallel_dial_sessions: [{ id: 's', user_id: 'u', workspace_id: null, status: 'dialing', total_connects: 0, vm_drop_enabled: false, amd_enabled: true, queue_config: { tab: 'queue', line: { key: 'k', id: 'line1', ready: true } }, ...more }],
    parallel_dial_legs: legs.map((id, i) => ({ id, session_id: 's', call_id: `call-${id}`, lead_id: id, lead_name: id, phone: `+1415555010${i}`, telnyx_call_id: `v3:${id}`, status: 'ringing', is_winner: false, batch_number: 1, hangup_cause: null, updated_at: '' })),
    calls: legs.map((id) => ({ id: `call-${id}`, user_id: 'u', telnyx_call_id: `v3:${id}`, telnyx_webrtc_leg_id: null, disposition: null, status: 'ringing', answered_at: null, ended_at: null })),
  };
  const s = () => world.tables.parallel_dial_sessions[0];
  return { session: s, leg: (id) => world.tables.parallel_dial_legs.find((l) => l.id === id), call: (id) => world.tables.calls.find((c) => c.id === `call-${id}`), joins: () => world.actions.filter((a) => a[0] === 'bridge').map((a) => a[2]), ended: () => world.actions.filter((a) => a[0] === 'hangup').map((a) => a[1]) };
}
export const load = async () => ({ ...(await import(pathToFileURL(path.join(root, 'lib/parallel-dial/handle-answered.ts')).href)), ...(await import(pathToFileURL(path.join(root, 'lib/parallel-dial/handle-amd.ts')).href)), ...(await import(pathToFileURL(path.join(root, 'lib/parallel-dial/line.ts')).href)) });
