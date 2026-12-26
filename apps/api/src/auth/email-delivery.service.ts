import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { EmailOutboxKeyError, validateEmailOutboxKey } from './email-outbox-crypto.js';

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

    const localDevelopmentLink =
      process.env.NODE_ENV === 'development' &&
      process.env.AUTH_DEV_EMAIL_LINKS === 'true' &&
      webUrl &&
      ['localhost', '127.0.0.1', '[::1]'].includes(webUrl.hostname);
    if (localDevelopmentLink) return { kind: 'development-link', webUrl };

    if (apiKey && from && webUrl) {
      try {
        validateEmailOutboxKey();
      } catch (error) {
        if (error instanceof EmailOutboxKeyError) {
          throw new ServiceUnavailableException('Account email delivery is temporarily unavailable.');
        }
        throw error;
      }
      return { kind: 'resend', apiKey, from, webUrl };
    }
    throw new ServiceUnavailableException('Account email delivery is not configured.');
  }

  async sendVerificationEmail(
    email: string,
    verificationUrl: URL,
    delivery: Extract<EmailDelivery, { kind: 'resend' }>,
  ): Promise<boolean> {
    return this.sendLinkEmail(
      email,
      'Verify your Watch account',
      'Use this link to verify your email address:',
      'Verify email',
      verificationUrl,
      delivery,
    );
  }

  async sendPasswordResetEmail(
    email: string,
    resetUrl: URL,
    delivery: Extract<EmailDelivery, { kind: 'resend' }>,
  ): Promise<boolean> {
    return this.sendLinkEmail(
      email,
      'Reset your Watch account password',
      'Use this link to choose a new password:',
      'Reset password',
      resetUrl,
      delivery,
    );
  }

  async sendEmailChangeVerification(
    email: string,
    verificationUrl: URL,
    delivery: Extract<EmailDelivery, { kind: 'resend' }>,
  ): Promise<boolean> {
    return this.sendLinkEmail(
      email,
      'Confirm your Watch email change',
      'Use this link to confirm your new email address. If you did not request this change, ignore this email.',
      'Confirm email change',
      verificationUrl,
      delivery,
    );
  }

  private async sendLinkEmail(
    email: string,
    subject: string,
    message: string,
    linkLabel: string,
    linkUrl: URL,
    delivery: Extract<EmailDelivery, { kind: 'resend' }>,
  ): Promise<boolean> {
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
          subject,
          text: `${message} ${linkUrl.toString()} This link expires in 30 minutes.`,
          html: `<p>${message}</p><p><a href="${linkUrl.toString()}">${linkLabel}</a></p><p>This link expires in 30 minutes.</p>`,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) {
        const status = response.status;
        await response.body?.cancel().catch(() => undefined);
        this.logger.warn(`Account email delivery failed (HTTP ${status}).`);
        return false;
      } else {
        await response.body?.cancel().catch(() => undefined);
        return true;
      }
    } catch (error) {
      const failure = safeEmailFailure(error);
      this.logger.warn(
        `Account email delivery failed${failure.status ? ` (HTTP ${failure.status})` : ''}.`,
      );
      return false;
    }
  }
}
