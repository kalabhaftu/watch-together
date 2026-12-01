import { useState, type FormEvent } from 'react';
import { isValidDesktopRoomPassword } from './desktop-room-password-contract';

type DesktopRoomPasswordPromptProps = {
  inputId: string;
  disabled: boolean;
  submitLabel: string;
  onSubmit(password: string): void | Promise<void>;
};

export function DesktopRoomPasswordPrompt({ inputId, disabled, submitLabel, onSubmit }: DesktopRoomPasswordPromptProps) {
  const [password, setPassword] = useState('');
  const valid = isValidDesktopRoomPassword(password);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || disabled) return;
    try {
      await onSubmit(password);
    } finally {
      setPassword('');
    }
  }

  return (
    <form className="desktop-room-password-prompt" onSubmit={(event) => void submit(event)}>
      <label className="field-label" htmlFor={inputId}>Room password</label>
      <input
        id={inputId}
        type="password"
        autoComplete="off"
        required
        value={password}
        onChange={(event) => setPassword(Array.from(event.currentTarget.value).slice(0, 128).join(''))}
        aria-describedby={`${inputId}-hint`}
      />
      <p id={`${inputId}-hint`} className="field-hint">Enter 8–128 characters. Your password stays in this form.</p>
      <button className="secondary-button full-width" type="submit" disabled={disabled || !valid}>{submitLabel}</button>
    </form>
  );
}
