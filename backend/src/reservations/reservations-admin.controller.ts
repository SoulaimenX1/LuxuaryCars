import { InboxService } from '../notifications/inbox.service.js';
import { NoShowService } from './no-show.service.js';
import { ReservationAutoArchiveService } from './reservation-auto-archive.service.js';

// DTO de modification administrative d'une réservation.
import {
    UpdateReservationDto,
} from './dto/update-reservation.dto.js';

import {
    Body,
    Controller,
    Delete,
    Get,
    Optional,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';

// Rôles des utilisateurs.
import {
    UserRole,
} from '../users/entities/user.entity.js';

// Guards de sécurité.
import {
    JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard.js';

import {
    RolesGuard,
} from '../auth/guards/roles.guard.js';

import {
    MfaGuard,
} from '../auth/guards/mfa.guard.js';

// Décorateur des permissions.
import {
    Roles,
} from '../auth/decorators/roles.decorator.js';

import {
    RequireMfa,
} from '../auth/decorators/require-mfa.decorator.js';

// DTO utilisé pour le refus.
import {
    RejectReservationDto,
} from './dto/reject-reservation.dto.js';

// DTOs de gestion des blocs de maintenance.
import {
    CreateVehicleBlockDto,
    ReleaseBlockDto,
    UpdateVehicleBlockDto,
} from './dto/vehicle-block.dto.js';

// Service administratif.
import {
    ReservationsAdminService,
} from './reservations-admin.service.js';

// Informations ajoutées à la requête
// après la vérification du JWT.
interface AuthenticatedRequest {
    user: {
        id: string;
    };
}

@Controller('reservations/admin')
export class ReservationsAdminController {
    constructor(
        private readonly adminService:
            ReservationsAdminService,
        private readonly inbox: InboxService,
        @Optional()
        private readonly noShow?: NoShowService,
        @Optional()
        private readonly autoArchive?: ReservationAutoArchiveService,
    ) { }

    // ==========================================
    // 1. CONSULTER LES RÉSERVATIONS EN ATTENTE
    // ==========================================

    // Réservé aux administrateurs.
    @Get('pending')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    async getPendingReservations() {
        await this.noShow?.scanExpiredReservations().catch(() => undefined);
        return this.adminService
            .findPendingReservations();
    }

    // Liste de toutes les réservations (isolée par agence pour le personnel).
    @Get('all')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN, UserRole.STAFF)
    async getAllReservations(@Req() request: AuthenticatedRequest) {
        await this.noShow?.scanExpiredReservations().catch(() => undefined);
        return this.adminService.findAllReservations(request.user);
    }

    // Créneaux bloqués par maintenance ou réparation.
    @Get('unavailability')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    getUnavailability(@Query('month') month: string) {
        return this.adminService.getUnavailability(month);
    }

    // Historique des blocs de maintenance libérés (journal d'audit).
    // Réservé aux administrateurs.
    @Get('unavailability/history')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    getUnavailabilityHistory(@Query('month') month?: string) {
        return this.adminService.getUnavailabilityHistory(month);
    }

    // Bloquer un véhicule (maintenance/réparation).
    @Post('unavailability')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async createUnavailability(
        @Req()
        request: AuthenticatedRequest,

        @Body()
        dto: CreateVehicleBlockDto,
    ) {
        await this.noShow?.scanExpiredReservations().catch(() => undefined);
        return this.adminService.createUnavailability(
            request.user.id,
            dto,
        );
    }

    // Modifier un bloc de maintenance existant.
    @Patch('unavailability/:id')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async updateUnavailability(
        @Param('id', new ParseUUIDPipe()) id: string,

        @Body()
        dto: UpdateVehicleBlockDto,
    ) {
        await this.noShow?.scanExpiredReservations().catch(() => undefined);
        return this.adminService.updateUnavailability(id, dto);
    }

    // Libérer un bloc de maintenance (le véhicule redevient
    // planifiable). Aucune réservation n'est affectée.
    @Delete('unavailability/:id')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    releaseUnavailability(
        @Param('id', new ParseUUIDPipe()) id: string,
        @Req() request: AuthenticatedRequest,
        @Body() dto: ReleaseBlockDto,
    ) {
        return this.adminService.releaseUnavailability(
            id,
            request.user.id,
            dto?.reason,
        );
    }

    // ==========================================
    // 2. REFUSER UNE RÉSERVATION
    // ==========================================

    // Réservé aux administrateurs.
    @Patch('by-number/:reservationNumber/reject')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async rejectReservation(
        @Param('reservationNumber')
        reservationNumber: string,

        @Req()
        request: AuthenticatedRequest,

        @Body()
        dto: RejectReservationDto,
    ) {
        // Identifier l'administrateur connecté.
        const adminId = request.user.id;

        // Enregistrer le refus et son motif.
        const reservation = await this.adminService.rejectReservation(reservationNumber, adminId, dto.reason);
        await this.inbox.safelyNotify('rejected', reservation);
        return reservation;
    }

    // ==========================================
    // 3. APPROUVER UNE RÉSERVATION (AWAITING_PAYMENT + STRIPE)
    // ==========================================

    @Patch('by-number/:reservationNumber/approve')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async approveReservation(
        @Param('reservationNumber')
        reservationNumber: string,

        @Req()
        request: AuthenticatedRequest,

        @Body('licenceChecked')
        licenceChecked?: unknown,
    ) {
        const adminId = request.user.id;
        const reservation = await this.adminService.approveReservation(reservationNumber, adminId, licenceChecked === true);
        await this.inbox.safelyNotify('awaiting_payment', reservation);
        return reservation;
    }

    // ==========================================
    // 3.bis CONFIRMER UNE RÉSERVATION
    // ==========================================

    // Réservé aux administrateurs.
    @Patch('by-number/:reservationNumber/confirm')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async confirmReservation(
        @Param('reservationNumber')
        reservationNumber: string,

        @Req()
        request: AuthenticatedRequest,

        @Body('licenceChecked')
        licenceChecked?: unknown,
    ) {
        // Récupérer l'identifiant administrateur.
        const adminId = request.user.id;

        // Si la réservation est en attente, l'approbation la passe en awaiting_payment
        const reservation = await this.adminService.approveReservation(reservationNumber, adminId, licenceChecked === true);
        await this.inbox.safelyNotify('awaiting_payment', reservation);
        return reservation;
    }

    @Patch('by-number/:reservationNumber/cancel-unpaid')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async cancelUnpaid(
        @Param('reservationNumber')
        reservationNumber: string,

        @Req()
        request: AuthenticatedRequest,
    ) {
        const adminId = request.user.id;
        const reservation = await this.adminService.cancelUnpaidReservation(reservationNumber, adminId);
        await this.inbox.safelyNotify('cancelled_unpaid', reservation);
        return reservation;
    }

    // ==========================================
    // 3.b MODIFIER UNE RÉSERVATION
    // ==========================================

    // Corrige une réservation en attente ou confirmée (dates, véhicule).
    // L'agence est toujours déterminée par le véhicule. Toutes les règles métier sont réappliquées côté
    // serveur et les prix sont recalculés par le devis canonique.
    @Patch('by-number/:reservationNumber/edit')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async updateReservation(
        @Param('reservationNumber')
        reservationNumber: string,

        @Body()
        dto: UpdateReservationDto,
    ) {
        await this.noShow?.scanExpiredReservations().catch(() => undefined);
        return this.adminService.updateReservation(
            reservationNumber,
            dto,
        );
    }

    // Prévisualisation : disponibilité et écart de prix, sans écriture.
    @Post('by-number/:reservationNumber/edit/preview')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async previewReservationEdit(
        @Param('reservationNumber')
        reservationNumber: string,

        @Body()
        dto: UpdateReservationDto,
    ) {
        await this.noShow?.scanExpiredReservations().catch(() => undefined);
        return this.adminService.previewReservationEdit(
            reservationNumber,
            dto,
        );
    }

    // ==========================================
    // 4. ARCHIVER UNE RÉSERVATION
    // ==========================================

    // Retire la réservation de la liste de travail sans la
    // supprimer ni changer son statut. Réversible.
    @Patch('by-number/:reservationNumber/archive')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    archiveReservation(
        @Param('reservationNumber')
        reservationNumber: string,

        @Req()
        request: AuthenticatedRequest,
    ) {
        return this.adminService.archiveReservation(
            reservationNumber,
            request.user.id,
        );
    }

    // ==========================================
    // 5. RESTAURER UNE RÉSERVATION ARCHIVÉE
    // ==========================================

    @Patch('by-number/:reservationNumber/restore')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    restoreReservation(
        @Param('reservationNumber')
        reservationNumber: string,
        @Req()
        request: AuthenticatedRequest,
    ) {
        return this.adminService.restoreReservation(
            reservationNumber,
            request.user.id,
        );
    }

    @Get('archive-preview')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(UserRole.ADMIN)
    async previewAutoArchive() {
        return (
            (await this.autoArchive?.previewUnarchivedFinalized()) ?? {
                totalCandidates: 0,
                eligibleCount: 0,
                excludedCount: 0,
                exclusionReasonCounts: {},
                eligible: [],
                excluded: [],
            }
        );
    }

    @Post('archive-reconcile')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    async reconcileAutoArchive() {
        return (
            (await this.autoArchive?.reconcileFinalizedReservations()) ?? {
                scannedCount: 0,
                archivedCount: 0,
                skippedCount: 0,
                results: [],
            }
        );
    }

    // ==========================================
    // 6. SUPPRIMER UNE RÉSERVATION ANNULÉE
    // ==========================================

    // Efface définitivement une réservation annulée. Le service
    // vérifie le statut et refuse toute réservation encore liée
    // à un contrat de location.
    @Delete('by-number/:reservationNumber')
    @UseGuards(JwtAuthGuard, RolesGuard, MfaGuard)
    @Roles(UserRole.ADMIN)
    @RequireMfa()
    deleteReservation(
        @Param('reservationNumber')
        reservationNumber: string,
    ) {
        return this.adminService.deleteReservation(
            reservationNumber,
        );
    }
}
