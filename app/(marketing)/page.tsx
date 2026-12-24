import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import './home.css';
import { Navbar, Footer } from '@/components/marketing/v2/Chrome';
import { FAQS } from '@/components/marketing/v2/copy';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { DialerDemo } from '@/components/marketing/home/DialerDemo';
import { RingTime } from '@/components/marketing/home/RingTime';
import { Plans } from '@/components/marketing/home/Plans';
import { CallHours, CallRecord, MissedCall, NumberCare, PowerList } from '@/components/marketing/home/Visuals';
import { APP_SIGNUP } from '@/lib/marketing/navigation';
import { FEATURES, HOME_ROADMAP_ITEMS } from '@/lib/marketing/feature-status';
import { PLAN_PRICES, STARTING_PRICE, TRIAL_DAYS, usd } from '@/lib/marketing/plan-pricing';
import { OTHER_DIALERS, PRICES_CHECKED } from '@/lib/marketing/public-prices';
import { LIMITS } from '@/lib/v2/plan';
import { TRIAL_MINUTES } from '@/lib/v2/trial';
import { withShareMeta } from '@/lib/marketing/share-metadata';

export const metadata: Metadata = withShareMeta({
  title: { absolute: 'GrowthDialer: the sales dialer that calls your list for you' },
  description:
    `Power and parallel dialing in your browser, call transcripts and summaries, and a receptionist for missed calls. From ${STARTING_PRICE.monthly} a seat each month, or ${STARTING_PRICE.annual} a month when billed yearly. ${TRIAL_DAYS}-day free trial, no credit card.`,
  alternates: { canonical: 'https://growthdialer.com' },
});

const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQS.map((f) => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.a },
  })),
};

const PRO = PLAN_PRICES.find((p) => p.id === 'pro')!;
const IN_WORK = (['hubspot', 'salesforce', 'zapier', 'slack'] as const).filter((id) => FEATURES[id].status === 'dev').map((id) => FEATURES[id].name);

const STEPS = [
  { title: 'Make an account', body: `Use Google or your email. You get ${TRIAL_MINUTES} minutes of calls and a GrowthDialer number to call from, so there is nothing to buy first.` },
  { title: 'Bring your list', body: 'Upload the CSV you already have. Names, companies and numbers are matched for you, and numbers that cannot be dialed are set aside.' },
  { title: 'Press start', body: 'Calls run in your browser, so all you need is a headset. The first person on the list rings, then the next, until you stop.' },
];

export default function LandingPage() {
  return (
    <div className="theme-marketing gd-home">
      <Navbar tone="onBrand" />
      <main>
        <JsonLd data={FAQ_JSON_LD} />

        <section className="gd-hero">
          <div className="gd-wrap">
            <h1><span>Call five people at once.</span> <span>Talk to the one who picks up.</span></h1>
            <p className="gd-lede">GrowthDialer is the sales dialer that works through your list for you, moves past the voicemails, and writes up the call when you hang up.</p>
            <div className="gd-cta">
              <a href={APP_SIGNUP} className="gd-btn" data-kind="white">Start free trial<ArrowRight size={18} aria-hidden="true" /></a>
              <p>{TRIAL_DAYS} days and {TRIAL_MINUTES} minutes of calls. No credit card.</p>
            </div>
          </div>
        </section>
        <div className="gd-stage-wrap"><div className="gd-wrap"><DialerDemo /></div></div>

        <section className="gd-sec">
          <div className="gd-wrap gd-two">
            <div>
              <h2>How much of your day is spent listening to it ring?</h2>
              <p className="gd-body">Most calls are never picked up, and each one still takes its turn. Move the sliders to your own numbers.</p>
            </div>
            <RingTime />
          </div>
        </section>

        <section className="gd-sec gd-soft" id="how-it-works">
          <div className="gd-wrap">
            <h2>From sign-up to your first call</h2>
            <ol className="gd-steps">
              {STEPS.map((s) => <li key={s.title}><h3>{s.title}</h3><p>{s.body}</p></li>)}
            </ol>
          </div>
        </section>

        <section className="gd-sec">
          <div className="gd-wrap">
            <div className="gd-feat">
              <div>
                <h2>One call ends, the next one starts</h2>
                <p className="gd-body">Say how it went with one key and the power dialer moves to the next person. The result, your notes and the recording stay on the lead, so you never type up a call twice.</p>
                <p className="gd-in">The power dialer is in every plan and in the free trial. Recording comes with every plan.</p>
              </div>
              <PowerList />
            </div>
            <div className="gd-feat" data-flip>
              <div>
                <h2>Hang up, and the notes are written</h2>
                <p className="gd-body">Each recorded call comes back as a transcript, a short summary and the next step. The recording sits beside them, so you can check what was really said.</p>
                <p className="gd-in">Growth and Pro</p>
              </div>
              <CallRecord />
            </div>
            <div className="gd-feat">
              <div>
                <h2>They call back. Someone answers.</h2>
                <p className="gd-body">When you can’t pick up, the AI Receptionist does. It says what it is, asks who is calling and why, and puts the message in your Inbox. English for now.</p>
                <p className="gd-in">Growth, {LIMITS.growth.receptionistMinutes} minutes a month. Pro, {LIMITS.pro.receptionistMinutes} minutes a month.</p>
              </div>
              <MissedCall />
            </div>
            <div className="gd-pair">
              <div>
                <NumberCare />
                <h3>Know when a number is worn out</h3>
                <p className="gd-body">See how often people pick up on each number you own, from your own calls. Each number also stops at 100 calls a day.</p>
              </div>
              <div>
                <CallHours />
                <h3>Never wake a prospect</h3>
                <p className="gd-body">The dialer checks the clock where they are and only calls between 8 AM and 9 PM. Anyone marked Do Not Call leaves every list.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="gd-sec gd-dark" id="pricing">
          <div className="gd-wrap">
            <h2>The price is on the page</h2>
            <p className="gd-body">Here is what dialers that call several people at once say about their price in public.</p>
            <div className="gd-table">
              <table>
                <thead><tr><th scope="col">Dialer</th><th scope="col">Price for one person</th><th scope="col">How you start</th></tr></thead>
                <tbody>
                  <tr data-us>
                    <th scope="row">GrowthDialer<small>Pro, up to {LIMITS.pro.lines} lines</small></th>
                    <td><b>{usd(PRO.monthly)}</b><small>a month, or {usd(PRO.annual)} a month billed yearly</small></td>
                    <td>Free trial online</td>
                  </tr>
                  {OTHER_DIALERS.map((d) => (
                    <tr key={d.name}>
                      <th scope="row">{d.name}<small>{d.plan}</small></th>
                      <td>{d.price && <b>{d.price}</b>}<small>{d.unit}</small></td>
                      <td>{d.start}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="gd-small">Read on their own pricing pages on {PRICES_CHECKED}: {OTHER_DIALERS.map((d, i) => <span key={d.name}>{i > 0 && ', '}<a href={d.source} target="_blank" rel="noopener noreferrer nofollow">{d.name}</a></span>)}. Prices change, and what is included differs. The GrowthDialer trial has the power dialer; five lines start with Pro.</p>
            <Plans />
            <p className="gd-small gd-center">Calls within the plan’s monthly minutes are included for the US and Canada. <Link href="/pricing">See everything in each plan</Link></p>
          </div>
        </section>

        <section className="gd-sec">
          <div className="gd-wrap gd-two">
            <div>
              <h2>What you can’t do here yet</h2>
              <p className="gd-body">Better to hear it now than after you sign up. Until the CRM connections are ready, lists come in and calls go out as CSV files.</p>
              <p className="gd-body"><Link href="/roadmap" className="gd-link">See the roadmap<ArrowRight size={16} aria-hidden="true" /></Link></p>
            </div>
            <div className="gd-yet">
              <h3>Being built now</h3>
              <p>{IN_WORK.join(', ')}</p>
              <h3>Planned</h3>
              <ul>{HOME_ROADMAP_ITEMS.map((name) => <li key={name}>{name}</li>)}</ul>
            </div>
          </div>
        </section>

        <section className="gd-sec gd-soft">
          <div className="gd-wrap gd-two gd-faq">
            <h2>Questions people ask first</h2>
            <div>
              {FAQS.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}<ChevronDown size={18} aria-hidden="true" /></summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="gd-end">
          <div className="gd-wrap">
            <h2>Someone on your list would pick up today.</h2>
            <a href={APP_SIGNUP} className="gd-btn" data-kind="white">Start free trial<ArrowRight size={18} aria-hidden="true" /></a>
            <ul>
              {[`${TRIAL_DAYS} days free`, `${TRIAL_MINUTES} minutes of calls to the US and Canada`, 'No credit card'].map((x) => <li key={x}><Check size={16} strokeWidth={3} aria-hidden="true" />{x}</li>)}
            </ul>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
