/** How the call travels over the internet, in three plain steps. */
export type LineQuality = 'good' | 'fair' | 'weak';

/** Counters of one moment. Lost and received are totals since the call began; delay values are in seconds. */
export interface LineSample { received: number; lost: number; jitter: number; roundTrip: number | null; theirLoss: number | null }

/** Compares two moments. Null when nothing was received in between, such as on hold. */
export function lineQuality(before: LineSample | null, now: LineSample): LineQuality | null {
  if (!before) return null;
  const received = now.received - before.received;
  const lost = Math.max(0, now.lost - before.lost);
  if (received + lost < 20) return null;
  const loss = Math.max(lost / (received + lost), now.theirLoss ?? 0);
  const trip = now.roundTrip ?? 0;
  if (loss > 0.06 || trip > 0.6 || now.jitter > 0.08) return 'weak';
  if (loss > 0.02 || trip > 0.35 || now.jitter > 0.04) return 'fair';
  return 'good';
}

/** Reads the counters from the browser's own report about the connection. */
export function readSample(report: Iterable<[string, Record<string, unknown>]>): LineSample {
  const out: LineSample = { received: 0, lost: 0, jitter: 0, roundTrip: null, theirLoss: null };
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  for (const [, s] of report) {
    if (s.type === 'inbound-rtp' && s.kind === 'audio') {
      out.received += num(s.packetsReceived) ?? 0;
      out.lost += num(s.packetsLost) ?? 0;
      out.jitter = Math.max(out.jitter, num(s.jitter) ?? 0);
    } else if (s.type === 'remote-inbound-rtp' && s.kind === 'audio') {
      out.theirLoss = num(s.fractionLost);
      out.roundTrip = num(s.roundTripTime) ?? out.roundTrip;
    } else if (s.type === 'candidate-pair' && s.nominated === true && out.roundTrip === null) {
      out.roundTrip = num(s.currentRoundTripTime);
    }
  }
  return out;
}
