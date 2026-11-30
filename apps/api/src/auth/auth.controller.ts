import {
  Body,
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  AuthService,
  type LoginInput,
  type RegistrationInput,
} from './auth.service.js';
import { AccountSettingsService } from './account-settings.service.js';
import { PasswordResetService } from './password-reset.service.js';
import {
  isDataSaverMode,
  type UpdateProfileInput,
  type UpdateSettingsInput,
} from './account-settings.contracts.js';

type AuthRequest = {
  ip: string;
  headers: {
    cookie?: string | string[];
    origin?: string | string[];
    'sec-fetch-site'?: string | string[];
  };
};

type AuthResponse = { header(name: string, value: string): unknown };

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  return value as JsonObject;
}

function requiredString(body: JsonObject, field: string, maximumBytes: number): string {
  const value = body[field];
  if (typeof value !== 'string' || value.length === 0 || Buffer.byteLength(value, 'utf8') > maximumBytes) {
    throw new BadRequestException(`${field} is required and must not exceed ${maximumBytes} UTF-8 bytes.`);
  }
  return value;
}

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

function profileInput(value: unknown): UpdateProfileInput {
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

function settingsInput(value: unknown): UpdateSettingsInput {
  const body = asObject(value);
  const allowed = new Set(['showPresenceToFriends', 'customStatus', 'dataSaverMode']);
  if (
    Object.keys(body).length === 0 ||
    Object.keys(body).some((key) => !allowed.has(key)) ||
    (Object.hasOwn(body, 'showPresenceToFriends') && typeof body.showPresenceToFriends !== 'boolean') ||
    (Object.hasOwn(body, 'dataSaverMode') && !isDataSaverMode(body.dataSaverMode))
  ) {
    throw new BadRequestException('Provide a valid account setting.');
  }
  let customStatus: string | null | undefined;
  if (Object.hasOwn(body, 'customStatus')) {
    if (body.customStatus === null) {
      customStatus = null;
    } else if (typeof body.customStatus === 'string') {
      customStatus = body.customStatus.trim();
      if (/[\u0000-\u001f\u007f-\u009f]/.test(customStatus) || Array.from(customStatus).length > 80) {
        throw new BadRequestException('Custom status must be plain text up to 80 characters.');
      }
      if (!customStatus) customStatus = null;
    } else {
      throw new BadRequestException('Custom status must be text or null.');
    }
  }
  return {
    ...(Object.hasOwn(body, 'showPresenceToFriends') ? { showPresenceToFriends: body.showPresenceToFriends as boolean } : {}),
    ...(Object.hasOwn(body, 'customStatus') ? { customStatus } : {}),
    ...(Object.hasOwn(body, 'dataSaverMode') ? { dataSaverMode: body.dataSaverMode as UpdateSettingsInput['dataSaverMode'] } : {}),
  };
}

function singleHeader(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function sessionFromCookieHeader(cookieHeader: string | string[] | undefined, name: string): string | null {
  const header = singleHeader(cookieHeader);
  if (!header) return null;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    return part.slice(separator + 1).trim() || null;
  }
  return null;
}

function clientAddress(request: AuthRequest): string {
  // Fastify trustProxy is disabled, so this is the socket peer. Do not read X-Forwarded-For here.
  // Behind a reverse proxy, configure an explicit trusted-proxy boundary and shared rate limits.
  return request.ip || 'unknown';
}

function assertAllowedBrowserOrigin(request: AuthRequest): void {
  const originHeader = request.headers.origin;
  const fetchSiteHeader = request.headers['sec-fetch-site'];
  if (Array.isArray(originHeader) || Array.isArray(fetchSiteHeader)) {
    throw new ForbiddenException('Request origin is not allowed.');
  }
  const origin = originHeader;
  const fetchSite = fetchSiteHeader;

  // The same-origin Next proxy forwards Origin only after matching it to the incoming web request.
  // Compare it with our configured allowlist; never trust an arbitrary forwarded-origin header.
  if (origin === undefined) {
    if (fetchSite === 'cross-site') throw new ForbiddenException('Cross-site requests are not allowed.');
    return;
  }

  const allowedOrigins = new Set<string>();
  const configured = process.env.WEB_ORIGIN || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000');
  if (configured) {
    try {
      const parsed = new URL(configured);
      const secureInProduction = process.env.NODE_ENV !== 'production' || parsed.protocol === 'https:';
      if (
        ['http:', 'https:'].includes(parsed.protocol) &&
        secureInProduction &&
        !parsed.username &&
        !parsed.password
      ) {
        allowedOrigins.add(parsed.origin);
      }
    } catch {
      // Invalid configuration fails closed for browser requests.
    }
  }

  if (process.env.NODE_ENV === 'development') {
    allowedOrigins.add('http://localhost:3000');
    allowedOrigins.add('http://127.0.0.1:3000');
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new ForbiddenException('Request origin is not allowed.');
  }

  if (
    !allowedOrigins.has(parsedOrigin.origin) ||
    origin !== parsedOrigin.origin ||
    !['http:', 'https:'].includes(parsedOrigin.protocol) ||
    fetchSite === 'cross-site'
  ) {
    throw new ForbiddenException('Request origin is not allowed.');
  }
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly accountSettings: AccountSettingsService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  async register(@Body() body: unknown, @Req() request: AuthRequest) {
    assertAllowedBrowserOrigin(request);
    return this.auth.register(registrationInput(body), clientAddress(request));
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.ACCEPTED)
  async resendVerification(@Body() value: unknown, @Req() request: AuthRequest) {
    assertAllowedBrowserOrigin(request);
    const body = asObject(value);
    const email = requiredString(body, 'email', 320);
    return this.auth.resendVerification(email, clientAddress(request));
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
    const body = asObject(value);
    const token = requiredString(body, 'token', 128);
    const result = await this.auth.verifyEmail(token, clientAddress(request));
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
    const name = this.auth.getSessionCookieName();
    const sessionToken = sessionFromCookieHeader(request.headers.cookie, name);
    await this.auth.logout(sessionToken);
    response.header('set-cookie', this.auth.buildSessionCookie('', true));
  }

  @Get('me')
  async currentUser(@Req() request: AuthRequest) {
    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    return { user: await this.auth.currentUser(sessionToken) };
  }

  @Patch('profile')
  async updateProfile(@Body() value: unknown, @Req() request: AuthRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    return {
      user: await this.accountSettings.updateProfile(
        sessionToken,
        profileInput(value),
      ),
    };
  }

  @Get('settings')
  async settings(@Req() request: AuthRequest) {
    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    return { settings: await this.accountSettings.settings(sessionToken) };
  }

  @Patch('settings')
  async updateSettings(@Body() value: unknown, @Req() request: AuthRequest) {
    assertAllowedBrowserOrigin(request);
    const sessionToken = sessionFromCookieHeader(
      request.headers.cookie,
      this.auth.getSessionCookieName(),
    );
    return {
      settings: await this.accountSettings.updateSettings(sessionToken, settingsInput(value)),
    };
  }
}
