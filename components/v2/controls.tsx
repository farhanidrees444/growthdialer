'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { Select as BaseSelect } from '@base-ui/react/select';
import { Popover as BasePopover } from '@base-ui/react/popover';
import { Menu as BaseMenu } from '@base-ui/react/menu';
import { Check, ChevronDown } from 'lucide-react';

/** Pop-ups open inside the app frame, so they use its fonts and colours. Set by the shell. */
export const LayerContext = createContext<HTMLElement | null>(null);

export interface Option { value: string; label: string; icon?: ReactNode; hint?: ReactNode }

/** A choice from a list. Replaces the browser's own dropdown everywhere. */
export function Select({ value, onChange, options, label, placeholder, icon, caption, disabled, className = '', id }: {
  value: string; onChange: (value: string) => void; options: Option[]; label: string; placeholder?: string;
  icon?: ReactNode; caption?: string; disabled?: boolean; className?: string; id?: string;
}) {
  const layer = useContext(LayerContext);
  const now = options.find((o) => o.value === value);
  return (
    <BaseSelect.Root value={value} onValueChange={(v) => onChange(String(v ?? ''))} disabled={disabled}>
      <BaseSelect.Trigger id={id} aria-label={label} className={`btn pick ${caption ? 'pick-2' : ''} ${className}`}>
        {icon ?? now?.icon}
        <span className="pick-text">{caption && <small>{caption}</small>}<span>{now?.label ?? placeholder ?? label}</span></span>
        <ChevronDown size={14} aria-hidden="true" className="chev" />
      </BaseSelect.Trigger>
      <BaseSelect.Portal container={layer}>
        <BaseSelect.Positioner sideOffset={6} align="start" alignItemWithTrigger={false} className="layer">
          <BaseSelect.Popup className="pop menu" data-v2-modal>
            {options.map((o) => (
              <BaseSelect.Item key={o.value} value={o.value} className="mi">
                {o.icon}<BaseSelect.ItemText className="mi-text">{o.label}</BaseSelect.ItemText>
                {o.hint && <span className="hint">{o.hint}</span>}
                <BaseSelect.ItemIndicator className="tick"><Check size={15} aria-hidden="true" /></BaseSelect.ItemIndicator>
              </BaseSelect.Item>
            ))}
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}

/** A panel that opens from a button. */
export function Pop({ trigger, triggerClass = 'btn', label, children, width = 320, align = 'end', side = 'bottom', open, onOpenChange, disabled, focusId }: {
  trigger: ReactNode; triggerClass?: string; label: string; children: ReactNode; width?: number; align?: 'start' | 'center' | 'end';
  side?: 'top' | 'bottom'; open?: boolean; onOpenChange?: (open: boolean) => void; disabled?: boolean;
  /** The field that gets the cursor when the panel opens. */
  focusId?: string;
}) {
  const layer = useContext(LayerContext);
  return (
    <BasePopover.Root open={open} onOpenChange={onOpenChange ? (o) => onOpenChange(o) : undefined}>
      <BasePopover.Trigger className={triggerClass} aria-label={label} title={label} disabled={disabled}>{trigger}</BasePopover.Trigger>
      <BasePopover.Portal container={layer}>
        <BasePopover.Positioner sideOffset={6} align={align} side={side} className="layer">
          <BasePopover.Popup className="pop" style={{ width }} aria-label={label} data-v2-modal initialFocus={focusId ? () => document.getElementById(focusId) : undefined}>{children}</BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

/** A short list of actions or links that opens from a button. */
export function Menu({ trigger, triggerClass, label, children, align = 'end', side = 'bottom', width, onOpenChange }: {
  trigger: ReactNode; triggerClass?: string; label: string; children: ReactNode; align?: 'start' | 'center' | 'end'; side?: 'top' | 'bottom'; width?: number; onOpenChange?: (open: boolean) => void;
}) {
  const layer = useContext(LayerContext);
  return (
    <BaseMenu.Root onOpenChange={onOpenChange}>
      <BaseMenu.Trigger className={triggerClass} aria-label={label}>{trigger}</BaseMenu.Trigger>
      <BaseMenu.Portal container={layer}>
        <BaseMenu.Positioner sideOffset={8} align={align} side={side} className="layer">
          <BaseMenu.Popup className="pop menu" style={{ width }} data-v2-modal>{children}</BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}
export const MenuItem = BaseMenu.Item;
export const MenuCheck = BaseMenu.CheckboxItem;
export const MenuCheckMark = BaseMenu.CheckboxItemIndicator;
