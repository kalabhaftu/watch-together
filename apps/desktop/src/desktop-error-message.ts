type ErrorRecord = { message?: unknown; status?: unknown };

function isErrorRecord(value: unknown): value is ErrorRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readableDesktopError(error: unknown): string {
  if (typeof error === 'string' && error.length > 0 && error.length <= 240) return error;
  if (error instanceof Error && error.message) return error.message;
  if (isErrorRecord(error)) {
    if (typeof error.message === 'string' && error.message.length > 0 && error.message.length <= 240) {
      return error.message;
    }
    if (typeof error.status === 'number' && Number.isInteger(error.status)) {
      return `Request failed (HTTP ${error.status}). Check the connection and try again.`;
    }
  }
  return 'Unable to complete the request. Try again.';
}
