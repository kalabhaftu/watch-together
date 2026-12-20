import { ViewIcon, ViewOffIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState, type ComponentProps } from 'react';

export function PasswordInput({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  const [visible, setVisible] = useState(false);
  const action = visible ? 'Hide' : 'Show';
  return (
    <div className="auth-password">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
      />
      <button
        type="button"
        aria-label={action + ' ' + label}
        aria-controls={props.id}
        title={action + ' ' + label}
        onClick={() => setVisible(!visible)}
      >
        <HugeiconsIcon icon={visible ? ViewOffIcon : ViewIcon} size={20} aria-hidden />
      </button>
    </div>
  );
}
