import { BadRequestException } from '@nestjs/common';
import { isAccountCustomStatus } from '../../../../packages/contracts/account-settings.js';
import { asObject, requiredString } from './request-validation.js';
import {
  isDataSaverMode,
  isYouTubeControlsMode,
  type UpdateProfileInput,
  type UpdateSettingsInput,
} from './account-settings.contracts.js';

export function profileInput(value: unknown): UpdateProfileInput {
  const body = asObject(value);
  if (Object.keys(body).some((key) => key !== 'username' && key !== 'displayName')) {
    throw new BadRequestException('Only username and display name can be changed here.');
  }
  const input = {
    ...(body.username === undefined ? {} : { username: requiredString(body, 'username', 24) }),
    ...(body.displayName === undefined ? {} : { displayName: requiredString(body, 'displayName', 200) }),
  };
  if (input.username === undefined && input.displayName === undefined) {
    throw new BadRequestException('Provide a username or display name to update.');
  }
  return input;
}

export function settingsInput(value: unknown): UpdateSettingsInput {
  const body = asObject(value);
  const allowed = new Set(['showPresenceToFriends', 'customStatus', 'dataSaverMode', 'youtubeControlsMode']);
  if (
    Object.keys(body).length === 0 ||
    Object.keys(body).some((key) => !allowed.has(key)) ||
    (Object.hasOwn(body, 'showPresenceToFriends') && typeof body.showPresenceToFriends !== 'boolean') ||
    (Object.hasOwn(body, 'dataSaverMode') && !isDataSaverMode(body.dataSaverMode)) ||
    (Object.hasOwn(body, 'youtubeControlsMode') && !isYouTubeControlsMode(body.youtubeControlsMode))
  ) {
    throw new BadRequestException('Provide a valid account setting.');
  }

  let customStatus: string | null | undefined;
  if (Object.hasOwn(body, 'customStatus')) {
    if (body.customStatus === null) {
      customStatus = null;
    } else if (typeof body.customStatus === 'string') {
      customStatus = body.customStatus.trim();
      if (!customStatus) {
        customStatus = null;
      } else if (!isAccountCustomStatus(customStatus)) {
        throw new BadRequestException('Custom status must be plain text up to 80 characters.');
      }
    } else {
      throw new BadRequestException('Custom status must be text or null.');
    }
  }

  return {
    ...(Object.hasOwn(body, 'showPresenceToFriends') ? { showPresenceToFriends: body.showPresenceToFriends as boolean } : {}),
    ...(Object.hasOwn(body, 'customStatus') ? { customStatus } : {}),
    ...(Object.hasOwn(body, 'dataSaverMode') ? { dataSaverMode: body.dataSaverMode as UpdateSettingsInput['dataSaverMode'] } : {}),
    ...(Object.hasOwn(body, 'youtubeControlsMode') ? { youtubeControlsMode: body.youtubeControlsMode as UpdateSettingsInput['youtubeControlsMode'] } : {}),
  };
}
