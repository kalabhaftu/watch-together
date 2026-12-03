import type { FormEventHandler } from 'react';

type DesktopCustomStatusSettingsProps = {
  value: string;
  savedValue: string | null;
  message: string;
  loading: boolean;
  saving: boolean;
  canEdit: boolean;
  onChange(value: string): void;
  onSave: FormEventHandler<HTMLFormElement>;
  onClear(): void;
};

export function DesktopCustomStatusSettings({
  value,
  savedValue,
  message,
  loading,
  saving,
  canEdit,
  onChange,
  onSave,
  onClear,
}: DesktopCustomStatusSettingsProps) {
  const disabled = loading || saving || !canEdit;

  return (
    <section className="account-privacy-settings" aria-labelledby="custom-status-title">
      <div>
        <p className="eyebrow">Social</p>
        <h3 id="custom-status-title">Custom status</h3>
      </div>
      <form className="desktop-custom-status-form" onSubmit={onSave}>
        <label className="field-label" htmlFor="desktop-custom-status">Status message</label>
        <input
          id="desktop-custom-status"
          autoComplete="off"
          maxLength={160}
          aria-describedby="desktop-custom-status-hint desktop-custom-status-count"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        <p className="field-hint" id="desktop-custom-status-hint">Up to 80 characters. Friends and people in your current rooms can see it when presence visibility is on.</p>
        <p className="field-hint" id="desktop-custom-status-count" aria-live="polite">{Array.from(value).length} / 80</p>
        {message ? <p className="presence-setting-status" role="status" aria-live="polite">{message}</p> : null}
        <div className="desktop-custom-status-actions">
          <button
            className="secondary-button"
            type="submit"
            disabled={disabled || value.trim() === (savedValue ?? '')}
          >
            {saving ? 'Saving…' : 'Save status'}
          </button>
          <button
            className="text-button"
            type="button"
            onClick={onClear}
            disabled={loading || saving || savedValue === null}
          >
            Clear status
          </button>
        </div>
      </form>
    </section>
  );
}
