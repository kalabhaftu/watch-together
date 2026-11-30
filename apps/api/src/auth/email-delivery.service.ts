import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

export type EmailDelivery =
  | { kind: 'resend'; apiKey: string; from: string; webUrl: URL }
  | { kind: 'development-link'; webUrl: URL };

type EmailDeliveryFailure = { status: number | null };

function canonicalWebUrl(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const development = process.env.NODE_ENV === 'development';
    const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (
      (url.protocol !== 'https:' && !(development && localHost && url.protocol === 'http:')) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function safeEmailFailure(error: unknown): EmailDeliveryFailure {
  if (typeof error !== 'object' || error === null || !('status' in error)) return { status: null };
  return typeof error.status === 'number' && Number.isInteger(error.status)
    ? { status: error.status }
    : { status: null };
}

@Injectable()
export class EmailDeliveryService {
  private readonly logger = new Logger(EmailDeliveryService.name);

  getDelivery(): EmailDelivery {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.EMAIL_FROM?.trim();
    const webUrl = canonicalWebUrl(process.env.WEB_URL);

    if (apiKey && from && webUrl) return { kind: 'resend', apiKey, from, webUrl };
    if (process.env.NODE_ENV === 'development' && process.env.AUTH_DEV_EMAIL_LINKS === 'true' && webUrl) {
      return { kind: 'development-link', webUrl };
    }
    throw new ServiceUnavailableException('Email verification is not configured.');
  }

  async sendVerificationEmail(
    email: string,
    verificationUrl: URL,
    delivery: Extract<EmailDelivery, { kind: 'resend' }>,
  ): Promise<void> {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${delivery.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: delivery.from,
          to: [email],
          subject: 'Verify your Watch account',
          text: `Use this link to verify your email address: ${verificationUrl.toString()}`,
          html: `<p>Use the link below to verify your email address.</p><p><a href="${verificationUrl.toString()}">Verify email</a></p><p>This link expires in 30 minutes.</p>`,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) {
        const status = response.status;
        await response.body?.cancel().catch(() => undefined);
        this.logger.warn(`Verification email delivery failed (HTTP ${status}).`);
      } else {
        await response.body?.cancel().catch(() => undefined);
      }
    } catch (error) {
      const failure = safeEmailFailure(error);
      this.logger.warn(
        `Verification email delivery failed${failure.status ? ` (HTTP ${failure.status})` : ''}.`,
      );
    }
  }
}
