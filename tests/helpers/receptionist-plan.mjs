/** Loads the real plan and receptionist code with a small stand-in database. */
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = pathToFileURL(path.resolve(import.meta.dirname, '../..')).href;
const stubs = {
  '@/lib/supabase/service': 'export const createServiceClient = () => globalThis.__deskDb;',
  '@/lib/telephony/telnyx/http': 'export const telephonyRequest = async () => ({}); export class TelephonyHttpError extends Error {}',
  '@/lib/push/send': 'export const sendPushToUser = async () => {};',
  '@/lib/email/send': 'export const escapeHtml = (s) => s; export const sendEmail = async () => ({});',
  '@/lib/billing/whop': 'export const isWhopSelected = () => true; export const whopSandbox = () => false;',
};
register('data:text/javascript,' + encodeURIComponent(`
const stubs = ${JSON.stringify(stubs)};
export async function resolve(spec, ctx, next) {
  if (stubs[spec]) return { url: 'stub:' + encodeURIComponent(spec), shortCircuit: true };
  if (spec.startsWith('@/')) return next(${JSON.stringify(root)} + '/' + spec.slice(2) + '.ts', ctx);
  return next(spec, ctx);
}
export async function load(url, ctx, next) {
  if (url.startsWith('stub:')) return { format: 'module', source: stubs[decodeURIComponent(url.slice(5))], shortCircuit: true };
  return next(url, ctx);
}`), import.meta.url);

/** Tables are arrays of rows; only the filters this code uses. */
export function database(tables) {
  const db = { from(name) {
    const tests = [];
    const q = {
      select: () => q, order: () => q, limit: () => q,
      eq: (k, v) => { tests.push((r) => r[k] === v); return q; },
      gte: (k, v) => { tests.push((r) => r[k] >= v); return q; },
      like: (k, v) => { tests.push((r) => String(r[k] ?? '').startsWith(v.replace(/%$/, ''))); return q; },
      rows: () => (tables[name] ?? []).filter((r) => tests.every((t) => t(r))),
      maybeSingle: async () => ({ data: q.rows()[0] ?? null, error: null }),
      then: (ok, no) => Promise.resolve({ data: q.rows(), error: null }).then(ok, no),
    };
    return q;
  } };
  globalThis.__deskDb = db;
  return db;
}
export const { receptionistAccess, deskFor } = await import('../../lib/v2/receptionist-server.ts');
