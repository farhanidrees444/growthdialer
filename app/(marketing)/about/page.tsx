import type { Metadata } from 'next';
import { Band, EndBand, Points, Site, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';

export const metadata: Metadata = withShareMeta({
  title: 'About: why we build a dialer',
  description:
    'GrowthDialer is a small team building a sales dialer for people who sell by phone. What we believe, how we work and what we will not do.',
  alternates: { canonical: 'https://growthdialer.com/about' },
});

export default function AboutPage() {
  return (
    <Site>
      <Top cta={false} title="People still buy from people who call" lede="GrowthDialer is a small team that builds one thing: a dialer that gets you into more conversations and remembers them for you." />
      <Band>
        <div className="gd-two">
          <h2>Why we started</h2>
          <div>
            <p className="gd-body !mt-0">A good rep can have a great conversation and still lose the deal, because the price they agreed or the callback they promised ended up as “good call” in a notes field.</p>
            <p className="gd-body">And that is after an hour of ringing to reach one person. The tools that fix both are made for big sales floors, with a price you only hear after a meeting.</p>
            <p className="gd-body">So we are building the one we would want: open it, upload a list, talk to people. The price is on the page.</p>
          </div>
        </div>
      </Band>
      <Band tone="dark" title="What we hold ourselves to">
        <Points items={[
          { title: 'Say what is real', body: 'If a feature is on this site, it works today. If it does not, it is on the roadmap. No made-up customers, no made-up numbers.' },
          { title: 'Calls first', body: 'We are not adding a funnel builder. Every hour goes into the minutes before, during and after a call.' },
          { title: 'Respect the person who answers', body: 'Calling hours and Do Not Call are checked on every call, for every plan. That is not an upgrade.' },
        ]} />
      </Band>
      <Band>
        <div className="gd-two">
          <h2>How we work</h2>
          <div>
            <p className="gd-body !mt-0">We make real calls with GrowthDialer ourselves and fix what gets in the way before we add the next thing. What shipped goes on the <a className="gd-link" href="/changelog">changelog</a>. What is next goes on the <a className="gd-link" href="/roadmap">roadmap</a>.</p>
            <p className="gd-body">Something wrong or missing? Write to <a className="gd-link" href="mailto:hello@growthdialer.com">hello@growthdialer.com</a>. A person reads it.</p>
          </div>
        </div>
      </Band>
      <EndBand title="Judge us by your next call." second={{ label: 'Talk to us', href: '/contact-sales' }} />
    </Site>
  );
}
