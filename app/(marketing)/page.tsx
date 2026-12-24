import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import './home.css';
import '@/components/marketing/site/site.css';
import { RepReport } from '@/components/marketing/site/Pictures';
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
  title: { absolute: 'GrowthDialer: the sales dialer that skips the voicemails' },
  description:
    `Stop spending the day on ringing and voicemail. GrowthDialer calls your list, puts you through to people who pick up and writes up the call. From ${STARTING_PRICE.monthly} a seat each month, or ${STARTING_PRICE.annual} a month when billed yearly. ${TRIAL_DAYS}-day free trial, no credit card.`,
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

/** One rep's day, as reps and buyers describe it, and what changes. Say only what the app does today. */
const DAY = [
  { at: '9:40', pain: 'Thirty calls in. Two people said hello.', fix: 'Up to five phones ring at once and you get the first person who picks up. Voicemails end by themselves.' },
  { at: '11:15', pain: 'The third no in a row. You check your email instead of dialing.', fix: 'You don’t have to talk yourself into the next call. Say how the last one went, and the next phone rings.' },
  { at: '1:30', pain: 'That buyer from Tuesday calls back. You’re on another call.', fix: 'The AI Receptionist picks up, asks what it is about and leaves you the message.' },
  { at: '3:00', pain: 'Nobody has answered for an hour. Is it the list, or is it your number?', fix: 'You see how often people pick up on each number you call from, so you know which one to rest.' },
  { at: '5:45', pain: 'The calls are done. The notes aren’t.', fix: 'Each recorded call is already written up, with a summary and the next step.' },
];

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
            <h1><span>Your day is going</span> <span>to voicemail.</span></h1>
            <p className="gd-lede">GrowthDialer is the sales dialer that calls up to five people at once and gives you the one who says hello. When you hang up, the notes are written.</p>
            <div className="gd-cta">
              <a href={APP_SIGNUP} className="gd-btn" data-kind="white">Start free trial<ArrowRight size={18} aria-hidden="true" /></a>
              <p>{TRIAL_DAYS} days and {TRIAL_MINUTES} minutes of calls. No credit card.</p>
            </div>
          </div>
        </section>
        <div className="gd-stage-wrap"><div className="gd-wrap"><DialerDemo /></div></div>

        <section className="gd-sec">
          <div className="gd-wrap">
            <h2>If you sell by phone, you know this day</h2>
            <ol className="gd-day">
              {DAY.map((d) => <li key={d.at}><time>{d.at}</time><h3>{d.pain}</h3><p>{d.fix}</p></li>)}
            </ol>
            <p className="gd-small">Several phones at once is part of Pro. The receptionist and the written notes come with Growth and Pro. <Link href="/pricing">See what each plan has</Link></p>
          </div>
        </section>

        <section className="gd-sec gd-soft">
          <div className="gd-wrap gd-two">
            <div>
              <h2>How long do you listen to it ring?</h2>
              <p className="gd-body">Nobody puts this number in a report, but you feel it by lunch. Move the sliders to your own day.</p>
            </div>
            <RingTime />
          </div>
        </section>

        <section className="gd-sec">
          <div className="gd-wrap">
            <div className="gd-feat">
              <div>
                <h2>The hardest call is the next one</h2>
                <p className="gd-body">After a few no’s the phone gets heavy. The power dialer takes that decision away. Press one key for how it went, and the next person on your list is ringing. You keep your rhythm, and nobody on the list gets forgotten.</p>
                <p className="gd-in">In every plan and in the free trial</p>
              </div>
              <PowerList />
            </div>
            <div className="gd-feat" data-flip>
              <div>
                <h2>Finish your calls and go home</h2>
                <p className="gd-body">In <a className="gd-src" href="https://www.pipedrive.com/en/newsroom/the-modern-salesperson-is-becoming-a-data-entry-clerk" target="_blank" rel="noopener noreferrer nofollow">a 2026 survey of 1,000 people in US sales and marketing</a>, 85% said they work late at least once a week. Typing up calls shouldn’t be the reason. Hang up, and you get the transcript, a short summary and the next step, with the recording beside them so you can check.</p>
                <p className="gd-in">Growth and Pro</p>
              </div>
              <CallRecord />
            </div>
            <div className="gd-feat">
              <div>
                <h2>You called 80 times. They called back once.</h2>
                <p className="gd-body">That one call is worth more than the next 80, and it always comes at the wrong moment. If you can’t pick up, the AI Receptionist does. It says what it is, asks who is calling and why, and puts the message in your Inbox. English for now.</p>
                <p className="gd-in">Growth, {LIMITS.growth.receptionistMinutes} minutes a month. Pro, {LIMITS.pro.receptionistMinutes} minutes a month.</p>
              </div>
              <MissedCall />
            </div>
            <div className="gd-pair">
              <div>
                <NumberCare />
                <h3>Notice a tired number before your week is gone</h3>
                <p className="gd-body">Call too much from one number and people stop answering it. You see pickups for each number you own, and each one stops at 100 calls a day so it doesn’t wear out as fast.</p>
              </div>
              <div>
                <CallHours />
                <h3>No more 6 AM apologies</h3>
                <p className="gd-body">When the dialer knows the area code, it checks the clock there and stops calls outside 8 AM to 9 PM. Mark someone Do Not Call and they leave every list.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="gd-sec gd-soft">
          <div className="gd-wrap gd-feat">
            <div>
              <h2>You run the team. You hear about a bad week on Friday.</h2>
              <p className="gd-body">See today who is calling, who is getting through and who has gone quiet. Then open the recording and listen to what happened, so you coach the call and not the call count.</p>
              <p className="gd-in">In every plan</p>
            </div>
            <RepReport />
          </div>
        </section>

        <section className="gd-sec" id="how-it-works">
          <div className="gd-wrap">
            <h2>You could be calling before a demo gets booked</h2>
            <ol className="gd-steps">
              {STEPS.map((s) => <li key={s.title}><h3>{s.title}</h3><p>{s.body}</p></li>)}
            </ol>
          </div>
        </section>

        <section className="gd-sec gd-dark" id="pricing">
          <div className="gd-wrap">
            <h2>You shouldn’t need a sales call to buy a sales dialer</h2>
            <p className="gd-body">So our price is right here, one person can start alone, and you can cancel any time. This is what other dialers that call several people at once say in public.</p>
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
              <p className="gd-body">You have been sold features that weren’t there. We would rather tell you now. Until the CRM connections are ready, lists come in and calls go out as CSV files.</p>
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
