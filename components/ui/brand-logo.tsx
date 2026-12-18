'use client';

import Link from 'next/link';
import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * GrowthDialer logo, drawn inline as SVG so it is crisp at every size,
 * never flashes while an image loads, and matches the brand kit exactly
 * (public/brand/*.svg). The mark is a G in a violet tile with a green
 * "live" dot; the wordmark is outlined Bricolage Grotesque.
 */

/** Kept for API compatibility; every variant now renders the same tile. */
export type BrandLogoVariant = 'mark' | 'icon-dark' | 'icon-light' | 'icon-purple';

export type BrandLogoSize =
  | 'xs'
  | 'sm'
  | 'md'
  | 'lg'
  | 'xl'
  | 'nav'
  | 'sidebar'
  | 'auth'
  | 'footer';

/** Icon-only sizes */
const ICON_ONLY: Record<BrandLogoSize, string> = {
  xs: 'size-7',
  sm: 'size-8',
  md: 'size-9',
  lg: 'size-10',
  xl: 'size-12',
  nav: 'size-8 sm:size-9',
  sidebar: 'size-8',
  auth: 'size-10 sm:size-11',
  footer: 'size-9',
};

/** Lockup: tile + wordmark. Wordmark height sits a little under the tile. */
const LOCKUP: Record<BrandLogoSize, { icon: string; gap: string; word: string }> = {
  xs: { icon: 'size-7', gap: 'gap-2', word: 'h-[14px]' },
  sm: { icon: 'size-8', gap: 'gap-2', word: 'h-[16px]' },
  md: { icon: 'size-9', gap: 'gap-2.5', word: 'h-[18px]' },
  lg: { icon: 'size-10', gap: 'gap-2.5', word: 'h-[20px]' },
  xl: { icon: 'size-12', gap: 'gap-3', word: 'h-[24px]' },
  nav: { icon: 'size-8 sm:size-9', gap: 'gap-2.5', word: 'h-[17px] sm:h-[19px]' },
  sidebar: { icon: 'size-8', gap: 'gap-2', word: 'h-[16px]' },
  auth: { icon: 'size-10 sm:size-11', gap: 'gap-3', word: 'h-[21px] sm:h-[23px]' },
  footer: { icon: 'size-9', gap: 'gap-2.5', word: 'h-[18px]' },
};

export interface BrandLogoProps {
  width?: number;
  height?: number;
  size?: BrandLogoSize;
  showText?: boolean;
  variant?: BrandLogoVariant;
  /** Adds a soft ring and shadow around the tile. */
  framed?: boolean;
  className?: string;
  /** Kept for API compatibility (inline SVG needs no preloading). */
  priority?: boolean;
  href?: string;
  onClick?: () => void;
  /** Wordmark colour: 'onDark' (white) for dark surfaces, 'onLight' (ink) for light ones. */
  wordmarkTone?: 'onDark' | 'onLight';
}

export function BrandMarkSvg({
  className,
  style,
  framed = false,
  title,
}: {
  className?: string;
  style?: React.CSSProperties;
  framed?: boolean;
  title?: string;
}) {
  const gid = `gd-tile-${useId().replace(/:/g, '')}`;
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn(
        'block shrink-0',
        framed && 'rounded-[24%] shadow-[0_1px_2px_rgba(0,0,0,0.25),0_6px_20px_-6px_rgba(90,73,230,0.55)]',
        className,
      )}
      style={style}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7B6CF6" />
          <stop offset="1" stopColor="#4B39D6" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${gid})`} />
      <path
        d="M38.68 20.70 A14.5 14.5 0 1 0 45.50 33.00 H32.50"
        fill="none"
        stroke="#fff"
        strokeWidth="6.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="46.92" cy="21.85" r="4.6" fill="#3DD68C" />
    </svg>
  );
}

const WORDMARK_GROWTH = 'M13.36 0.56Q10.12 0.56 7.54 -0.94Q4.96 -2.44 3.46 -5.42Q1.96 -8.4 1.96 -12.92Q1.96 -16.24 2.82 -18.82Q3.68 -21.40 5.34 -23.22Q7.0 -25.04 9.44 -26.0Q11.88 -26.96 15.08 -26.96Q17.48 -26.96 19.44 -26.4Q21.40 -25.84 22.84 -24.8Q24.28 -23.76 25.1 -22.3Q25.92 -20.84 26.0 -19.0L20.56 -17.32Q20.48 -19.0 19.70 -20.08Q18.92 -21.16 17.66 -21.70Q16.4 -22.24 14.84 -22.24Q12.68 -22.24 11.14 -21.26Q9.6 -20.28 8.8 -18.26Q8.0 -16.24 8.0 -13.16Q8.0 -10.8 8.46 -9.10Q8.92 -7.4 9.84 -6.28Q10.76 -5.16 12.04 -4.62Q13.32 -4.08 15.0 -4.08Q16.76 -4.08 18.06 -4.66Q19.36 -5.24 20.14 -6.46Q20.92 -7.68 21.0 -9.56H16.0V-13.72H26.68V-8.88V0.0H22.68L22.76 -6.76H22.04Q21.40 -4.36 20.32 -2.74Q19.24 -1.12 17.54 -0.28Q15.84 0.56 13.36 0.56Z M30.68 0.0V-10.16V-21.0H35.44L35.48 -13.84H36.23Q36.56 -16.52 37.34 -18.2Q38.12 -19.88 39.51 -20.68Q40.92 -21.48 43.0 -21.48Q43.36 -21.48 43.78 -21.46Q44.2 -21.44 44.76 -21.32L44.51 -15.20Q43.92 -15.48 43.2 -15.60Q42.48 -15.72 41.92 -15.72Q40.36 -15.72 39.23 -15.0Q38.12 -14.28 37.42 -12.94Q36.72 -11.6 36.48 -9.68V0.0Z M56.75 0.56Q53.59 0.56 51.19 -0.7Q48.8 -1.96 47.44 -4.42Q46.07 -6.88 46.07 -10.56Q46.07 -14.24 47.45 -16.68Q48.83 -19.12 51.25 -20.34Q53.67 -21.56 56.75 -21.56Q59.91 -21.56 62.33 -20.32Q64.75 -19.08 66.13 -16.62Q67.52 -14.16 67.52 -10.48Q67.52 -6.76 66.1 -4.3Q64.67 -1.84 62.25 -0.64Q59.83 0.56 56.75 0.56ZM56.95 -3.72Q58.51 -3.72 59.58 -4.44Q60.63 -5.16 61.17 -6.62Q61.72 -8.08 61.72 -10.16Q61.72 -12.36 61.14 -13.89Q60.55 -15.44 59.44 -16.26Q58.31 -17.08 56.59 -17.08Q55.11 -17.08 54.03 -16.38Q52.95 -15.68 52.39 -14.21Q51.83 -12.76 51.83 -10.64Q51.83 -7.24 53.19 -5.48Q54.55 -3.72 56.95 -3.72Z M73.96 0.0 68.75 -21.0H74.75L77.72 -4.56H78.47L82.0 -21.0H88.92L92.56 -4.56H93.32L96.19 -21.0H102.08L96.84 0.0H88.92L85.64 -16.32H84.96L81.84 0.0Z M112.32 0.48Q108.8 0.48 107.13 -1.38Q105.47 -3.24 105.47 -7.32V-16.48H102.44L102.52 -21.0H104.64Q105.88 -21.0 106.47 -21.36Q107.08 -21.72 107.19 -22.68L107.72 -25.68H111.0V-21.0H116.32V-16.32H111.0V-7.56Q111.0 -6.12 111.68 -5.48Q112.36 -4.84 113.75 -4.84Q114.52 -4.84 115.22 -5.0Q115.92 -5.16 116.44 -5.52V-0.16Q115.19 0.24 114.16 0.36Q113.11 0.48 112.32 0.48Z M119.6 0.0V-13.20V-28.6H125.39V-22.04Q125.39 -21.24 125.34 -20.36Q125.28 -19.48 125.14 -18.58Q125.0 -17.68 124.86 -16.75Q124.72 -15.84 124.55 -14.92H125.44Q126.0 -16.96 126.86 -18.44Q127.72 -19.92 129.07 -20.74Q130.44 -21.56 132.51 -21.56Q136.2 -21.56 138.04 -18.97Q139.88 -16.4 139.88 -11.08V0.0H134.07V-10.20Q134.07 -13.56 133.1 -15.18Q132.12 -16.8 130.16 -16.8Q128.56 -16.8 127.52 -15.84Q126.47 -14.88 125.96 -13.26Q125.44 -11.64 125.36 -9.64V0.0Z';
const WORDMARK_DIALER = 'M5.48 0.0V-3.68H13.24Q15.8 -3.68 17.48 -4.84Q19.16 -6.0 19.98 -8.12Q20.8 -10.24 20.8 -13.12Q20.8 -15.6 20.28 -17.42Q19.76 -19.24 18.70 -20.4Q17.64 -21.56 16.02 -22.14Q14.4 -22.72 12.24 -22.72H5.48V-26.40H12.12Q16.68 -26.40 19.6 -24.84Q22.52 -23.28 23.92 -20.38Q25.32 -17.48 25.32 -13.4Q25.32 -10.6 24.68 -8.42Q24.04 -6.24 22.93 -4.66Q21.84 -3.08 20.34 -2.04Q18.84 -1.0 17.06 -0.5Q15.28 0.0 13.36 0.0ZM3.28 0.0V-26.40H7.64V0.0Z M29.84 0.0V-20.8H34.16V0.0ZM32.0 -24.28Q30.6 -24.28 29.88 -24.86Q29.16 -25.44 29.16 -26.6Q29.16 -27.72 29.88 -28.32Q30.6 -28.91 32.0 -28.91Q33.44 -28.91 34.16 -28.32Q34.88 -27.72 34.88 -26.6Q34.88 -25.44 34.16 -24.86Q33.44 -24.28 32.0 -24.28Z M44.19 0.52Q42.48 0.52 41.12 -0.14Q39.76 -0.8 38.98 -2.12Q38.19 -3.44 38.19 -5.4Q38.19 -6.96 38.78 -8.1Q39.36 -9.24 40.54 -10.02Q41.72 -10.8 43.56 -11.3Q45.4 -11.8 47.92 -12.16Q49.32 -12.36 50.22 -12.55Q51.12 -12.76 51.54 -13.2Q51.96 -13.64 51.96 -14.52Q51.96 -15.88 51.01 -16.86Q50.08 -17.84 48.0 -17.84Q46.83 -17.84 45.7 -17.43Q44.56 -17.04 43.74 -16.14Q42.92 -15.24 42.64 -13.72L38.72 -14.96Q39.08 -16.48 39.87 -17.66Q40.68 -18.84 41.87 -19.66Q43.08 -20.48 44.66 -20.9Q46.23 -21.32 48.12 -21.32Q50.87 -21.32 52.68 -20.4Q54.48 -19.48 55.38 -17.58Q56.28 -15.68 56.28 -12.72V-8.48Q56.28 -7.16 56.34 -5.7Q56.4 -4.24 56.5 -2.78Q56.59 -1.32 56.76 0.0H52.8Q52.68 -1.2 52.58 -2.48Q52.48 -3.76 52.4 -5.08H51.8Q51.23 -3.56 50.22 -2.28Q49.2 -1.0 47.7 -0.24Q46.2 0.52 44.19 0.52ZM45.72 -2.84Q46.56 -2.84 47.42 -3.12Q48.28 -3.4 49.14 -3.98Q50.0 -4.56 50.73 -5.48Q51.48 -6.4 52.04 -7.68L52.0 -11.44L53.04 -11.24Q52.36 -10.64 51.34 -10.32Q50.32 -10.0 49.12 -9.82Q47.92 -9.64 46.74 -9.42Q45.56 -9.20 44.58 -8.82Q43.6 -8.44 43.01 -7.76Q42.44 -7.08 42.44 -5.88Q42.44 -4.4 43.36 -3.62Q44.28 -2.84 45.72 -2.84Z M61.28 0.0V-28.2H65.56V0.0Z M79.92 0.52Q77.44 0.52 75.52 -0.21Q73.60 -0.96 72.28 -2.34Q70.96 -3.72 70.28 -5.66Q69.60 -7.60 69.60 -10.04Q69.60 -12.48 70.28 -14.54Q70.96 -16.6 72.22 -18.12Q73.48 -19.64 75.34 -20.48Q77.2 -21.32 79.56 -21.32Q81.76 -21.32 83.5 -20.6Q85.24 -19.88 86.44 -18.42Q87.64 -16.96 88.24 -14.78Q88.84 -12.6 88.68 -9.68L72.4 -9.56V-12.28L86.12 -12.4L84.60 -10.72Q84.84 -13.12 84.2 -14.68Q83.56 -16.24 82.36 -17.0Q81.16 -17.76 79.60 -17.76Q77.84 -17.76 76.54 -16.86Q75.24 -15.96 74.52 -14.24Q73.80 -12.52 73.80 -10.12Q73.80 -6.52 75.4 -4.7Q77.0 -2.88 79.96 -2.88Q81.2 -2.88 82.08 -3.17Q82.96 -3.48 83.56 -3.98Q84.16 -4.48 84.53 -5.18Q84.92 -5.88 85.16 -6.64L88.96 -5.76Q88.60 -4.28 87.86 -3.14Q87.12 -2.0 86.0 -1.18Q84.88 -0.36 83.38 0.08Q81.88 0.52 79.92 0.52Z M92.76 0.0V-10.84V-20.8H96.52L96.32 -13.6H97.0Q97.36 -16.04 98.12 -17.75Q98.88 -19.48 100.20 -20.38Q101.52 -21.28 103.48 -21.28Q103.88 -21.28 104.36 -21.24Q104.84 -21.2 105.44 -21.0L105.24 -16.44Q104.64 -16.68 104.0 -16.78Q103.36 -16.88 102.84 -16.88Q101.24 -16.88 100.12 -15.98Q99.0 -15.08 98.26 -13.5Q97.52 -11.92 97.12 -9.84V0.0Z';

export function BrandWordmarkSvg({ className, tone = 'onDark' }: { className?: string; tone?: 'onDark' | 'onLight' }) {
  return (
    <svg
      viewBox="0 -29.42 250.9 30.48"
      className={cn('block w-auto shrink-0', tone === 'onLight' ? 'text-[#0E0E12]' : 'text-white', className)}
      style={{ aspectRatio: '8.2316' }}
      aria-hidden
      focusable="false"
    >
      <path d={WORDMARK_GROWTH} fill="currentColor" />
      <path transform="translate(143.7 0)" d={WORDMARK_DIALER} fill="currentColor" />
    </svg>
  );
}

export function BrandLogo({
  width,
  height,
  size = 'md',
  showText = false,
  framed = false,
  className,
  href,
  onClick,
  wordmarkTone = 'onDark',
}: BrandLogoProps) {
  const lockup = LOCKUP[size];
  const px = width ?? height;

  const inner = showText ? (
    <span className={cn('inline-flex min-w-0 items-center', lockup.gap)}>
      <BrandMarkSvg className={lockup.icon} framed={framed} />
      <BrandWordmarkSvg className={lockup.word} tone={wordmarkTone} />
      <span className="sr-only">GrowthDialer</span>
    </span>
  ) : (
    <BrandMarkSvg
      className={px == null ? ICON_ONLY[size] : undefined}
      style={px != null ? { width: px, height: px } : undefined}
      framed={framed}
      title={href ? undefined : 'GrowthDialer'}
    />
  );

  const wrapperClass = cn(
    'group/brand inline-flex shrink-0 items-center rounded-lg outline-none',
    'transition-opacity duration-200 ease-out hover:opacity-90',
    'focus-visible:ring-2 focus-visible:ring-[#6A5AF0]/60 focus-visible:ring-offset-2',
    showText && 'min-w-0',
    className,
  );

  if (href) {
    return (
      <Link href={href} onClick={onClick} className={wrapperClass} aria-label="GrowthDialer home">
        {inner}
      </Link>
    );
  }

  return <span className={wrapperClass}>{inner}</span>;
}

export function BrandLogoMark({
  size = 48,
  variant = 'icon-dark',
  className,
  framed = true,
  priority,
}: {
  size?: number;
  variant?: BrandLogoVariant;
  className?: string;
  framed?: boolean;
  priority?: boolean;
}) {
  return (
    <BrandLogo
      width={size}
      height={size}
      variant={variant}
      framed={framed}
      className={className}
      priority={priority}
    />
  );
}
