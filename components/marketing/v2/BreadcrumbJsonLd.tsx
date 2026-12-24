import { breadcrumbJsonLd, type Crumb } from '@/lib/marketing/breadcrumbs';

/** BreadcrumbList JSON-LD (Home is added first). Renders no visible markup. */
export function BreadcrumbJsonLd({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd(crumbs)) }}
    />
  );
}
