import { ThemeSelect } from '../../ui/theme-select';
import { isSharedBrowserScreenPreset, type SharedBrowserScreenPreset } from '../../../../../../packages/contracts/shared-browser';
import styles from './shared-browser-panel.module.css';

export type SharedBrowserScreenChoice = 'default' | SharedBrowserScreenPreset;

const FALLBACK_PRESETS: readonly SharedBrowserScreenPreset[] = ['960x540@15'];
const PRESET_LABELS: Record<SharedBrowserScreenPreset, string> = {
  '960x540@15': 'Low bandwidth · 540p, 15 fps',
  '1280x720@30': 'HD · 720p, 30 fps',
  '1920x1080@30': 'Full HD · 1080p, 30 fps',
};

export function SharedBrowserScreenPicker({
  value,
  onChange,
  disabled,
  presets,
}: {
  value: SharedBrowserScreenChoice;
  onChange: (value: SharedBrowserScreenChoice) => void;
  disabled: boolean;
  presets: readonly SharedBrowserScreenPreset[] | null;
}) {
  function selectScreen(value: string) {
    if (value === 'default') onChange(value);
    else if (isSharedBrowserScreenPreset(value) && (presets ?? FALLBACK_PRESETS).includes(value)) onChange(value);
  }

  return (
    <div className={styles.controllerPicker}>
      <label htmlFor="shared-browser-screen">Browser display quality</label>
      <ThemeSelect id="shared-browser-screen" value={value} onChange={(event) => selectScreen(event.currentTarget.value)} disabled={disabled}>
        <option value="default">Server default</option>
        {(presets ?? FALLBACK_PRESETS).map((preset) => <option key={preset} value={preset}>{PRESET_LABELS[preset]}</option>)}
      </ThemeSelect>
    </div>
  );
}

export function availableScreenChoice(
  choice: SharedBrowserScreenChoice,
  presets: readonly SharedBrowserScreenPreset[] | null,
): SharedBrowserScreenChoice {
  return choice === 'default' || (presets ?? FALLBACK_PRESETS).includes(choice) ? choice : 'default';
}

export function screenPresetForChoice(choice: SharedBrowserScreenChoice): SharedBrowserScreenPreset | undefined {
  return choice === 'default' ? undefined : choice;
}
