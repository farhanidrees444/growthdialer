import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { breadcrumbJsonLd } from '../../lib/marketing/breadcrumbs.ts';

test('trail starts at Home and uses absolute URLs', () => {
  const ld = breadcrumbJsonLd([
    { name: 'Blog', path: '/blog' },
    { name: 'How parallel dialing works', path: '/blog/how-parallel-dialing-works/' },
  ]);
  assert.equal(ld['@type'], 'BreadcrumbList');
  const items = ld.itemListElement;
  assert.deepEqual(
    items.map((i) => [i.position, i.name, i.item]),
    [
      [1, 'Home', 'https://growthdialer.com'],
      [2, 'Blog', 'https://growthdialer.com/blog'],
      [3, 'How parallel dialing works', 'https://growthdialer.com/blog/how-parallel-dialing-works'],
    ],
  );
});

test('empty names are dropped and positions stay continuous', () => {
  const ld = breadcrumbJsonLd([{ name: '  ', path: '/x' }, { name: 'Pricing', path: 'pricing' }]);
  assert.deepEqual(
    ld.itemListElement.map((i) => [i.position, i.item]),
    [
      [1, 'https://growthdialer.com'],
      [2, 'https://growthdialer.com/pricing'],
    ],
  );
});

test('nested marketing templates emit breadcrumbs', () => {
  const files = [
    'app/(marketing)/blog/article-shell.tsx',
    'components/marketing/site/Site.tsx',
    'app/(marketing)/docs/api/page.tsx',
  ];
  for (const f of files) {
    const src = readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
    assert.match(src, /BreadcrumbJsonLd/, `${f} has no BreadcrumbJsonLd`);
  }
  // Pages built from Site.tsx pass their path as `trail`.
  for (const f of ['components/marketing/SolutionPage.tsx', 'app/(marketing)/features/ai/page.tsx', 'app/(marketing)/vs/[competitor]/page.tsx']) {
    assert.match(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'), /trail=\{\[/, `${f} has no trail`);
  }
});
