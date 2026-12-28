import { createHash } from 'node:crypto';

export type ConditionalJsonReply = {
  header(name: string, value: string): ConditionalJsonReply;
  code(status: number): ConditionalJsonReply;
  send(body?: string): unknown;
};

const MAX_VALIDATOR_HEADER_BYTES = 8_192;
const MAX_HASHED_JSON_BYTES = 1_048_576;

/** Compare entity tags weakly for a GET, ignoring malformed or oversized headers. */
function matchesIfNoneMatch(header: string | string[] | undefined, tag: string): boolean {
  const value = Array.isArray(header) ? header.join(',') : header;
  if (!value || Buffer.byteLength(value) > MAX_VALIDATOR_HEADER_BYTES) return false;
  if (value.trim() === '*') return true;

  // A comma is legal inside an opaque tag, so splitting on commas is unsafe.
  const entityTag = /(?:W\/)?"[\x21\x23-\x7e\x80-\xff]*"/y;
  let position = 0;
  let matched = false;
  while (position < value.length) {
    while (value[position] === ' ' || value[position] === '\t') position++;
    entityTag.lastIndex = position;
    const token = entityTag.exec(value);
    if (!token) return false;
    const strongTag = token[0].startsWith('W/') ? token[0].slice(2) : token[0];
    if (strongTag === tag.slice(2)) matched = true;
    position = entityTag.lastIndex;
    while (value[position] === ' ' || value[position] === '\t') position++;
    if (position === value.length) return matched;
    if (value[position++] !== ',') return false;
    if (position === value.length) return false;
  }
  return false;
}

/**
 * Send a previously authorized JSON result. The caller must finish authorization
 * and loading before invoking this helper, including for conditional requests.
 */
export function sendPrivateConditionalJson(
  reply: ConditionalJsonReply,
  ifNoneMatch: string | string[] | undefined,
  result: unknown,
): unknown {
  const json = JSON.stringify(result);
  if (json === undefined) throw new Error('Conditional JSON response is missing.');
  reply.header('Cache-Control', 'private, no-store').header('Vary', 'Cookie');
  if (Buffer.byteLength(json) <= MAX_HASHED_JSON_BYTES) {
    const tag = 'W/"' + createHash('sha256').update(json).digest('hex') + '"';
    reply.header('ETag', tag);
    if (matchesIfNoneMatch(ifNoneMatch, tag)) return reply.code(304).send();
  }
  return reply.code(200).header('Content-Type', 'application/json; charset=utf-8').send(json);
}
