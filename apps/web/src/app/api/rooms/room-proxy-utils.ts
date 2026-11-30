import { isPlainMediaTitle, normalizeMediaUrl } from '../../media-source';

export type ProxyValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; message: string };

export const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function stringField(value: Record<string, unknown>, field: string, maxLength = 256): string | null {
  const fieldValue = value[field];
  return typeof fieldValue === 'string' && fieldValue.length > 0 && fieldValue.length <= maxLength
    ? fieldValue
    : null;
}

export function titleField(value: unknown): string | null {
  return isPlainMediaTitle(value) ? value : null;
}

export function dateField(value: Record<string, unknown>, field: string): string | null {
  const result = stringField(value, field, 40);
  return result && Number.isFinite(Date.parse(result)) ? result : null;
}

export function safeMediaUrl(value: unknown): string | null {
  return normalizeMediaUrl(value);
}
