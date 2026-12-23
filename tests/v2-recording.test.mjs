import test from 'node:test';
import assert from 'node:assert/strict';
import { savedRecordingSeconds } from '../lib/recordings/eligibility.ts';

test('the length comes from the voice service, or from its start and end', () => {
  assert.equal(savedRecordingSeconds({ recording_duration_millis: 47400 }), 47);
  assert.equal(savedRecordingSeconds({ recording_started_at: '2026-12-23T00:06:22.530Z', recording_ended_at: '2026-12-23T00:07:00.530Z' }), 38);
  assert.equal(savedRecordingSeconds({}), null);
});
