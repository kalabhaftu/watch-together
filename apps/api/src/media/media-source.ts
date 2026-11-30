import { BadRequestException } from '@nestjs/common';

export type CreateMediaSourceInput = { sourceUrl: string; title?: string };
export type NormalizedMediaSource = { sourceUrl: string; title: string };

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  return value as Record<string, unknown>;
}

export function parseMediaSourceInput(value: unknown): CreateMediaSourceInput {
  const body = asObject(value);
  const keys = Object.keys(body);
  if (
    !Object.hasOwn(body, 'sourceUrl') ||
    keys.some((key) => key !== 'sourceUrl' && key !== 'title')
  ) {
    throw new BadRequestException('Provide a media URL and an optional title.');
  }

  const sourceUrl = body.sourceUrl;
  if (
    typeof sourceUrl !== 'string' ||
    !sourceUrl.trim() ||
    Buffer.byteLength(sourceUrl, 'utf8') > 2_048 ||
    /[\u0000-\u001f\u007f-\u009f]/u.test(sourceUrl)
  ) {
    throw new BadRequestException('The media URL is invalid.');
  }

  let title: string | undefined;
  if (Object.hasOwn(body, 'title')) {
    if (typeof body.title !== 'string') throw new BadRequestException('Title must be text.');
    title = body.title;
    const trimmed = title.trim();
    if (
      trimmed &&
      (Array.from(trimmed).length > 120 ||
        Buffer.byteLength(trimmed, 'utf8') > 480 ||
        /[\u0000-\u001f\u007f-\u009f]/u.test(trimmed))
    ) {
      throw new BadRequestException('Title must be plain text up to 120 characters.');
    }
  }

  return { sourceUrl, ...(title === undefined ? {} : { title }) };
}

export function normalizeMediaSource(input: CreateMediaSourceInput): NormalizedMediaSource {
  if (Buffer.byteLength(input.sourceUrl, 'utf8') > 2_048 || /[\u0000-\u001f\u007f-\u009f]/u.test(input.sourceUrl)) {
    throw new BadRequestException('The media URL is invalid.');
  }

  let url: URL;
  try {
    url = new URL(input.sourceUrl);
  } catch {
    throw new BadRequestException('The media URL must be an absolute HTTPS URL.');
  }

  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const allowedProtocol = url.protocol === 'https:' ||
    (process.env.NODE_ENV === 'development' && localHost && url.protocol === 'http:');
  if (!allowedProtocol || !url.hostname || url.username || url.password) {
    throw new BadRequestException('The media URL must use HTTPS and cannot include credentials.');
  }

  const title = normalizeTitle(input.title, url);
  return { sourceUrl: url.toString(), title };
}

function normalizeTitle(value: string | undefined, url: URL): string {
  if (value !== undefined) {
    const title = value.trim();
    if (
      title &&
      Array.from(title).length <= 120 &&
      Buffer.byteLength(title, 'utf8') <= 480 &&
      !/[\u0000-\u001f\u007f-\u009f]/u.test(title)
    ) {
      return title;
    }
    if (title) throw new BadRequestException('Title must be plain text up to 120 characters.');
  }

  const pathPart = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
  let inferred = '';
  try {
    inferred = decodeURIComponent(pathPart)
      .replace(/\.[a-z0-9]{1,8}$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/[\u0000-\u001f\u007f-\u009f]/gu, '')
      .trim();
  } catch {
    inferred = '';
  }
  const bounded = Array.from(inferred).slice(0, 120).join('');
  return bounded || Array.from(url.hostname).slice(0, 120).join('');
}
