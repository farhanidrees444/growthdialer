import { EDITORIAL_DISCLAIMER } from '@/lib/marketing/honest-copy';

/** Says who wrote the article before any comparison in it. */
export function BlogHonestyBanner() {
  return <p className="mb-10 border-l-[3px] border-[#5a49e6] pl-5 text-[15px] leading-relaxed text-zinc-600">{EDITORIAL_DISCLAIMER}</p>;
}
