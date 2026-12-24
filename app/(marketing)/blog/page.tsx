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
    slug: 'cold-calling-connect-rates-2027',
    title: 'Cold Calling Connect Rates in 2027: What Actually Moves Them',
    excerpt:
      'Number reputation, spam labels, local presence, call timing, list quality and parallel dialing. What changes connect rates, what only looks like it does, and a checklist to work through.',
    date: 'December 18, 2026',
    readTime: '9 min read',
    topic: 'Outbound strategy',
  },
  {
    slug: 'parallel-dialer-vs-power-dialer',
    title: 'Parallel Dialer vs Power Dialer: Which to Use and When to Switch',
    excerpt:
      'Honest trade-offs by list size, team and market, the abandoned-call rules that come with parallel dialing, and an illustrative cost-per-meeting example you can redo with your own numbers.',
    date: 'December 18, 2026',
    readTime: '9 min read',
    topic: 'Dialer mechanics',
  },
  {
    slug: 'cold-call-compliance-check',
    title: 'How to Run a Cold-Call Compliance Check Before You Scale',
    excerpt:
      'DNC lists, calling hours, recording consent and caller ID across the US, UK and Australia, plus a one-hour audit. General information, not legal advice.',
    date: 'December 18, 2026',
    readTime: '9 min read',
    topic: 'Dialer mechanics',
  },
  {
    slug: 'best-ai-sales-dialer-2026',
    title: '7 Best AI Sales Dialers in 2026: Honest Reviews',
    excerpt:
      'The major AI dialers compared from their public pages: dial modes, recording, CRM connections, and price. Read again on December 24, 2026.',
    date: 'April 9, 2026',
    readTime: '18 min read',
    topic: 'Buying guides',
  },
  {
    slug: 'how-parallel-dialing-works',
    title: 'How Parallel Dialing Raises Connect Volume',
    excerpt:
      'How many lines, what happens at a voicemail, and the rules to follow, with an example you can redo with your own numbers.',
    date: 'April 9, 2026',
    readTime: '16 min read',
    topic: 'Dialer mechanics',
  },
  {
    slug: 'replace-sdr-team-with-ai',
    title: 'SDR Teams and AI: What Actually Ships Today',
    excerpt:
      'Which parts of a rep’s day software can take over, which it cannot, and what each one costs.',
    date: 'April 9, 2026',
    readTime: '19 min read',
    topic: 'Outbound strategy',
  },
];

const TOPICS = [...new Set(POSTS.map((p) => p.topic))];

export default function BlogPage() {
  return (
    <Site>
      <Top cta={false} title="Notes from people who call" lede="How dialers work, what makes people pick up, and what the rules are. Written by the team that builds GrowthDialer." />
      {TOPICS.map((topic, i) => (
        <Band key={topic} tight tone={i % 2 ? 'soft' : undefined} title={topic}>
          <LinkList items={POSTS.filter((p) => p.topic === topic).map((p) => ({ title: p.title, body: `${p.excerpt} ${p.readTime}, ${p.date}.`, href: `/blog/${p.slug}` }))} />
        </Band>
      ))}
      <EndBand title="Enough reading. Call someone." second={{ label: 'Try the demo', href: '/demo' }} />
    </Site>
  );
}
