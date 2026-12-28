import {
    Body,
    Controller,
    Get,
    Patch,
    Req,
    UseGuards,
} from '@nestjs/common';
import { RequireFreshStepUp, RequireMfa } from '../auth/decorators/require-mfa.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { MfaGuard } from '../auth/guards/mfa.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { UserRole } from '../users/entities/user.entity.js';
import { PlatformSettingsValues, SettingsService } from './settings.service.js';

interface AuthenticatedRequest {
    user?: { id?: string };
}

@Controller('admin/settings')
@UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
@Roles(UserRole.ADMIN)
export class SettingsController {
    constructor(private readonly settingsService: SettingsService) {}

    @Get()
    async getSettings() {
        return this.settingsService.getEffectiveSettings();
    }

    @Patch()
    @RequireMfa()
    @RequireFreshStepUp({ maxAgeSeconds: 120 })
    async updateSettings(
        @Body() body: Partial<PlatformSettingsValues>,
        @Req() req: AuthenticatedRequest,
    ) {
        return this.settingsService.updateEffectiveSettings(body, req.user?.id);
    }
}

/** Contact details and booking conditions shown on the public website. */
@Controller('settings')
export class PublicSettingsController {
    constructor(private readonly settingsService: SettingsService) {}

    @Get('public')
    async getPublicSettings() {
        return this.settingsService.getPublicSettings();
    }
}
