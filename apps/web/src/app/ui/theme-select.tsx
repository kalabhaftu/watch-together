'use client';

import { useEffect, useRef, useState, type SelectHTMLAttributes } from 'react';

export function ThemeSelect({ children, id, disabled, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  const select = useRef<HTMLSelectElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Array<{ value: string; label: string; disabled: boolean }>>([]);
  const [label, setLabel] = useState('');
  useEffect(() => {
    const element = select.current;
    if (!element) return;
    setLabel(element.selectedOptions[0]?.textContent ?? '');
    setOptions(Array.from(element.options, option => ({
      value: option.value, label: option.textContent ?? option.value, disabled: option.disabled,
    })));
  }, [children, props.value, props.defaultValue]);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const panel = root.current?.closest<HTMLElement>('.player-settings-panel');
      const list = root.current?.querySelector<HTMLElement>('.theme-select-options');
      if (!panel || !list) return;
      const bounds = panel.getBoundingClientRect();
      const optionsBounds = list.getBoundingClientRect();
      if (optionsBounds.bottom > bounds.bottom) {
        panel.scrollTop += Math.min(Math.max(0, optionsBounds.top - bounds.top), optionsBounds.bottom - bounds.bottom + 8);
      }
    });
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('pointerdown', outside); };
  }, [open]);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);

  function choose(value: string) {
    const element = select.current;
    if (!element) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    setter?.call(element, value);
    element.dispatchEvent(new Event('change', { bubbles: true }));
    setLabel(element.selectedOptions[0]?.textContent ?? '');
    setOpen(false);
    trigger.current?.focus();
  }

  return <div className="theme-select" ref={root} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus();
    }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !open && !disabled) {
      event.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>(
        event.key === 'ArrowUp' ? '.theme-select-options button:not(:disabled):last-child' : '.theme-select-options button:not(:disabled)',
      )?.focus());
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') && open) {
      event.preventDefault();
      const buttons = Array.from(root.current?.querySelectorAll<HTMLButtonElement>('.theme-select-options button:not(:disabled)') ?? []);
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
        : event.key === 'ArrowDown' ? index + 1 : index < 0 ? buttons.length - 1 : index - 1;
      buttons[(next + buttons.length) % buttons.length]?.focus();
    }
  }}>
    <button id={id} ref={trigger} type="button" disabled={disabled} aria-label={props['aria-label']}
      aria-labelledby={props['aria-labelledby']} aria-expanded={open} onClick={() => setOpen(!open)}>
      <span>{label || 'Select'}</span>
    </button>
    <select {...props} ref={select} disabled={disabled} hidden tabIndex={-1} aria-hidden="true">{children}</select>
    {open && <div className="theme-select-options">
      {options.map(option => <button key={option.value} type="button" disabled={option.disabled}
        aria-pressed={option.label === label} onClick={() => choose(option.value)}>{option.label}</button>)}
    </div>}
  </div>;
}
