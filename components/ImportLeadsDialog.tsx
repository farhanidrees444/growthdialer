"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  Upload, FileSpreadsheet, Loader2, AlertTriangle, CheckCircle2, Phone, Users, FlaskConical,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { useLeads } from "@/contexts/leads-context";
import { useWorkspace } from "@/contexts/workspace-context";
import { cn } from "@/lib/utils";
import { track } from "@/lib/analytics/client";
import { insertSampleLeads } from "@/lib/onboarding/sample-leads";

const COUNTRIES = [
  { code: "US", label: "🇺🇸 United States" },
  { code: "GB", label: "🇬🇧 United Kingdom" },
  { code: "CA", label: "🇨🇦 Canada" },
  { code: "AU", label: "🇦🇺 Australia" },
  { code: "PK", label: "🇵🇰 Pakistan" },
  { code: "IN", label: "🇮🇳 India" },
  { code: "DE", label: "🇩🇪 Germany" },
  { code: "FR", label: "🇫🇷 France" },
  { code: "AE", label: "🇦🇪 UAE" },
  { code: "SG", label: "🇸🇬 Singapore" },
];

interface ImportSummary {
  inserted: number;
  skipped: number;
  invalidPhones: number;
}

export function ImportLeadsDialog() {
  const router = useRouter();
  const { importOpen, setImportOpen, refresh } = useLeads();
  const { apiFetch } = useWorkspace();
  const reduce = useReducedMotion();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [defaultCountry, setDefaultCountry] = useState("US");
  const [dragOver, setDragOver] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);

  const resetState = useCallback(() => {
    setError(null);
    setSummary(null);
    setLoading(false);
    setDragOver(false);
  }, []);

  const handleOpenChange = useCallback((open: boolean) => {
    setImportOpen(open);
    if (!open) resetState();
  }, [setImportOpen, resetState]);

  const onFile = useCallback(
    async (file: File | null) => {
      if (!file) return;
      setLoading(true);
      setError(null);
      setSummary(null);
      try {
        const text = await file.text();

        const res = await apiFetch("/api/leads/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ csv: text, defaultCountry }),
        });

        const body = await res.json().catch(() => ({}));

        if (!res.ok) {
          setError(body.error ?? `Import failed (${res.status}). Please try again.`);
          return;
        }

        const inserted: number = body.inserted ?? 0;
        const skipped: number = body.skipped ?? 0;
        const invalidPhones: number = body.invalidPhones ?? 0;

        if (inserted === 0 && skipped === 0) {
          setError("No valid leads found in the CSV. Make sure the file has a header row with name and phone columns.");
          return;
        }

        track("leads_imported", { count: inserted, skipped, invalid: invalidPhones });
        setSummary({ inserted, skipped, invalidPhones });
        refresh();
      } catch {
        setError("Network error — check your connection and try again.");
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, defaultCountry, refresh]
  );

  async function addSampleList() {
    setSampleLoading(true);
    setError(null);
    try {
      const inserted = await insertSampleLeads(apiFetch);
      refresh();
      toast.success(
        inserted > 0
          ? `Added ${inserted} sample leads — fictional numbers, safe to explore`
          : "Sample leads are already in your list",
      );
      handleOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the sample list.");
    } finally {
      setSampleLoading(false);
    }
  }

  function goToLeads() {
    handleOpenChange(false);
    router.push("/leads");
  }

  function startDialing() {
    handleOpenChange(false);
    router.push("/dialer");
  }

  return (
    <Dialog open={importOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="overflow-hidden sm:max-w-lg">

        <DialogHeader className="relative">
          <DialogTitle className="font-display flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-gd-fg-subtle" aria-hidden />
            {summary ? "Import complete" : "Import leads"}
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed text-gd-fg-muted">
            {summary
              ? "Your leads are in the queue and ready to dial."
              : (
                <>
                  Upload a CSV with a header row. Recognized columns include{" "}
                  <span className="font-medium text-gd-fg">name</span>,{" "}
                  <span className="font-medium text-gd-fg">company</span>,{" "}
                  <span className="font-medium text-gd-fg">phone</span>,{" "}
                  <span className="font-medium text-gd-fg">title</span> (or export from HubSpot / Salesforce).
                </>
              )}
          </DialogDescription>
        </DialogHeader>

        {summary ? (
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative space-y-4"
          >
            <div className="flex items-center gap-3 rounded-gd-lg border border-gd-success/30 bg-gd-success-soft px-4 py-3">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-gd-success" />
              <p className="text-sm font-medium text-gd-success">
                {summary.inserted > 0
                  ? `${summary.inserted} lead${summary.inserted === 1 ? "" : "s"} added to your workspace`
                  : "Import processed"}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Imported', value: summary.inserted, highlight: true },
                { label: 'Skipped', value: summary.skipped, highlight: false },
                { label: 'Invalid', value: summary.invalidPhones, highlight: summary.invalidPhones > 0 },
              ].map(({ label, value, highlight }) => (
                <div
                  key={label}
                  className="rounded-gd-lg border border-gd-line bg-gd-raised px-3 py-3 text-center"
                >
                  <p className={cn(
                    'relative text-lg font-bold tabular-nums',
                    highlight && label === 'Invalid' ? 'text-gd-warn' : highlight ? 'text-gd-fg' : 'text-gd-fg-muted',
                  )}>
                    {value}
                  </p>
                  <p className="relative text-[11.5px] text-gd-fg-subtle">{label}</p>
                </div>
              ))}
            </div>

            {summary.invalidPhones > 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-gd-warn/30 bg-gd-warn-soft px-3 py-2.5 text-xs text-gd-warn">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {summary.invalidPhones} lead{summary.invalidPhones === 1 ? "" : "s"} had unrecognized phone formats and were saved with &quot;invalid phone&quot; status. Fix them on the Leads page.
              </div>
            )}

            {summary.skipped > 0 && (
              <p className="text-xs text-gd-fg-subtle">
                {summary.skipped} duplicate{summary.skipped === 1 ? "" : "s"} were skipped — existing records were kept.
              </p>
            )}

            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" size="sm" onClick={goToLeads} className="gap-1.5">
                <Users className="h-3.5 w-3.5" />
                View leads
              </Button>
              {summary.inserted > 0 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={startDialing}
                  className="gap-1.5 bg-gd-accent text-gd-accent-fg hover:bg-gd-accent-hover"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Start dialing
                </Button>
              )}
            </div>
          </motion.div>
        ) : (
          <div className="relative space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gd-fg-muted">
                Leads country <span className="font-normal text-gd-fg-subtle">(for phone formatting)</span>
              </label>
              <Select value={defaultCountry} onValueChange={(v) => { if (v) setDefaultCountry(v); }}>
                <SelectTrigger className="h-9 w-full border-gd-line-strong bg-gd-sunken text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COUNTRIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <label
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center gap-3 rounded-gd-lg border border-dashed px-6 py-10 transition-colors duration-150 focus-within:shadow-[var(--gd-ring)]',
                dragOver
                  ? 'border-gd-accent bg-gd-accent-soft'
                  : 'border-gd-line-strong bg-gd-sunken hover:border-gd-accent-line hover:bg-gd-accent-soft',
              )}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                onFile(e.dataTransfer.files?.[0] ?? null);
              }}
            >
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                disabled={loading}
                onChange={(e) => onFile(e.target.files?.[0] ?? null)}
              />
              {loading ? (
                <Loader2 className="h-8 w-8 animate-spin text-gd-accent-text" />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-gd-md border border-gd-line bg-gd-panel text-gd-fg-muted shadow-gd-1">
                  <Upload className="h-5 w-5" aria-hidden />
                </span>
              )}
              <div className="text-center">
                <p className="text-sm font-medium text-gd-fg">Drop a CSV here or click to browse</p>
                <p className="mt-1 text-xs text-gd-fg-subtle">Saved permanently to your leads queue</p>
              </div>
            </label>

            <div className="flex items-center gap-3 text-[12px] text-gd-fg-subtle" aria-hidden>
              <span className="h-px flex-1 bg-gd-line" />
              or
              <span className="h-px flex-1 bg-gd-line" />
            </div>

            <div className="flex flex-col gap-2 rounded-gd-lg border border-gd-line bg-gd-raised px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gd-fg">Just exploring?</p>
                <p className="text-xs text-gd-fg-muted">
                  Add 3 labelled sample leads with fictional numbers. They can&apos;t be dialed.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void addSampleList()}
                disabled={sampleLoading || loading}
                className="shrink-0 gap-1.5"
              >
                {sampleLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="h-3.5 w-3.5" />}
                Use sample list
              </Button>
            </div>

            {error && (
              <p className="text-sm text-gd-danger" role="alert">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => handleOpenChange(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
