'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type SelectHTMLAttributes } from 'react';

type Option = { value: string; label: string; disabled: boolean };

export function ThemeSelect({ children, id, disabled, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  const select = useRef<HTMLSelectElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [options, setOptions] = useState<Option[]>([]);
  const [selected, setSelected] = useState(-1);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const typeahead = useRef({ text: '', time: 0 });

  function syncOptions() {
    const element = select.current;
    if (!element) return;
    setOptions(Array.from(element.options, option => ({
      value: option.value,
      label: option.label,
      disabled: option.disabled || (option.parentElement instanceof HTMLOptGroupElement && option.parentElement.disabled),
    })));
    setSelected(element.selectedIndex);
    if (element.validity.valid) setInvalid(false);
  }

  useLayoutEffect(() => { syncOptions(); }, [children, props.value, props.defaultValue]);
  useEffect(() => {
    const form = select.current?.form;
    const reset = () => requestAnimationFrame(syncOptions);
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, [props.form]);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);

  useLayoutEffect(() => {
    if (!open || !popup.current || !trigger.current) return;
    const menu = popup.current;
    const button = trigger.current;
    if (typeof menu.showPopover === 'function') menu.showPopover();
    const position = () => {
      const anchor = button.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const height = window.innerHeight;
      const margin = 8;
      menu.style.minWidth = Math.min(anchor.width, Math.max(0, width - margin * 2)) + 'px';
      const bounds = menu.getBoundingClientRect();
      const naturalHeight = menu.scrollHeight + 2;
      const below = Math.max(0, height - anchor.bottom - margin * 2);
      const above = Math.max(0, anchor.top - margin * 2);
      const upwards = below < Math.min(naturalHeight, 240) && above > below;
      const available = upwards ? above : below;
      menu.style.maxHeight = Math.max(0, available) + 'px';
      menu.style.left = Math.max(margin, Math.min(anchor.left, width - bounds.width - margin)) + 'px';
      const actualHeight = Math.min(naturalHeight, available);
      menu.style.top = (upwards ? anchor.top - actualHeight - margin : anchor.bottom + margin) + 'px';
    };
    position();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const scroll = (event: Event) => { if (event.target !== menu) position(); };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', scroll, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', scroll, true);
      if (menu.isConnected && typeof menu.hidePopover === 'function' && menu.matches(':popover-open')) menu.hidePopover();
    };
  }, [open]);

  useLayoutEffect(() => {
    const menu = popup.current;
    const option = menu?.children[active] as HTMLElement | undefined;
    if (!menu || !option) return;
    const top = option.offsetTop;
    if (top < menu.scrollTop) menu.scrollTop = top;
    else if (top + option.offsetHeight > menu.scrollTop + menu.clientHeight)
      menu.scrollTop = top + option.offsetHeight - menu.clientHeight;
  }, [active, open]);

  function show(index = selected) {
    if (disabled) return;
    const first = options.findIndex(option => !option.disabled);
    setActive(index >= 0 && !options[index]?.disabled ? index : first);
    setOpen(true);
  }

  function choose(index: number) {
    const element = select.current;
    const option = options[index];
    if (!element || !option || option.disabled) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    setter?.call(element, option.value);
    element.dispatchEvent(new Event('change', { bubbles: true }));
    setOpen(false);
    trigger.current?.focus();
    requestAnimationFrame(syncOptions);
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault(); event.stopPropagation(); setOpen(false); return;
    }
    if (event.key === 'Tab') { setOpen(false); return; }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(active); else show();
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const enabled = options.flatMap((option, index) => option.disabled ? [] : [index]);
      if (!enabled.length) return;
      if (!open) { show(event.key === 'End' ? enabled[enabled.length - 1] : event.key === 'Home' ? enabled[0] : selected); return; }
      const index = enabled.indexOf(active);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length;
      setActive(enabled[next]);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      const text = (now - typeahead.current.time < 700 ? typeahead.current.text : '') + event.key.toLowerCase();
      typeahead.current = { text, time: now };
      const index = options.findIndex(option => !option.disabled && option.label.toLowerCase().startsWith(text));
      if (index >= 0) { event.preventDefault(); if (open) setActive(index); else show(index); }
    }
  }

  return <div className="theme-select" ref={root} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
  }}>
    <button ref={trigger} id={id} type="button" className="theme-select-trigger" role="combobox"
      aria-label={props['aria-label']} aria-labelledby={props['aria-labelledby']}
      aria-expanded={open} aria-controls={open ? listId : undefined}
      aria-activedescendant={open && active >= 0 ? listId + '-' + active : undefined}
      aria-invalid={invalid || undefined} aria-required={props.required || undefined} disabled={disabled}
      onKeyDown={keyDown} onClick={() => open ? setOpen(false) : show()}>
      {options[selected]?.label || 'Select'}
    </button>
    <select {...props} ref={select} hidden tabIndex={-1} aria-hidden="true" disabled={disabled}
      onChange={event => { props.onChange?.(event); setSelected(event.currentTarget.selectedIndex); setInvalid(false); }}
      onInvalid={event => { event.preventDefault(); setInvalid(true); trigger.current?.focus(); props.onInvalid?.(event); }}>
      {children}
    </select>
    {open && <div ref={popup} id={listId} popover="manual" className="theme-select-options" role="listbox">
      {options.map((option, index) => <div key={index} id={listId + '-' + index} role="option"
        aria-selected={index === selected} aria-disabled={option.disabled || undefined}
        data-active={index === active || undefined}
        onMouseDown={event => event.preventDefault()} onMouseMove={() => { if (!option.disabled) setActive(index); }}
        onClick={event => {
          event.preventDefault();
          event.stopPropagation();
          choose(index);
        }}>{option.label}</div>)}
    </div>}
    {invalid && <span className="field-hint" role="alert">Choose an option.</span>}
  </div>;
}
