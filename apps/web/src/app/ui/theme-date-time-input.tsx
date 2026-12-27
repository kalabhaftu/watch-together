'use client';

import { useState } from 'react';
import styles from './theme-date-time-input.module.css';

const weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const pad = (number: number) => String(number).padStart(2, '0');
const dateText = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return dateText(date) === value ? date : null;
}

function firstOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function ThemeDateTimeInput({ id, value, onChange, disabled, required }: {
  id: string; value: string; onChange(value: string): void; disabled?: boolean; required?: boolean;
}) {
  const [date = '', time = ''] = value.split('T');
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => firstOfMonth(new Date()));
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();

  function update(nextDate: string, nextTime: string) {
    onChange(nextDate || nextTime ? `${nextDate}T${nextTime}` : '');
  }

  function moveMonth(offset: number) {
    setMonth(current => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  }

  return <div className={styles.control} onKeyDown={event => {
    if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); }
  }}>
    <div className={styles.fields}>
      <input id={id} type="text" placeholder="YYYY-MM-DD" value={date} disabled={disabled}
        required={required} pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}" autoComplete="off"
        onChange={event => update(event.currentTarget.value, time)} />
      <button type="button" disabled={disabled} aria-expanded={open} aria-label="Choose date"
        onClick={() => { if (!open) setMonth(firstOfMonth(parseDate(date) ?? new Date())); setOpen(!open); }}>
        Calendar
      </button>
      <input type="text" aria-label="Local time" placeholder="HH:mm" value={time} disabled={disabled}
        required={required} pattern="([01][0-9]|2[0-3]):[0-5][0-9]" autoComplete="off"
        onChange={event => update(date, event.currentTarget.value)} />
    </div>
    {open && !disabled && <div className={styles.calendar} aria-label="Choose a date">
      <div className={styles.header}>
        <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)}>‹</button>
        <strong>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
        <button type="button" aria-label="Next month" onClick={() => moveMonth(1)}>›</button>
      </div>
      <div className={styles.days}>
        {weekdays.map(day => <span key={day}>{day}</span>)}
        {Array.from({ length: month.getDay() }, (_, index) => <span key={`blank-${index}`} />)}
        {Array.from({ length: days }, (_, index) => {
          const day = new Date(month.getFullYear(), month.getMonth(), index + 1);
          const text = dateText(day);
          return <button key={text} type="button" aria-label={day.toLocaleDateString()}
            aria-pressed={date === text} onClick={() => { update(text, time); setOpen(false); }}>
            {index + 1}
          </button>;
        })}
      </div>
    </div>}
  </div>;
}
