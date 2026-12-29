import {
    Body,
    Controller,
    Get,
    Headers,
    HttpCode,
    HttpStatus,
    Inject,
    Optional,
    Post,
    Req,
    UseGuards,
} from '@nestjs/common';

import {
    UserRole,
} from '../users/entities/user.entity.js';

import {
    AuthService,
} from './auth.service.js';

import {
    GoogleAuthService,
} from './google/google-auth.service.js';

import {
    GoogleSignInDto,
} from './google/google-sign-in.dto.js';

import {
    LoginDto,
} from './dto/login.dto.js';

import {
    RegisterDto,
} from './dto/register.dto.js';

import {
    LogoutDto,
    RefreshTokenDto,
} from './dto/refresh-token.dto.js';

import {
    ConfirmPasswordResetDto,
    RequestPasswordResetDto,
} from './dto/password-reset.dto.js';

import {
    ConfirmEmailCodeDto,
    ConfirmEmailVerificationDto,
    RequestEmailVerificationDto,
} from './dto/email-verification.dto.js';

import {
    Roles,
} from './decorators/roles.decorator.js';

import {
    JwtAuthGuard,
} from './guards/jwt-auth.guard.js';

import type {
    AuthenticatedUser,
} from './guards/jwt-auth.guard.js';

import {
    RolesGuard,
} from './guards/roles.guard.js';

import {
    AuthRateLimitGuard,
    resolveSafeClientIp,
} from './rate-limit/auth-rate-limit.guard.js';

import {
    AUTH_RATE_LIMIT_OPTIONS,
    AuthRateLimit,
} from './rate-limit/auth-rate-limit.options.js';

import type {
    AuthRateLimitOptions,
} from './rate-limit/auth-rate-limit.options.js';

interface RequestWithClientMeta {
    ip?: string;
    socket?: { remoteAddress?: string };
    headers?: {
        authorization?: string;
        'user-agent'?: string;
        'x-forwarded-for'?: string | string[];
        'x-real-ip'?: string | string[];
    };
    user?: AuthenticatedUser;
}

@Controller('auth')
export class AuthController {
    constructor(
        private readonly authService: AuthService,
        @Optional()
        @Inject(AUTH_RATE_LIMIT_OPTIONS)
        private readonly rateLimitOptions?: AuthRateLimitOptions,
        @Optional()
        private readonly googleAuth?: GoogleAuthService,
    ) { }

    // ==========================================
    // 1. PUBLIC: CUSTOMER REGISTRATION
    // ==========================================

    @Post('register')
    @UseGuards(AuthRateLimitGuard)
    @AuthRateLimit('register')
    register(@Body() dto: RegisterDto) {
        return this.authService.register(dto);
    }

    // ==========================================
    // 2. PUBLIC: USER LOGIN
    // ==========================================

    @Post('login')
    @HttpCode(HttpStatus.OK)
    @UseGuards(AuthRateLimitGuard)
    @AuthRateLimit('login')
    login(
        @Body() dto: LoginDto,
        @Req() req?: RequestWithClientMeta,
    ) {
        return this.authService.login(
            dto,
            this.extractClientMeta(req),
        );
    }

    @Get('google/config')
    googleConfig() {
        return this.googleAuth?.publicConfig() ?? { enabled: false };
    }

    @Post('google')
    @HttpCode(HttpStatus.OK)
    @UseGuards(AuthRateLimitGuard)
    @AuthRateLimit('login')
    googleSignIn(
        @Body() dto: GoogleSignInDto,
        @Req() req?: RequestWithClientMeta,
    ) {
        return this.googleAuth!.signIn(
            dto,
            this.extractClientMeta(req),
        );
    }

    // ==========================================
    // 3. PUBLIC: REFRESH TOKEN ROTATION
    // ==========================================

    @Post('refresh')
    @HttpCode(HttpStatus.OK)
    refresh(
        @Body() dto: RefreshTokenDto,
        @Req() req?: RequestWithClientMeta,
    ) {
        return this.authService.refreshTokens(
            dto,
            this.extractClientMeta(req),
        );
    }

    // ==========================================
    // 4. PUBLIC: LOGOUT / REVOKE REFRESH TOKEN
    // ==========================================

    @Post('logout')
    @HttpCode(HttpStatus.OK)
    logout(
        @Body() dto?: LogoutDto,
        @Headers('authorization') authorization?: string,
    ) {
        return this.authService.logout(dto, authorization);
    }

    // ==========================================
    // 5. PUBLIC: EMAIL VERIFICATION
    // ==========================================

    @Post('verify-email/request')
    @HttpCode(HttpStatus.OK)
    @UseGuards(AuthRateLimitGuard)
    @AuthRateLimit('verify-email-request')
    requestEmailVerification(
        @Body() dto: RequestEmailVerificationDto,
        @Req() req?: RequestWithClientMeta,
    ) {
        return this.authService.requestEmailVerification(
            dto,
            this.extractOptionalAuthContext(req),
        );
    }

    @Post('verify-email/confirm')
    @HttpCode(HttpStatus.OK)
    @UseGuards(AuthRateLimitGuard)
    @AuthRateLimit('verify-email-confirm')
    confirmEmailVerification(
        @Body() dto: ConfirmEmailVerificationDto,
        @Req() req?: RequestWithClientMeta,
    ) {
        return this.authService.confirmEmailVerification(
            dto,
            this.extractOptionalAuthContext(req),
        );
    }

    @Post('verify-email/code')
    @HttpCode(HttpStatus.OK)
    @UseGuards(AuthRateLimitGuard, JwtAuthGuard)
    @AuthRateLimit('verify-email-confirm')
    confirmEmailCode(
        @Body() dto: ConfirmEmailCodeDto,
        @Req() request: { user: AuthenticatedUser },
    ) {
        return this.authService.confirmEmailCode(request.user.id, dto.code);
    }

    // ==========================================
    // 6. PUBLIC: PASSWORD RESET
    // ==========================================

    @Post('password-reset/request')
    @HttpCode(HttpStatus.OK)
    @UseGuards(AuthRateLimitGuard)
    @AuthRateLimit('password-reset-request')
    requestPasswordReset(
        @Body() dto: RequestPasswordResetDto,
    ) {
        return this.authService.requestPasswordReset(dto);
    }

    @Post('password-reset/confirm')
    @HttpCode(HttpStatus.OK)
    @UseGuards(AuthRateLimitGuard)
    @AuthRateLimit('password-reset-confirm')
    confirmPasswordReset(
        @Body() dto: ConfirmPasswordResetDto,
    ) {
        return this.authService.confirmPasswordReset(dto);
    }

    // ==========================================
    // 7. PRIVATE: AUTHENTICATED USER PROFILE
    // ==========================================

    @Get('me')
    @UseGuards(JwtAuthGuard)
    me(
        @Req()
        request: { user: AuthenticatedUser },
    ) {
        return request.user;
    }

    // ==========================================
    // 8. PRIVATE: ADMIN ACCESS CHECK
    // ==========================================

    @Get('admin-check')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    adminCheck() {
        return {
            message: 'Admin access granted',
        };
    }

    private extractClientMeta(req?: RequestWithClientMeta) {
        if (!req) return undefined;
        const resolvedIp = resolveSafeClientIp(
            req,
            Boolean(this.rateLimitOptions?.trustProxy),
        );
        const ipAddress =
            resolvedIp !== 'unknown' ? resolvedIp : null;
        const userAgent = req.headers?.['user-agent'] ?? null;
        return { ipAddress, userAgent };
    }

    private extractOptionalAuthContext(req?: RequestWithClientMeta) {
        if (!req) return undefined;
        return {
            userId: req.user?.id,
            email: req.user?.email,
            authorizationHeader: req.headers?.authorization ?? null,
        };
    }
}
