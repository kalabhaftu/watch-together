'use client';

import { ThemeSelect } from '../../ui/theme-select';

export function PlaybackSpeedMenu({ value, rates, disabled, onChange }: {
  value: string; rates: string[]; disabled: boolean; onChange(value: string): void;
}) {
  const options = rates.includes(value) ? rates : [...rates, value].sort((left, right) => Number(left) - Number(right));

  return <div className="playback-speed-menu">
    <ThemeSelect aria-label="Playback speed" value={value} disabled={disabled}
      onChange={event => onChange(event.currentTarget.value)}>
      {options.map(rate => <option key={rate} value={rate}>{rate}×</option>)}
    </ThemeSelect>
  </div>;
}
