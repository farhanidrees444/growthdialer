import type { Metadata } from 'next';
import { Band, EndBand, LinkList, Site, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: 'Blog: calling, dialers and sales',
  description:
    'Articles on cold calling, pick-up rates, parallel dialing, calling rules and choosing a dialer, from the GrowthDialer team.',
  alternates: { canonical: `${MARKETING_SITE}/blog` },
  openGraph: {
    title: 'GrowthDialer Blog',
    description: 'Outbound sales strategy and dialer mechanics.',
    url: `${MARKETING_SITE}/blog`,
  },
});

type Post = {
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  readTime: string;
  topic: string;
};

const POSTS: Post[] = [
  {
    slug: 'parallel-dialer-cost',
    title: 'How much does a parallel dialer cost?',
    excerpt: 'Prices for 1, 3 and 10 people from ten tools’ own pages, and what to ask before you pay.',
    date: 'December 25, 2026',
    readTime: '6 min read',
    topic: 'Buying guides',
  },
  {
    slug: 'cold-calling-connect-rates-2027',
    title: 'What moves cold call pick-up rates in 2027',
    excerpt: 'How to find out if it is your number, your hours or your list, and what to change first.',
    date: 'updated December 25, 2026',
    readTime: '5 min read',
    topic: 'Outbound strategy',
  },
  {
    slug: 'parallel-dialer-vs-power-dialer',
    title: 'Parallel dialer or power dialer?',
    excerpt: 'Which one fits your list, the rules that come with calling several people at once, and a cost example to redo with your own numbers.',
    date: 'updated December 25, 2026',
    readTime: '6 min read',
    topic: 'Dialer mechanics',
  },
  {
    slug: 'cold-call-compliance-check',
    title: 'Is this cold call allowed? A one-hour check',
    excerpt: 'Do-not-call lists, calling hours, recording consent and caller ID in the US, the UK and Australia. General information, not legal advice.',
    date: 'updated December 25, 2026',
    readTime: '6 min read',
    topic: 'Dialer mechanics',
  },
  {
    slug: 'best-ai-sales-dialer-2026',
    title: '7 AI sales dialers in 2026, compared',
    excerpt: 'Price, several calls at once, free trial and who each one suits, from their own pricing pages.',
    date: 'updated December 24, 2026',
    readTime: '6 min read',
    topic: 'Buying guides',
  },
  {
    slug: 'how-parallel-dialing-works',
    title: 'How parallel dialing works, line by line',
    excerpt: 'What happens on each line, what a voicemail gets, and how many lines to start with.',
    date: 'updated December 24, 2026',
    readTime: '4 min read',
    topic: 'Dialer mechanics',
  },
  {
    slug: 'replace-sdr-team-with-ai',
    title: 'Can AI replace an SDR team?',
    excerpt: 'What software can take over from a rep today, what it cannot, and how to work out if it pays.',
    date: 'updated December 24, 2026',
    readTime: '4 min read',
    topic: 'Outbound strategy',
  },
];

const TOPICS = [...new Set(POSTS.map((p) => p.topic))];

export default function BlogPage() {
  return (
    <Site>
      <Top trail={[{ name: 'Blog', path: '/blog' }]} cta={false} title="Notes from people who call" lede="How dialers work, what makes people pick up, and what the rules are. Written by the team that builds GrowthDialer." />
      {TOPICS.map((topic, i) => (
        <Band key={topic} tight tone={i % 2 ? 'soft' : undefined} title={topic}>
          <LinkList items={POSTS.filter((p) => p.topic === topic).map((p) => ({ title: p.title, body: `${p.excerpt} ${p.readTime}, ${p.date}.`, href: `/blog/${p.slug}` }))} />
        </Band>
      ))}
      <EndBand title="Enough reading. Call someone." second={{ label: 'Try the demo', href: '/demo' }} />
    </Site>
  );
}
