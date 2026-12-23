import test from 'node:test';
import assert from 'node:assert/strict';
import { lineQuality, readSample } from '../lib/v2/line-quality.ts';

const s = (o) => ({ received: 0, lost: 0, jitter: 0.005, roundTrip: 0.12, theirLoss: 0, ...o });

test('a clean line is good, a lossy or slow one is not', () => {
  assert.equal(lineQuality(s({}), s({ received: 150 })), 'good');
  assert.equal(lineQuality(s({}), s({ received: 145, lost: 5 })), 'fair');
  assert.equal(lineQuality(s({}), s({ received: 130, lost: 20 })), 'weak');
  assert.equal(lineQuality(s({}), s({ received: 150, roundTrip: 0.7 })), 'weak');
  assert.equal(lineQuality(s({}), s({ received: 150, theirLoss: 0.1 })), 'weak');
});

test('no verdict without a first moment or without sound', () => {
  assert.equal(lineQuality(null, s({ received: 150 })), null);
  assert.equal(lineQuality(s({ received: 150 }), s({ received: 150 })), null);
});

test('counters are read from the browser report', () => {
  const r = readSample([
    ['a', { type: 'inbound-rtp', kind: 'audio', packetsReceived: 100, packetsLost: 2, jitter: 0.01 }],
    ['b', { type: 'remote-inbound-rtp', kind: 'audio', fractionLost: 0.03, roundTripTime: 0.2 }],
    ['c', { type: 'candidate-pair', nominated: true, currentRoundTripTime: 0.9 }],
  ]);
  assert.deepEqual(r, { received: 100, lost: 2, jitter: 0.01, roundTrip: 0.2, theirLoss: 0.03 });
});
