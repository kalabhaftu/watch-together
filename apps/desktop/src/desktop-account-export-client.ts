import { invoke } from '@tauri-apps/api/core';
import { readAccountExportV10, type AccountExportV10Response } from '../../../packages/contracts/account-export-discovery-privacy';

export class DesktopAccountExportError extends Error {
  constructor(message: string, readonly status: number | null) {
    super(message);
    this.name = 'DesktopAccountExportError';
  }
}

function readHttpStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null) return null;
  if ('status' in error && typeof error.status === 'number') return error.status;
  if ('statusCode' in error && typeof error.statusCode === 'number') return error.statusCode;
  if ('response' in error && typeof error.response === 'object' && error.response !== null &&
    'status' in error.response && typeof error.response.status === 'number') {
    return error.response.status;
  }
  return null;
}

function downloadAccountExport(data: AccountExportV10Response): void {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = 'watch-account-export-v10.json';
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
}

export async function downloadDesktopAccountExport(): Promise<void> {
  let response: unknown;
  try {
    response = await invoke<unknown>('desktop_export_account_data');
  } catch (error) {
    throw new DesktopAccountExportError('Account export request failed.', readHttpStatus(error));
  }

  const exportData = readAccountExportV10(response);
  if (!exportData) {
    throw new DesktopAccountExportError('The account service returned invalid export data.', null);
  }

  try {
    downloadAccountExport(exportData);
  } catch {
    throw new DesktopAccountExportError('The account export could not be saved by this device.', null);
  }
}
