'use client';

import styles from './theme-date-time-input.module.css';

export function ThemeDateTimeInput({ id, value, onChange, disabled, required }: {
  id: string; value: string; onChange(value: string): void; disabled?: boolean; required?: boolean;
}) {
  const [date = '', time = ''] = value.split('T');

  function update(nextDate: string, nextTime: string) {
    onChange(nextDate || nextTime ? `${nextDate}T${nextTime}` : '');
  }

  return <div className={styles.fields}>
    <input id={id} type="date" value={date} disabled={disabled} required={required}
      onChange={event => update(event.currentTarget.value, time)} />
    <input type="time" aria-label="Local time" value={time} disabled={disabled} required={required}
      onChange={event => update(date, event.currentTarget.value)} />
  </div>;
}
