import { LinkList, Top } from '@/components/marketing/site/Site';

export function NotFoundContent() {
  return (
    <>
      <Top cta={false} title="Wrong number" lede="Nothing rings at this address. The page moved, or it was never here." second={{ label: 'Go to the home page', href: '/' }} />
      <section className="gd-sec-tight"><div className="gd-wrap">
        <LinkList items={[
          { title: 'Features', body: 'What the dialer does.', href: '/features' },
          { title: 'Prices', body: 'What each plan costs.', href: '/pricing' },
          { title: 'Demo', body: 'Try a round of calls.', href: '/demo' },
        ]} />
      </div></section>
    </>
  );
}
