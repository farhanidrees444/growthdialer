import { Clock3 } from 'lucide-react';

interface CallTimerProps {
  duration: number;
  status: string;
  quality: number;
}

function formatDuration(duration: number) {
  const minutes = Math.floor(duration / 60);
  const seconds = duration % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

export default function CallTimer({ duration, status, quality }: CallTimerProps) {
  return (
    <div className="rounded-[28px] border border-gd-line-strong bg-gd-canvas p-5 shadow-gd-2 text-center">
      <div className="flex items-center justify-center gap-2 text-gd-fg-muted">
        <Clock3 className="h-4 w-4 text-gd-success" />
        <span className="text-xs uppercase tracking-[0.35em] text-gd-fg-subtle">{status}</span>
      </div>
      <p className="mt-3 text-5xl font-semibold text-gd-fg">{formatDuration(duration)}</p>
      <div className="mt-4 flex items-center justify-center gap-2 text-sm text-gd-fg-muted">
        <span className="rounded-full bg-gd-hover px-3 py-1 uppercase tracking-[0.24em]">Quality</span>
        <span className="font-semibold text-gd-fg">{quality}%</span>
      </div>
    </div>
  );
}
