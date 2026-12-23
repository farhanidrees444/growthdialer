// Loads the pure reader from lib/v2/country-facts.ts with its two app imports stubbed.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const src = readFileSync(new URL('../../lib/v2/country-facts.ts', import.meta.url), 'utf8')
  .replace("import { readVoiceApiKey } from '@/lib/voice/read-env';", 'const readVoiceApiKey = () => null;')
  .replace("import { calculateRetailPrice } from '@/lib/pricing/calculate-price';", 'const calculateRetailPrice = (w: number) => Math.round(w * 1.2 * 100) / 100;');
const file = join(mkdtempSync(join(tmpdir(), 'gd-')), 'country-facts.ts');
writeFileSync(file, src);
export const { readCountryFacts } = await import(pathToFileURL(file).href);
