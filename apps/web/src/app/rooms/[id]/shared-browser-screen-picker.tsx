import { ThemeSelect } from '../../ui/theme-select';
import { isSharedBrowserScreenPreset, type SharedBrowserScreenPreset } from '../../../../../../packages/contracts/shared-browser';
import styles from './shared-browser-panel.module.css';

export type SharedBrowserScreenChoice = 'default' | '960x540@15';

export function SharedBrowserScreenPicker({
  value,
  onChange,
  disabled,
}: {
  value: SharedBrowserScreenChoice;
  onChange: (value: SharedBrowserScreenChoice) => void;
  disabled: boolean;
}) {
  function selectScreen(value: string) {
    if (value === 'default') onChange(value);
    else if (isSharedBrowserScreenPreset(value) && value === '960x540@15') onChange(value);
  }

  return (
    <div className={styles.controllerPicker}>
      <label htmlFor="shared-browser-screen">Browser display quality</label>
      <ThemeSelect id="shared-browser-screen" value={value} onChange={(event) => selectScreen(event.currentTarget.value)} disabled={disabled}>
        <option value="default">Server default</option>
        <option value="960x540@15">Low bandwidth · 540p, 15 fps</option>
      </ThemeSelect>
    </div>
  );
}

export function screenPresetForChoice(choice: SharedBrowserScreenChoice): SharedBrowserScreenPreset | undefined {
  return choice === 'default' ? undefined : choice;
}
