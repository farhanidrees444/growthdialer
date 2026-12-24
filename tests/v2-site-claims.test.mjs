import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { FEATURES } from '../lib/marketing/feature-status.ts';
import { LIMITS } from '../lib/v2/plan.ts';

const files = (dir) => readdirSync(dir, { recursive: true }).map((f) => `${dir}/${f}`).filter((f) => /\.tsx?$/.test(f));
const site = [...files('app/(marketing)'), ...files('components/marketing'), ...files('components/pricing'), ...files('lib/marketing').filter((f) => !f.endsWith('/crawl.ts')), 'app/layout.tsx', 'public/llms.txt'].map((path) => ({ path, text: readFileSync(path, 'utf8') }));
const found = (pattern) => site.filter((f) => pattern.test(f.text)).map((f) => f.path);

test('the website does not sell what the app does not have', () => {
  // Remove a line here on the day the feature opens in the app, and change its status in feature-status.ts with it.
  for (const id of ['hubspot', 'salesforce', 'zapier', 'liveCoaching', 'sequences', 'aiVoiceAgents', 'webhooks', 'publicApi']) assert.notEqual(FEATURES[id].status, 'live', id);
  for (const claim of [/HubSpot (is|syncs?|call logging|integration) (is )?(live|today)/i, /barge/i, /salesfloor'|\/salesfloor"/i, /call scoring/i, /AI (call )?brief/i, /sentiment/i, /leaderboard/i, /unlimited/i, /no cap on/i, /16 languages/i]) {
    assert.deepEqual(found(claim), [], String(claim));
  }
});

test('what belongs to a plan is not promised on every plan', () => {
  assert.equal(LIMITS.starter.lines, 1);
  assert.equal(LIMITS.growth.lines, 1);
  assert.equal(LIMITS.starter.transcripts, false);
  // What other tools include in their plans is in pseo-competitors.ts; this test is about ours.
  for (const { path, text } of site.filter((f) => !f.path.endsWith('/pseo-competitors.ts'))) {
    const sentences = text.replace(/\s+/g, ' ').split(/(?<=[.!?'"`])\s/);
    for (const s of sentences) {
      if (/(on|in) (every|all) (GrowthDialer )?plans?/i.test(s) && /parallel|transcri|summar|receptionist/i.test(s)) assert.match(s, /\bPro\b/, `${path}: ${s.slice(0, 160)}`);
    }
  }
});
