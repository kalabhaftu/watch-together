import { readAccountExportV9, type AccountExportV9Response } from './account-export-security-notifications';

export type AccountExportV10Response = Omit<AccountExportV9Response, 'formatVersion' | 'account'> & {
  formatVersion: 10;
  account: Omit<AccountExportV9Response['account'], 'profile'> & {
    profile: AccountExportV9Response['account']['profile'] & { findableByUsername: boolean };
  };
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readAccountExportV10(value: unknown): AccountExportV10Response | null {
  if (!record(value) || value.formatVersion !== 10 || !record(value.account) || !record(value.account.profile) ||
      typeof value.account.profile.findableByUsername !== 'boolean') return null;
  const { findableByUsername, ...profile } = value.account.profile;
  const base = readAccountExportV9({ ...value, formatVersion: 9, account: { ...value.account, profile } });
  if (!base) return null;
  return { ...base, formatVersion: 10, account: {
    ...base.account, profile: { ...base.account.profile, findableByUsername },
  } };
}
