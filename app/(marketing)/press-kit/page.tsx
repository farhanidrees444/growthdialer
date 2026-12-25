import type { Metadata } from 'next';
import { Download } from 'lucide-react';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Band, Site, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: 'Press kit: logo, colors and facts',
  description:
    'GrowthDialer brand assets, company description, and media contact for journalists and partners.',
  alternates: { canonical: `${MARKETING_SITE}/press-kit` },
});

const FACTS = [
  ['Name', 'GrowthDialer'],
  ['What it is', 'A sales dialer that runs in the browser'],
  ['Website', 'growthdialer.com'],
  ['Where we are', 'A remote team'],
  ['Contact', 'hello@growthdialer.com'],
] as const;

const ASSETS = [
  ['/brand/growthdialer-brand-kit.zip', 'Full brand kit (ZIP: SVG, PNG, favicon, guidelines)'],
  ['/brand/logo-horizontal-on-light.svg', 'Logo for light backgrounds (SVG)'],
  ['/brand/logo-horizontal-on-dark.svg', 'Logo for dark backgrounds (SVG)'],
  ['/brand/logo-stacked-on-light.svg', 'Stacked logo (SVG)'],
  ['/brand/mark.svg', 'App icon (SVG)'],
  ['/brand/mark.png', 'App icon (PNG, 1024 px)'],
  ['/brand/wordmark-black.svg', 'Wordmark, black (SVG)'],
  ['/brand/wordmark-white.svg', 'Wordmark, white (SVG)'],
] as const;

const COLORS = [
  { name: 'Violet', hex: '#6A5AF0' },
  { name: 'Violet deep', hex: '#5A49E6' },
  { name: 'Live green', hex: '#3DD68C' },
  { name: 'Ink', hex: '#0E0E12' },
  { name: 'Paper', hex: '#FFFFFF' },
] as const;

export default function PressKitPage() {
  return (
    <Site>
      <Top cta={false} title="Writing about us?" lede="Here is the logo, a short description you can copy, and an address where a person answers." />
      <Band>
        <div className="gd-two">
          <h2>In a few words</h2>
          <div>
            <p className="gd-body !mt-0">GrowthDialer is a sales dialer that runs in the browser. It calls a list for you, one person at a time or, on the Pro plan, up to five at once. It records and writes up the calls, and takes a message when someone calls back and nobody can answer.</p>
            <dl className="mt-10">
              {FACTS.map(([k, v]) => <div key={k} className="grid grid-cols-[130px_1fr] gap-4 border-t border-[#e4e4ec] py-4"><dt className="text-[#565664]">{k}</dt><dd className="font-medium">{v}</dd></div>)}
            </dl>
          </div>
        </div>
      </Band>
      <Band tone="soft" title="Logo">
        <div className="mb-10 flex flex-wrap items-center gap-12 rounded-[18px] bg-white p-10">
          <BrandLogo showText size="xl" wordmarkTone="onLight" />
          <BrandLogo size="lg" variant="mark" />
        </div>
        <ul className="grid gap-x-14 sm:grid-cols-2">
          {ASSETS.map(([href, label]) => <li key={href} className="border-t border-[#d9d9e4]"><a href={href} download className="flex min-h-14 items-center justify-between gap-4 py-3 font-medium hover:text-[#5a49e6]">{label}<Download size={18} className="shrink-0 text-[#5a49e6]" aria-hidden="true" /></a></li>)}
        </ul>
      </Band>
      <Band title="Colors">
        <ul className="grid grid-cols-2 gap-5 sm:grid-cols-5">
          {COLORS.map((c) => <li key={c.hex}><span className="block h-24 rounded-xl border border-black/10" style={{ background: c.hex }} aria-hidden="true" /><b className="mt-3 block font-semibold">{c.name}</b><span className="text-[#565664]">{c.hex}</span></li>)}
        </ul>
      </Band>
    </Site>
  );
}
