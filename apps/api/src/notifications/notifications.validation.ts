import { BadRequestException } from '@nestjs/common';
import type { NotificationPreferences } from './notification.contracts.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PAGES = 100;

export function notificationListInput(value: unknown) {
  const query = asObject(value, 'Notification pagination parameters are invalid.');
  if (Object.keys(query).some((key) => key !== 'page' && key !== 'includeScreenings' && key !== 'includeCalls' && key !== 'includeMedia' && key !== 'includeSecurity')) {
    throw new BadRequestException('Notification pagination parameters are invalid.');
  }
  const includeScreenings = screeningOptIn(query);
  const includeCalls = callsOptIn(query);
  const includeMedia = mediaOptIn(query);
  const includeSecurity = securityOptIn(query);
  const pageValue = query.page;
  if (pageValue === undefined) return { page: 1, includeScreenings, includeCalls, includeMedia, includeSecurity };
  if (typeof pageValue !== 'string' || !/^[1-9]\d{0,2}$/.test(pageValue)) {
    throw new BadRequestException('Page must be between 1 and 100.');
  }
  const page = Number(pageValue);
  if (!Number.isSafeInteger(page) || page > MAX_PAGES) {
    throw new BadRequestException('Page must be between 1 and 100.');
  }
  return { page, includeScreenings, includeCalls, includeMedia, includeSecurity };
}

function securityOptIn(query: Record<string, unknown>): boolean {
  if (query.includeSecurity !== undefined && query.includeSecurity !== '1') {
    throw new BadRequestException('Account security notification opt-in is invalid.');
  }
  return query.includeSecurity === '1';
}

function mediaOptIn(query: Record<string, unknown>): boolean {
  if (query.includeMedia !== undefined && query.includeMedia !== '1') {
    throw new BadRequestException('Media notification opt-in is invalid.');
  }
  return query.includeMedia === '1';
}

function screeningOptIn(query: Record<string, unknown>): boolean {
  if (query.includeScreenings !== undefined && query.includeScreenings !== '1') {
    throw new BadRequestException('Screening notification opt-in is invalid.');
  }
  return query.includeScreenings === '1';
}

function callsOptIn(query: Record<string, unknown>): boolean {
  if (query.includeCalls !== undefined && query.includeCalls !== '1') {
    throw new BadRequestException('Call notification opt-in is invalid.');
  }
  return query.includeCalls === '1';
}

export function notificationReadAllInput(value: unknown) {
  const query = asObject(value, 'Notification parameters are invalid.');
  if (Object.keys(query).some((key) => key !== 'includeScreenings' && key !== 'includeCalls' && key !== 'includeMedia' && key !== 'includeSecurity')) {
    throw new BadRequestException('Notification parameters are invalid.');
  }
  return { includeScreenings: screeningOptIn(query), includeCalls: callsOptIn(query), includeMedia: mediaOptIn(query), includeSecurity: securityOptIn(query) };
}

export function notificationPreferencesPatch(value: unknown): Partial<NotificationPreferences> {
  const body = asObject(value, 'A notification preference object is required.');
  const keys = Object.keys(body);
  if (keys.length === 0 || keys.some((key) =>
    key !== 'friendRequests' && key !== 'directMessages' && key !== 'roomMentions' && key !== 'roomInvitations')) {
    throw new BadRequestException('Provide one or more notification preferences.');
  }
  const changes: Partial<NotificationPreferences> = {};
  for (const key of keys) {
    const preference = body[key];
    if (typeof preference !== 'boolean') {
      throw new BadRequestException('Notification preferences must be booleans.');
    }
    if (key === 'friendRequests') changes.friendRequests = preference;
    if (key === 'directMessages') changes.directMessages = preference;
    if (key === 'roomMentions') changes.roomMentions = preference;
    if (key === 'roomInvitations') changes.roomInvitations = preference;
  }
  return changes;
}

export function rejectEmptyNotificationQuery(value: unknown): void {
  const query = asObject(value, 'This notification route does not accept query parameters.');
  if (Object.keys(query).length !== 0) {
    throw new BadRequestException('This notification route does not accept query parameters.');
  }
}

export function rejectEmptyNotificationBody(value: unknown): void {
  if (value !== undefined) throw new BadRequestException('This notification route does not accept a body.');
}

export function notificationId(value: string): string {
  if (!UUID_PATTERN.test(value)) throw new BadRequestException('Notification identifier is invalid.');
  return value.toLowerCase();
}

function asObject(value: unknown, message: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException(message);
  }
  return value as Record<string, unknown>;
}
