import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURE_GATES } from '../../lib/plan/plan-gates.ts';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('the plans really work the way the marketing copy says', () => {
  // Summaries: Growth and Pro only. Live coaching: Pro only.
  assert.equal(FEATURE_GATES.starter.post_call_summaries, false);
  assert.equal(FEATURE_GATES.growth.post_call_summaries, true);
  assert.equal(FEATURE_GATES.pro.post_call_summaries, true);
  assert.equal(FEATURE_GATES.growth.live_monitor, false);
  assert.equal(FEATURE_GATES.pro.live_monitor, true);
});

test('comparison table: no free plan, summaries and coaching shown with their plans', () => {
  const src = read('lib/marketing/pseo-competitors.ts');
  const gd = /GROWTHDIALER_FEATURES[^{]*\{([^}]*)\}/.exec(src)?.[1] ?? '';
  assert.match(gd, /freeTier:\s*'7-day free trial'/);
  assert.match(gd, /aiSummaries:\s*'Growth and Pro'/);
  assert.match(gd, /liveCoaching:\s*'Pro'/);
});

test('no page copy says AI summaries come on every plan', () => {
  const files = [
    'lib/marketing/pseo-content.ts',
    'components/marketing/v2/CompareVs.tsx',
    'components/marketing/v2/copy.tsx',
    'components/marketing/v2/HomeNew.tsx',
    'app/(marketing)/page.tsx',
  ];
  for (const f of files) {
    const text = read(f);
    assert.doesNotMatch(text, /summar[a-z]*[^.`'"]{0,60}on every plan/i, `${f} claims summaries on every plan`);
    assert.doesNotMatch(text, /summaries[^.`'"]{0,80}included — from/i, `${f} bundles summaries into the starting price`);
  }
});

test('the homepage has one roadmap section, not several', () => {
  const page = read('app/(marketing)/page.tsx');
  for (const gone of ['<IntentRoadmap', '<AiAgents', '<Omnichannel']) assert.equal(page.includes(gone), false, gone);
  assert.equal((page.match(/<LiveRoadmap/g) ?? []).length, 1);
});
