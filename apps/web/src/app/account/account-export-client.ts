import { readValidatedAccountExportFile } from './account-export-file-validation';

export class AccountExportRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'AccountExportRequestError';
  }
}

export async function downloadAccountExportFile(): Promise<void> {
  let response: Response;
  try {
    response = await fetch('/api/account-export/v10', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(65_000),
    });
  } catch {
    throw new AccountExportRequestError('The account service could not be reached. Try again shortly.', 0);
  }

  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      // Keep the response message generic if the proxy returned no JSON body.
    }
    const message = typeof payload === 'object' && payload !== null && 'message' in payload &&
      typeof payload.message === 'string'
      ? payload.message
      : 'The account export could not be created. Try again later.';
    throw new AccountExportRequestError(message, response.status);
  }

  let blob: Blob;
  try {
    blob = await readValidatedAccountExportFile(response);
  } catch {
    throw new AccountExportRequestError('The account service returned an invalid or incomplete export.', 502);
  }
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
