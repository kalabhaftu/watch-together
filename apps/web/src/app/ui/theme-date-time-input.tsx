'use client';

import { useState } from 'react';
import styles from './theme-date-time-input.module.css';

const pad = (part: number) => String(part).padStart(2, '0');

function dateString(date: Date) {
  return `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T12:00:00');
  return Number.isFinite(date.getTime()) && dateString(date) === value ? date : null;
}

export function ThemeDateTimeInput({ id, value, onChange, disabled, required }: {
  id: string; value: string; onChange(value: string): void; disabled?: boolean; required?: boolean;
}) {
  const [date = '', time = ''] = value.split('T');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [month, setMonth] = useState(() => new Date());

  function update(nextDate: string, nextTime: string) {
    onChange(nextDate || nextTime ? `${nextDate}T${nextTime}` : '');
  }

  function toggleCalendar() {
    if (!calendarOpen) setMonth(parseDate(date) ?? new Date());
    setCalendarOpen(!calendarOpen);
  }

  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const today = dateString(new Date());
  return <div className={styles.fields}>
    <div className={styles.dateField} data-open={calendarOpen && !disabled || undefined} onKeyDown={event => {
      if (event.key === 'Escape' && calendarOpen) {
        event.preventDefault();
        event.stopPropagation();
        setCalendarOpen(false);
        document.getElementById(id + '-calendar-toggle')?.focus();
      }
    }}>
      <div className={styles.dateEntry}>
        <input id={id} type="text" value={date} placeholder="YYYY-MM-DD" inputMode="text"
          pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}" disabled={disabled} required={required}
          onChange={event => update(event.currentTarget.value, time)}
          onBlur={event => event.currentTarget.setCustomValidity(date && !parseDate(date) ? 'Enter a date as YYYY-MM-DD.' : '')}
          onInput={event => event.currentTarget.setCustomValidity('')} />
        <button id={id + '-calendar-toggle'} type="button" disabled={disabled} aria-label="Choose date"
          aria-expanded={calendarOpen && !disabled} onClick={toggleCalendar}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18" />
          </svg>
        </button>
      </div>
      {calendarOpen && !disabled && <div className={styles.calendar} aria-label="Choose date">
        <div className={styles.monthHeader}>
          <button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button>
          <strong aria-live="polite">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
          <button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button>
        </div>
        <div className={styles.days}>
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => <span key={day}>{day}</span>)}
          {Array.from({ length: first.getDay() }, (_, index) => <span key={'empty-' + index} />)}
          {Array.from({ length: days }, (_, index) => {
            const day = new Date(month.getFullYear(), month.getMonth(), index + 1);
            const value = dateString(day);
            return <button type="button" key={value} aria-label={day.toLocaleDateString(undefined, { dateStyle: 'full' })}
              aria-pressed={date === value} data-today={today === value || undefined} onClick={() => {
                update(value, time);
                setCalendarOpen(false);
                document.getElementById(id + '-calendar-toggle')?.focus();
              }}>{index + 1}</button>;
          })}
        </div>
      </div>}
    </div>
    <input type="text" aria-label="Local time" value={time} placeholder="HH:mm" maxLength={5}
      pattern="([01][0-9]|2[0-3]):[0-5][0-9]" disabled={disabled} required={required}
      onChange={event => update(date, event.currentTarget.value)} />
  </div>;
}
