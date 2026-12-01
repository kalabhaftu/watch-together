import { Injectable, ServiceUnavailableException } from '@nestjs/common';

export type LiveKitServerConfiguration = {
  mediaUrl: string;
  adminUrl: string;
  apiKey: string;
  apiSecret: string;
};

const LIVEKIT_CREDENTIAL_PATTERN = /^[\x21-\x7e]{1,512}$/;

function unavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException('Live media is not available.');
}

function isLocalHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/\.$/u, '');
  return normalized === 'localhost' ||
    normalized === '0.0.0.0' ||
    /^127(?:\.\d{1,3}){3}$/u.test(normalized) ||
    normalized === '[::1]' ||
    normalized === '::1';
}

@Injectable()
export class RoomLiveKitConfigService {
  optional(): LiveKitServerConfiguration | null {
    const rawUrl = process.env.LIVEKIT_URL?.trim() ?? '';
    const apiKey = process.env.LIVEKIT_API_KEY?.trim() ?? '';
    const apiSecret = process.env.LIVEKIT_API_SECRET?.trim() ?? '';
    if (!rawUrl && !apiKey && !apiSecret) return null;

    if (
      !rawUrl ||
      !apiKey ||
      !apiSecret ||
      rawUrl.length > 2_048 ||
      apiKey.length > 512 ||
      !LIVEKIT_CREDENTIAL_PATTERN.test(apiKey) ||
      !LIVEKIT_CREDENTIAL_PATTERN.test(apiSecret)
    ) {
      throw unavailable();
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw unavailable();
    }

    if (
      !parsed.hostname ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      parsed.pathname !== '/'
    ) {
      throw unavailable();
    }

    const developmentLocal = process.env.NODE_ENV === 'development' && isLocalHost(parsed.hostname);
    const isDevelopmentHttp = developmentLocal && parsed.protocol === 'http:';
    const isDevelopmentWebSocket = developmentLocal && parsed.protocol === 'ws:';
    const isSecureWebSocket = parsed.protocol === 'wss:' && !isLocalHost(parsed.hostname);
    if (!isDevelopmentHttp && !isDevelopmentWebSocket && !isSecureWebSocket) throw unavailable();

    const mediaProtocol = parsed.protocol === 'http:' ? 'ws:' : parsed.protocol;
    const adminProtocol = parsed.protocol === 'wss:' ? 'https:' : 'http:';
    const host = parsed.host;
    return {
      mediaUrl: `${mediaProtocol}//${host}`,
      adminUrl: `${adminProtocol}//${host}`,
      apiKey,
      apiSecret,
    };
  }

  required(): LiveKitServerConfiguration {
    const configuration = this.optional();
    if (!configuration) throw unavailable();
    return configuration;
  }
}
