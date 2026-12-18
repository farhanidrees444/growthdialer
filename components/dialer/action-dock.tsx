'use client';

import { Pause, Play, MicOff, Mic, FileText, PhoneForwarded, Grid3X3, Circle, Square } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ActionDockProps {
  isMuted: boolean;
  isOnHold: boolean;
  isRecording?: boolean;
  onToggleMute: () => void;
  onToggleHold: () => void;
  onOpenNotes: () => void;
  onDropVoicemail: () => void;
  onOpenKeypad: () => void;
  onToggleRecord?: () => void;
}

type Tone = 'warn' | 'danger';

function DockButton({
  label,
  hotkey,
  onClick,
  active,
  tone = 'warn',
  children,
}: {
  label: string;
  hotkey?: string;
  onClick: () => void;
  active?: boolean;
  tone?: Tone;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-keyshortcuts={hotkey}
      className={cn(
        'group flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-gd-lg border text-[12px] font-medium outline-none',
        'transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] motion-reduce:active:scale-100',
        'focus-visible:shadow-[var(--gd-ring)]',
        active
          ? tone === 'danger'
            ? 'border-gd-danger/35 bg-gd-danger-soft text-gd-danger'
            : 'border-gd-warn/35 bg-gd-warn-soft text-gd-warn'
          : 'border-gd-line bg-gd-panel text-gd-fg-muted shadow-gd-1 hover:border-gd-line-strong hover:bg-gd-raised hover:text-gd-fg',
      )}
    >
      <span className="[&_svg]:h-[18px] [&_svg]:w-[18px]" aria-hidden>{children}</span>
      <span className="flex items-center gap-1.5">
        {label}
        {hotkey && (
          <kbd className="hidden rounded-[4px] border border-current/20 px-1 font-sans text-[10px] leading-4 opacity-60 [@media(pointer:fine)]:inline">
            {hotkey}
          </kbd>
        )}
      </span>
    </button>
  );
}

export function ActionDock({
  isMuted,
  isOnHold,
  isRecording = false,
  onToggleMute,
  onToggleHold,
  onOpenNotes,
  onDropVoicemail,
  onOpenKeypad,
  onToggleRecord,
}: ActionDockProps) {
  return (
    <div
      className={cn('grid gap-2', onToggleRecord ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-3 sm:grid-cols-5')}
      role="toolbar"
      aria-label="Call controls"
    >
      <DockButton label={isMuted ? 'Unmute' : 'Mute'} hotkey="M" onClick={onToggleMute} active={isMuted}>
        {isMuted ? <MicOff /> : <Mic />}
      </DockButton>

      <DockButton label={isOnHold ? 'Resume' : 'Hold'} hotkey="O" onClick={onToggleHold} active={isOnHold}>
        {isOnHold ? <Play /> : <Pause />}
      </DockButton>

      <DockButton label="Keypad" hotkey="K" onClick={onOpenKeypad}>
        <Grid3X3 />
      </DockButton>

      <DockButton label="Notes" hotkey="N" onClick={onOpenNotes}>
        <FileText />
      </DockButton>

      <DockButton label="Voicemail" hotkey="V" onClick={onDropVoicemail}>
        <PhoneForwarded />
      </DockButton>

      {onToggleRecord && (
        <DockButton
          label={isRecording ? 'Stop rec' : 'Record'}
          hotkey="R"
          onClick={onToggleRecord}
          active={isRecording}
          tone="danger"
        >
          {isRecording ? <Square /> : <Circle />}
        </DockButton>
      )}
    </div>
  );
}
