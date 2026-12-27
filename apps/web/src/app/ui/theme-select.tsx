'use client';

import type { SelectHTMLAttributes } from 'react';

/** A native select keeps its menu above scroll containers and supports touch and keyboards. */
export function ThemeSelect({ children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <div className="theme-select"><select {...props}>{children}</select></div>;
}
