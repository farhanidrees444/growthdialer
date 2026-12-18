import { Link2, Briefcase, Activity, FileText } from 'lucide-react';

interface LeadIntelProps {
  companyName: string;
  companySize: string;
  industry: string;
  revenue: string;
  activity: string;
  profileUrl?: string;
  notes: string;
}

export default function LeadIntel({ companyName, companySize, industry, revenue, activity, profileUrl, notes }: LeadIntelProps) {
  return (
    <div className="rounded-[32px] border border-gd-line-strong bg-gd-canvas p-6 shadow-gd-2">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.32em] text-gd-fg-subtle">Lead intelligence</p>
          <h3 className="mt-2 text-lg font-semibold text-white">Company profile</h3>
        </div>
        {profileUrl && (
          <a href={profileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-gd-line-strong bg-gd-panel px-3 py-2 text-xs text-gd-fg-muted transition hover:border-gd-success/30">
            <Link2 className="h-4 w-4" /> View
          </a>
        )}
      </div>

      <div className="space-y-4 text-sm text-gd-fg-muted">
        <div className="grid gap-2 rounded-3xl border border-gd-line-strong bg-gd-panel p-4">
          <div className="flex items-center gap-2 text-gd-fg-muted"><Briefcase className="h-4 w-4" /> Latest firmographics</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <p className="text-xs uppercase text-gd-fg-subtle">Size</p>
              <p className="mt-1 text-white">{companySize}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-gd-fg-subtle">Industry</p>
              <p className="mt-1 text-white">{industry}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-gd-fg-subtle">Revenue</p>
              <p className="mt-1 text-white">{revenue}</p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 rounded-3xl border border-gd-line-strong bg-gd-panel p-4">
          <div className="flex items-center gap-2 text-gd-fg-muted"><Activity className="h-4 w-4" /> Recent activity</div>
          <p className="text-sm text-gd-fg-muted">{activity}</p>
        </div>

        <div className="grid gap-4 rounded-3xl border border-gd-line-strong bg-gd-panel p-4">
          <div className="flex items-center gap-2 text-gd-fg-muted"><FileText className="h-4 w-4" /> Previous notes</div>
          <p className="text-sm text-gd-fg-muted">{notes || 'No notes recorded yet.'}</p>
        </div>
      </div>
    </div>
  );
}
