import {
  Body,
  BadRequestException,
  ConflictException,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AccountRegistrationService } from './account-registration.service.js';
import type { LoginInput, RegistrationInput } from './auth.types.js';
import { PasswordResetService } from './password-reset.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from './session-http.js';
import { asObject, requiredString, type JsonObject } from './request-validation.js';

type AuthRequest = SessionRequest & { ip: string };

type AuthResponse = { header(name: string, value: string): unknown };

function registrationInput(value: unknown): RegistrationInput {
  const body = asObject(value);
  return {
    email: requiredString(body, 'email', 320),
    password: requiredString(body, 'password', 1_024),
    username: requiredString(body, 'username', 24),
    displayName: requiredString(body, 'displayName', 200),
  };
}

function loginInput(value: unknown): LoginInput {
  const body = asObject(value);
  return {
    email: requiredString(body, 'email', 320),
    password: requiredString(body, 'password', 1_024),
  };
}

function passwordResetRequestInput(value: unknown): { email: string } {
  const body = asObject(value);
  if (Object.keys(body).length !== 1 || !Object.hasOwn(body, 'email')) {
    throw new BadRequestException('Provide an email address.');
  }
  return { email: requiredString(body, 'email', 320) };
}

function passwordResetInput(value: unknown): { token: string; password: string } {
  const body = asObject(value);
  if (
    Object.keys(body).length !== 2 ||
    !Object.hasOwn(body, 'token') ||
    !Object.hasOwn(body, 'password')
  ) {
    throw new BadRequestException('Provide a reset token and new password.');
  }
  return {
    token: requiredString(body, 'token', 128),
    password: requiredString(body, 'password', 1_024),
  };
}

function clientAddress(request: AuthRequest): string {
  // Fastify trustProxy is disabled, so this is the socket peer. Do not read X-Forwarded-For here.
  // Behind a reverse proxy, configure an explicit trusted-proxy boundary and shared rate limits.
  return request.ip || 'unknown';
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly registration: AccountRegistrationService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  async register(@Body() body: unknown, @Req() request: AuthRequest) {
    assertAllowedBrowserOrigin(request);
    return this.registration.register(registrationInput(body), clientAddress(request));
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.ACCEPTED)
  async resendVerification(@Body() value: unknown, @Req() request: AuthRequest) {
    assertAllowedBrowserOrigin(request);
    const body = asObject(value);
    const email = requiredString(body, 'email', 320);
    return this.registration.resendVerification(email, clientAddress(request));
  }

  @Post('request-password-reset')
  @HttpCode(HttpStatus.ACCEPTED)
  async requestPasswordReset(@Body() value: unknown, @Req() request: AuthRequest) {
    assertAllowedBrowserOrigin(request);
    const { email } = passwordResetRequestInput(value);
    return this.passwordReset.requestPasswordReset(email, clientAddress(request));
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(
    @Body() value: unknown,
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: AuthResponse,
  ) {
    assertAllowedBrowserOrigin(request);
    await this.assertNoAnonymousSession(request);
    const { token, password } = passwordResetInput(value);
    const result = await this.passwordReset.resetPassword(token, password, clientAddress(request));
    response.header('set-cookie', this.auth.buildSessionCookie('', true));
    return result;
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(
    @Body() value: unknown,
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: AuthResponse,
  ) {
    assertAllowedBrowserOrigin(request);
    await this.assertNoAnonymousSession(request);
    const body = asObject(value);
    const token = requiredString(body, 'token', 128);
    const result = await this.registration.verifyEmail(token, clientAddress(request));
    response.header('set-cookie', this.auth.buildSessionCookie(result.sessionToken));
    return { user: result.user };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() value: unknown,
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: AuthResponse,
  ) {
    assertAllowedBrowserOrigin(request);
    await this.assertNoAnonymousSession(request);
    const result = await this.auth.login(loginInput(value), clientAddress(request));
    response.header('set-cookie', this.auth.buildSessionCookie(result.sessionToken));
    return { user: result.user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: AuthResponse,
  ): Promise<void> {
    assertAllowedBrowserOrigin(request);
    await this.assertNoAnonymousSession(request);
    const name = this.auth.getSessionCookieName();
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, name);
    await this.auth.logout(sessionToken);
    response.header('set-cookie', this.auth.buildSessionCookie('', true));
  }

  private async assertNoAnonymousSession(request: AuthRequest): Promise<void> {
    const token = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    if (!token) return;
    const viewer = await this.auth.currentUser(token).catch((error: unknown) => {
      if (error instanceof UnauthorizedException) return null;
      throw error;
    });
    if (viewer?.isAnonymous) {
      throw new ConflictException('Clear your anonymous account in settings before switching accounts.');
    }
  }
}
