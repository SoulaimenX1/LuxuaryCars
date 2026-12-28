import {
    driverEligibilityProblem,
    loadPlatformRules,
    paymentDeadlineFrom,
} from '../settings/platform-rules.js';

import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
    Optional,
} from '@nestjs/common';

import {
    InjectRepository,
} from '@nestjs/typeorm';

import {
    DataSource,
    IsNull,
    Repository,
} from 'typeorm';

// Entité et statuts des réservations.
import {
    Reservation,
    ReservationStatus,
} from './entities/reservation.entity.js';

// Profil et permis de conduire du client.
import {
    CustomerProfile,
} from '../customer-profiles/entities/customer-profile.entity.js';

// Entité et statut des voitures.
import {
    Vehicle,
    VehicleStatus,
} from '../vehicles/entities/vehicle.entity.js';

import {
    UserRole,
} from '../users/entities/user.entity.js';

// DTOs de gestion des blocs de maintenance.
import type {
    CreateVehicleBlockDto,
    UpdateVehicleBlockDto,
} from './dto/vehicle-block.dto.js';

// DTO de modification d'une réservation.
import type {
    UpdateReservationDto,
} from './dto/update-reservation.dto.js';

// Devis autoritaire (prix recalculés côté serveur).
import {
    PremiumService,
} from '../premium/premium.service.js';

// Service canonique de disponibilité (lieux, horaires, conflits).
import {
    AvailabilityService,
} from '../availability/availability.service.js';
import { StripePaymentService } from '../finance/stripe-payment.service.js';
import { checkInCodeHash, newCheckInCode } from '../rentals/check-in-code.js';
import { noShowDeadlineExpression } from './no-show-deadline.js';
import { ReservationAutoArchiveService } from './reservation-auto-archive.service.js';
import {
    deleteCancelledReservation,
    enrichReservationsWithLocationDetails,
    replaceAgencyHandoverPoints,
    toggleReservationArchived,
} from './reservations-admin.queries.js';
import {
    createVehicleUnavailability,
    listUnavailabilityByMonth,
    listUnavailabilityHistory,
    releaseVehicleUnavailability,
    rethrowBlockConflict,
    updateVehicleUnavailability,
} from './reservations-unavailability.queries.js';

@Injectable()
export class ReservationsAdminService {
    constructor(
        // Accès à la table reservations.
        @InjectRepository(Reservation)
        private readonly reservationsRepository:
            Repository<Reservation>,

        // Connexion PostgreSQL pour les transactions.
        private readonly dataSource: DataSource,

        // Devis canonique : jamais de montant fourni par le navigateur.
        private readonly premium: PremiumService,

        // Évaluation canonique de la disponibilité.
        private readonly availability: AvailabilityService,

        @Optional()
        private readonly stripePaymentService?: StripePaymentService,

        @Optional()
        private readonly autoArchive?: ReservationAutoArchiveService,
    ) { }

    // ==========================================
    // 1. CONSULTER LES RÉSERVATIONS EN ATTENTE
    // ==========================================

    async findPendingReservations():
        Promise<Reservation[]> {

        // Récupérer uniquement les réservations
        // dont le statut est pending, en excluant
        // celles déjà archivées par l'administration.
        const rows=await this.reservationsRepository.find({
            where: {
                status: ReservationStatus.PENDING,
                archivedAt: IsNull(),
            },

            // Afficher les plus anciennes en premier.
            order: {
                createdAt: 'ASC',
            },
        });
        return enrichReservationsWithLocationDetails(this.dataSource, rows);
    }

    // Afficher tous les statuts pour une administration complète (avec isolation stricte pour le personnel d'agence).
    async findAllReservations(user?: { id: string; role?: string }): Promise<Reservation[]> {
        if (user?.role === UserRole.STAFF) {
            const rows = await this.reservationsRepository
                .createQueryBuilder('r')
                .leftJoin('reservation_preferences', 'p', 'p.reservation_id = r.id')
                .leftJoin('reservation_checkin_credentials', 'c', 'c.reservation_id = r.id')
                .leftJoin('vehicles', 'v', 'v.id = r.vehicle_id')
                .where(`(
                    p.pickup_location_id IN (SELECT agency_id FROM agency_staff_assignments WHERE user_id = :userId)
                    OR c.agency_id IN (SELECT agency_id FROM agency_staff_assignments WHERE user_id = :userId)
                    OR v.home_location_id IN (SELECT agency_id FROM agency_staff_assignments WHERE user_id = :userId)
                )`, { userId: user.id })
                .orderBy('r.createdAt', 'DESC')
                .getMany();
            return enrichReservationsWithLocationDetails(this.dataSource, rows);
        }
        const rows = await this.reservationsRepository.find({
            order: { createdAt: 'DESC' },
        });
        return enrichReservationsWithLocationDetails(this.dataSource, rows);
    }

    // Récupérer les périodes d'indisponibilité pour le calendrier.
    async getUnavailability(month: string): Promise<unknown[]> {
        return listUnavailabilityByMonth(this.dataSource, month);
    }

    // ==========================================
    // 1.b BLOQUER UN VÉHICULE (MAINTENANCE/RÉPARATION)
    // ==========================================

    async createUnavailability(
        adminId: string,
        dto: CreateVehicleBlockDto,
    ): Promise<unknown> {
        return createVehicleUnavailability(this.dataSource, adminId, dto);
    }

    // ==========================================
    // 1.c MODIFIER UN BLOC DE MAINTENANCE
    // ==========================================

    async updateUnavailability(
        id: string,
        dto: UpdateVehicleBlockDto,
    ): Promise<unknown> {
        return updateVehicleUnavailability(this.dataSource, id, dto);
    }

    // ==========================================
    // 1.d LIBÉRER UN BLOC DE MAINTENANCE
    // ==========================================

    async releaseUnavailability(
        id: string,
        adminId: string,
        reason?: string,
    ): Promise<{ released: number }> {
        return releaseVehicleUnavailability(this.dataSource, id, adminId, reason);
    }

    // ==========================================
    // 1.e HISTORIQUE DES BLOCS LIBÉRÉS (AUDIT)
    // ==========================================

    async getUnavailabilityHistory(
        month?: string,
    ): Promise<unknown[]> {
        return listUnavailabilityHistory(this.dataSource, month);
    }

    // ==========================================
    // 2. REFUSER UNE RÉSERVATION
    // ==========================================

    async rejectReservation(
        reservationNumber: string,
        adminId: string,
        reason: string,
    ): Promise<Reservation> {

        // Nettoyer le numéro commercial.
        const number =
            reservationNumber.trim().toUpperCase();

        // Exécuter l'opération dans une transaction.
        return this.dataSource.transaction(
            async (manager) => {

                const repository =
                    manager.getRepository(Reservation);

                // Chercher et verrouiller la réservation
                // pendant la décision administrative.
                const reservation =
                    await repository.findOne({
                        where: {
                            reservationNumber: number,
                        },

                        lock: {
                            mode: 'pessimistic_write',
                        },
                    });

                // La réservation doit exister.
                if (!reservation) {
                    throw new NotFoundException(
                        'Reservation not found',
                    );
                }

                // Seule une réservation en attente
                // peut être refusée.
                if (
                    reservation.status !==
                    ReservationStatus.PENDING
                ) {
                    throw new ConflictException(
                        'Only pending reservations can be rejected',
                    );
                }

                // Enregistrer la décision.
                reservation.status =
                    ReservationStatus.REJECTED;

                reservation.decidedBy =
                    adminId;

                reservation.decidedAt =
                    new Date();

                reservation.decisionReason =
                    reason.trim();

                // Conserver la réservation et son historique.
                const saved = await repository.save(
                    reservation,
                );

                const archiveOutcome =
                    await this.autoArchive?.archiveIfEligibleInManager(
                        manager,
                        saved.id,
                        {
                            source: 'admin_rejection',
                            reason: 'Reservation rejected by administrator in eligible finalized state.',
                            respectManualRestore: false,
                        },
                    );
                if (archiveOutcome?.archived && archiveOutcome.archivedAt) {
                    saved.archivedAt = archiveOutcome.archivedAt;
                    saved.archivedBy = null;
                }

                return saved;
            },
        );
    }

    // ==========================================
    // 3. APPROUVER / CONFIRMER UNE RÉSERVATION
    // ==========================================
    // Obsolete direct-confirmation path removed: admin approval strictly moves
    // the reservation to AWAITING_PAYMENT with the payment deadline set in Settings.
    // Reservations can ONLY become CONFIRMED through verified Stripe payment.
    async confirmReservation(
        reservationNumber: string,
        adminId: string,
    ): Promise<Reservation> {
        return this.approveReservation(reservationNumber, adminId);
    }

    // ==========================================
    // 3.a APPROUVER UNE RÉSERVATION (AWAITING_PAYMENT + STRIPE)
    // ==========================================

    async approveReservation(
        reservationNumber: string,
        adminId: string,
        licenceChecked = false,
    ): Promise<Reservation> {
        const number = reservationNumber.trim().toUpperCase();
        const rules = await loadPlatformRules(this.dataSource);

        return this.dataSource.transaction(async (manager) => {
            const reservationRepository = manager.getRepository(Reservation);

            const reservation = await reservationRepository.findOne({
                where: { reservationNumber: number },
                lock: { mode: 'pessimistic_write' },
            });

            if (!reservation) {
                throw new NotFoundException('Reservation not found');
            }

            if (reservation.status !== ReservationStatus.PENDING) {
                throw new ConflictException('Only pending reservations can be approved');
            }

            if (reservation.pickupAt <= new Date()) {
                throw new ConflictException('Pickup date has already passed');
            }

            // Customer profile check
            const profileRepository = manager.getRepository(CustomerProfile);
            const profile = await profileRepository.findOne({
                where: { userId: reservation.customerId },
            });

            if (!profile) {
                throw new ConflictException('Customer profile is missing');
            }

            if (
                !profile.licenseNumber?.trim() ||
                !profile.licenseCountry?.trim() ||
                !profile.licenseIssuedOn ||
                !profile.licenseExpiresOn
            ) {
                throw new ConflictException('Customer driving license information is incomplete');
            }

            const returnDate = reservation.returnAt.toISOString().slice(0, 10);
            if (profile.licenseExpiresOn < returnDate) {
                throw new ConflictException('Driving license expires before the return date');
            }

            // Vehicle check
            const vehicle = await manager.getRepository(Vehicle).findOne({
                where: { id: reservation.vehicleId },
            });

            if (!vehicle) {
                throw new NotFoundException('Reserved vehicle not found');
            }

            if (vehicle.status !== VehicleStatus.ACTIVE) {
                throw new ConflictException('Vehicle is not active');
            }

            const categoryRows: { name: string }[] = await manager.query(
                `SELECT c.name FROM vehicle_models m
                 JOIN categories c ON c.id = m.category_id
                 WHERE m.id = $1::uuid`,
                [vehicle.modelId],
            );
            const eligibilityProblem = driverEligibilityProblem(
                profile,
                categoryRows?.[0]?.name,
                reservation.pickupAt,
                rules,
            );
            if (eligibilityProblem) {
                throw new ConflictException(eligibilityProblem);
            }

            // Réglage « permis vérifié » : l'administrateur atteste l'avoir contrôlé.
            if (rules.strictLicenceVerification) {
                const verification: { verifiedAt: Date | null }[] = await manager.query(
                    `SELECT license_verified_at AS "verifiedAt"
                     FROM customer_profiles WHERE user_id = $1::uuid`,
                    [reservation.customerId],
                );
                if (!verification?.[0]?.verifiedAt) {
                    if (!licenceChecked) {
                        throw new ConflictException({
                            statusCode: 409,
                            error: 'Conflict',
                            code: 'LICENCE_CHECK_REQUIRED',
                            message: `Check the customer's licence before approving: no. ${profile.licenseNumber} (${profile.licenseCountry}), issued ${profile.licenseIssuedOn}, valid until ${profile.licenseExpiresOn}.`,
                        });
                    }
                    await manager.query(
                        `UPDATE customer_profiles
                         SET license_verified_at = now(), license_verified_by = $2::uuid
                         WHERE user_id = $1::uuid`,
                        [reservation.customerId, adminId],
                    );
                }
            }

            const deadline = paymentDeadlineFrom(rules);

            reservation.status = ReservationStatus.AWAITING_PAYMENT;
            reservation.decidedBy = adminId;
            reservation.decidedAt = new Date();
            reservation.decisionReason = null;
            reservation.paymentDeadlineAt = deadline;

            // Generate Stripe Checkout session
            if (this.stripePaymentService) {
                const vehicleRows: { vehicleName: string }[] = await manager.query(
                    `SELECT concat_ws(' ', b.name, m.name) AS "vehicleName"
                     FROM vehicles v
                     JOIN vehicle_models m ON m.id = v.model_id
                     JOIN brands b ON b.id = m.brand_id
                     WHERE v.id = $1::uuid`,
                    [reservation.vehicleId],
                );
                const userRows: { email: string }[] = await manager.query(
                    `SELECT email FROM users WHERE id = $1::uuid`,
                    [reservation.customerId],
                );
                const session = await this.stripePaymentService.createCheckoutSession(
                    reservation,
                    userRows[0]?.email,
                    vehicleRows[0]?.vehicleName || 'Luxury Vehicle',
                    false, // Do not persist outside transaction; approveReservation saves reservation
                );
                reservation.stripeSessionId = session.sessionId;
                reservation.paymentUrl = session.paymentUrl;
                reservation.paymentDeadlineAt = session.paymentDeadlineAt;
            } else {
                reservation.stripeSessionId = `cs_test_${reservation.reservationNumber}`;
                reservation.paymentUrl = `/reservations/${reservation.reservationNumber}`;
            }

            const agencyDeadline = noShowDeadlineExpression('$2');
            const agencies: { agencyId: string; expiresAt: Date }[] =
                await manager.query(`
                    SELECT loc.id AS "agencyId",
                           ${agencyDeadline} AS "expiresAt"
                    FROM reservations r
                    JOIN vehicles v ON v.id = r.vehicle_id
                    JOIN reservation_preferences p ON p.reservation_id = r.id
                    JOIN rental_locations loc ON loc.id = p.pickup_location_id
                    WHERE r.id = $1::uuid
                      AND p.pickup_location_id = p.dropoff_location_id
                      AND loc.enabled = true
                      AND loc.can_pickup = true
                `, [
                    reservation.id,
                    Number(process.env.NO_SHOW_GRACE_PERIOD_MINUTES ?? 120),
                ]);

            if (agencies[0]) {
                const credential = newCheckInCode();
                await manager.query(`
                    INSERT INTO reservation_checkin_credentials
                        (reservation_id, customer_id, agency_id, code_hash, expires_at)
                    VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::timestamptz)
                    ON CONFLICT (reservation_id) DO UPDATE
                    SET customer_id = EXCLUDED.customer_id,
                        agency_id = EXCLUDED.agency_id,
                        code_hash = EXCLUDED.code_hash,
                        expires_at = EXCLUDED.expires_at,
                        created_at = now()
                `, [
                    reservation.id,
                    reservation.customerId,
                    agencies[0].agencyId,
                    checkInCodeHash(credential),
                    agencies[0].expiresAt,
                ]);
            }

            return reservationRepository.save(reservation);
        });
    }

    async cancelUnpaidReservation(
        reservationNumber: string,
        adminId?: string,
    ): Promise<Reservation> {
        const number = reservationNumber.trim().toUpperCase();

        return this.dataSource.transaction(async (manager) => {
            const reservationRepository = manager.getRepository(Reservation);
            const reservation = await reservationRepository.findOne({
                where: { reservationNumber: number },
                lock: { mode: 'pessimistic_write' },
            });

            if (!reservation) {
                throw new NotFoundException('Reservation not found');
            }

            if (reservation.status !== ReservationStatus.AWAITING_PAYMENT) {
                throw new ConflictException(
                    `Only awaiting payment reservations can be cancelled as unpaid. Current status: ${reservation.status}`,
                );
            }

            reservation.status = ReservationStatus.CANCELLED_UNPAID;
            reservation.decisionReason = 'Payment window expired (unpaid)';
            if (adminId) reservation.decidedBy = adminId;

            const saved = await reservationRepository.save(reservation);

            const archiveOutcome =
                await this.autoArchive?.archiveIfEligibleInManager(
                    manager,
                    saved.id,
                    {
                        source: 'admin_cancel_unpaid',
                        reason: 'Unpaid reservation cancelled in eligible finalized state.',
                        respectManualRestore: false,
                    },
                );
            if (archiveOutcome?.archived && archiveOutcome.archivedAt) {
                saved.archivedAt = archiveOutcome.archivedAt;
                saved.archivedBy = null;
            }

            return saved;
        });
    }

    // ==========================================
    // 3.b MODIFIER UNE RÉSERVATION PLANIFIABLE
    // ==========================================

    // L'administration peut corriger une réservation en attente ou
    // confirmée tant que la location n'a pas commencé. Toutes les
    // règles de réservation restent appliquées (véhicule actif, agence
    // attribuée, horaires d'ouverture, validité du permis,
    // chevauchements et délai de remise en service) et les prix sont
    // recalculés par le devis canonique. Aucun montant client n'est
    // accepté et aucun historique financier n'est modifié.
    async updateReservation(
        reservationNumber: string,
        dto: UpdateReservationDto,
    ): Promise<{
        reservation: Reservation;
        priceDifference: string;
    }> {
        const number = reservationNumber.trim().toUpperCase();

        // --------------------------------------
        // A. CHARGER ET QUALIFIER LA RÉSERVATION
        // --------------------------------------
        const current = await this.reservationsRepository.findOne({
            where: { reservationNumber: number },
        });
        if (!current) throw new NotFoundException('Reservation not found');

        // Seules les réservations encore planifiables sont modifiables.
        if (
            current.status !== ReservationStatus.PENDING &&
            current.status !== ReservationStatus.CONFIRMED
        ) {
            throw new ConflictException(
                'Only pending or confirmed reservations can be modified',
            );
        }
        if (current.pickupAt <= new Date()) {
            throw new ConflictException(
                'A reservation whose rental has started cannot be modified',
            );
        }

        // Une réservation déjà convertie en contrat de location relève du
        // workflow location/prolongation : jamais de modification ici, afin
        // de ne jamais altérer un historique financier engagé.
        const rentals: { id: string }[] = await this.dataSource.query(
            `SELECT id FROM rentals WHERE reservation_id = $1::uuid LIMIT 1`,
            [current.id],
        );
        if (rentals[0]) {
            throw new ConflictException(
                'This reservation already has a rental contract and must be handled from the rental workflow',
            );
        }

        // Options déjà souscrites : conservées telles quelles.
        const extraRows: { extraId: string }[] = await this.dataSource.query(
            `SELECT extra_id AS "extraId" FROM reservation_extras WHERE reservation_id = $1::uuid`,
            [current.id],
        );

        // --------------------------------------
        // B. FUSIONNER ET VALIDER LES NOUVELLES VALEURS
        // --------------------------------------
        const vehicleId = dto.vehicleId ?? current.vehicleId;
        const pickupAt = dto.pickupAt
            ? new Date(dto.pickupAt)
            : new Date(current.pickupAt);
        const returnAt = dto.returnAt
            ? new Date(dto.returnAt)
            : new Date(current.returnAt);
        if (
            Number.isNaN(pickupAt.getTime()) ||
            Number.isNaN(returnAt.getTime())
        ) {
            throw new BadRequestException('Invalid new rental period');
        }
        if (returnAt.getTime() <= pickupAt.getTime()) {
            throw new BadRequestException(
                'The return must be after the pickup',
            );
        }
        if (pickupAt.getTime() <= Date.now()) {
            throw new BadRequestException(
                'The pickup must remain in the future',
            );
        }

        // Le permis doit rester valide pendant toute la nouvelle période.
        const profiles: { licenseExpiresOn: string | null }[] =
            await this.dataSource.query(
                `SELECT license_expires_on AS "licenseExpiresOn"
                 FROM customer_profiles WHERE user_id = $1::uuid`,
                [current.customerId],
            );
        const licenceExpiry = profiles[0]?.licenseExpiresOn ?? null;
        if (
            licenceExpiry &&
            licenceExpiry < returnAt.toISOString().slice(0, 10)
        ) {
            throw new ConflictException(
                'The customer driving license expires before the new return date',
            );
        }

        // --------------------------------------
        // C. RÉÉVALUER LA DISPONIBILITÉ (hors réservation courante)
        // --------------------------------------
        const availability = await this.availability.check({
            vehicleId,
            pickupAt: pickupAt.toISOString(),
            returnAt: returnAt.toISOString(),
            excludeReservationId: current.id,
        });
        if (!availability.available) {
            throw new ConflictException(
                availability.message ??
                    'The new period is unavailable for this vehicle',
            );
        }

        // --------------------------------------
        // D. RECALCULER LE DEVIS AUTORITAIRE
        // --------------------------------------
        const quote = await this.premium.quote({
            vehicleId,
            pickupAt: pickupAt.toISOString(),
            returnAt: returnAt.toISOString(),
            extraIds: extraRows.map((row) => row.extraId),
            promotionCode: current.promotionCode ?? undefined,
        });

        const priceDifference = (
            Number(quote.totalAmount) - Number(current.totalAmount)
        ).toFixed(2);

        // --------------------------------------
        // E. APPLIQUER DANS UNE TRANSACTION VERROUILLÉE
        // --------------------------------------
        try {
            const reservation = await this.dataSource.transaction(
                async (manager) => {
                    const repository = manager.getRepository(Reservation);

                    // Verrou : empêche deux modifications simultanées.
                    const locked = await repository.findOne({
                        where: { reservationNumber: number },
                        lock: { mode: 'pessimistic_write' },
                    });
                    if (!locked) {
                        throw new NotFoundException('Reservation not found');
                    }
                    if (
                        locked.status !== ReservationStatus.PENDING &&
                        locked.status !== ReservationStatus.CONFIRMED
                    ) {
                        throw new ConflictException(
                            'Only pending or confirmed reservations can be modified',
                        );
                    }
                    if (locked.pickupAt <= new Date()) {
                        throw new ConflictException(
                            'A reservation whose rental has started cannot be modified',
                        );
                    }

                    const financialEntries: { id: string }[] =
                        await manager.query(
                            `SELECT id FROM payments
                             WHERE reservation_id = $1::uuid
                             LIMIT 1`,
                            [locked.id],
                        );
                    if (
                        financialEntries.length > 0 &&
                        (
                            Number(quote.totalAmount) !==
                                Number(locked.totalAmount) ||
                            Number(quote.depositAmount) !==
                                Number(locked.depositAmount)
                        )
                    ) {
                        throw new ConflictException(
                            'The agreed price and security deposit cannot change after a financial record exists',
                        );
                    }

                    const vehicles: {
                        daily_price: string;
                        security_deposit: string;
                    }[] = await manager.query(
                        `SELECT daily_price, security_deposit FROM vehicles
                         WHERE id = $1::uuid AND status = 'active'`,
                        [vehicleId],
                    );
                    if (!vehicles[0]) {
                        throw new ConflictException(
                            'Selected vehicle is not active',
                        );
                    }

                    // Valeurs figées recalculées, jamais fournies client.
                    locked.vehicleId = vehicleId;
                    locked.pickupAt = pickupAt;
                    locked.returnAt = returnAt;
                    locked.rentalDays = quote.rentalDays;
                    locked.dailyPrice = quote.dailyPrice;
                    locked.depositAmount = quote.depositAmount;
                    locked.totalAmount = quote.totalAmount;
                    locked.extrasAmount = quote.extrasAmount;
                    locked.deliveryAmount = quote.deliveryAmount;
                    locked.discountAmount = quote.discountAmount;
                    locked.promotionCode = quote.promotionCode;
                    await repository.save(locked);

                    if (
                        !quote.pickupLocationId ||
                        quote.dropoffLocationId !== quote.pickupLocationId
                    ) {
                        throw new ConflictException(
                            'The selected vehicle must use its assigned agency for both handovers',
                        );
                    }

                    // Update agency references without erasing legacy preference history.
                    await manager.query(
                        `INSERT INTO reservation_preferences
                           (reservation_id, pickup_method, delivery_address,
                            pickup_location_id, dropoff_location_id,
                            pickup_location_snapshot, dropoff_location_snapshot,
                            pickup_address, dropoff_address)
                         VALUES ($1::uuid, 'branch', NULL, $2::uuid, $3::uuid,
                                 $4, $5, NULL, NULL)
                         ON CONFLICT (reservation_id) DO UPDATE SET
                           pickup_location_id = EXCLUDED.pickup_location_id,
                           dropoff_location_id = EXCLUDED.dropoff_location_id,
                           pickup_location_snapshot = EXCLUDED.pickup_location_snapshot,
                           dropoff_location_snapshot = EXCLUDED.dropoff_location_snapshot`,
                        [
                            locked.id,
                            quote.pickupLocationId,
                            quote.dropoffLocationId,
                            quote.pickupLocationName,
                            quote.dropoffLocationName,
                        ],
                    );
                    await replaceAgencyHandoverPoints(
                        manager,
                        locked.id,
                        quote.pickupLocationId,
                        pickupAt,
                        returnAt,
                    );
                    if (locked.status === ReservationStatus.CONFIRMED) {
                        const updatedDeadline = noShowDeadlineExpression('$3');
                        await manager.query(
                            `UPDATE reservation_checkin_credentials c
                             SET agency_id = $2::uuid,
                                 expires_at = ${updatedDeadline}
                             FROM reservations r
                             LEFT JOIN rental_locations loc ON loc.id = $2::uuid
                             WHERE c.reservation_id = r.id
                               AND r.id = $1::uuid
                               AND c.consumed_at IS NULL
                               AND c.revoked_at IS NULL`,
                            [
                                locked.id,
                                quote.pickupLocationId,
                                Number(process.env.NO_SHOW_GRACE_PERIOD_MINUTES ?? 120),
                            ],
                        );
                    }

                    // Rafraîchir les montants d'options sur la nouvelle durée.
                    await manager.query(
                        `DELETE FROM reservation_extras WHERE reservation_id = $1::uuid`,
                        [locked.id],
                    );
                    for (const extra of quote.extras) {
                        await manager.query(
                            `INSERT INTO reservation_extras
                               (reservation_id,extra_id,name_snapshot,amount_snapshot,pricing_snapshot,unit_price_snapshot)
                             VALUES($1,$2,$3,$4,$5,$6)`,
                            [
                                locked.id,
                                extra.id,
                                extra.name,
                                extra.total,
                                extra.pricing,
                                extra.unitPrice,
                            ],
                        );
                    }

                    const updated = await repository.findOne({
                        where: { id: locked.id },
                    });
                    if (!updated) {
                        throw new NotFoundException('Reservation not found');
                    }
                    return updated;
                },
            );

            return { reservation, priceDifference };
        } catch (error) {
            rethrowBlockConflict(error);
        }
    }

    // ==========================================
    // 3.c PRÉVISUALISER UNE MODIFICATION
    // ==========================================

    // Mêmes règles serveur que la modification réelle, mais sans
    // aucune écriture : le front affiche la disponibilité et l'écart
    // de prix avant que l'administrateur confirme.
    async previewReservationEdit(
        reservationNumber: string,
        dto: UpdateReservationDto,
    ): Promise<{
        available: boolean;
        message: string | null;
        currentTotal: string;
        newTotal: string;
        priceDifference: string;
        rentalDays: number;
        dailyPrice: string;
        depositAmount: string;
        pickupLocationName: string | null;
        dropoffLocationName: string | null;
    }> {
        const number = reservationNumber.trim().toUpperCase();
        const current = await this.reservationsRepository.findOne({
            where: { reservationNumber: number },
        });
        if (!current) throw new NotFoundException('Reservation not found');
        if (
            current.status !== ReservationStatus.PENDING &&
            current.status !== ReservationStatus.CONFIRMED
        ) {
            throw new ConflictException(
                'Only pending or confirmed reservations can be modified',
            );
        }
        if (current.pickupAt <= new Date()) {
            throw new ConflictException(
                'A reservation whose rental has started cannot be modified',
            );
        }
        const rentals: { id: string }[] = await this.dataSource.query(
            `SELECT id FROM rentals WHERE reservation_id = $1::uuid LIMIT 1`,
            [current.id],
        );
        if (rentals[0]) {
            throw new ConflictException(
                'This reservation already has a rental contract and must be handled from the rental workflow',
            );
        }

        const extraRows: { extraId: string }[] = await this.dataSource.query(
            `SELECT extra_id AS "extraId" FROM reservation_extras WHERE reservation_id = $1::uuid`,
            [current.id],
        );

        const vehicleId = dto.vehicleId ?? current.vehicleId;
        const pickupAt = dto.pickupAt
            ? new Date(dto.pickupAt)
            : new Date(current.pickupAt);
        const returnAt = dto.returnAt
            ? new Date(dto.returnAt)
            : new Date(current.returnAt);
        if (
            Number.isNaN(pickupAt.getTime()) ||
            Number.isNaN(returnAt.getTime())
        ) {
            throw new BadRequestException('Invalid new rental period');
        }
        if (returnAt.getTime() <= pickupAt.getTime()) {
            throw new BadRequestException('The return must be after the pickup');
        }
        if (pickupAt.getTime() <= Date.now()) {
            throw new BadRequestException('The pickup must remain in the future');
        }

        const availability = await this.availability.check({
            vehicleId,
            pickupAt: pickupAt.toISOString(),
            returnAt: returnAt.toISOString(),
            excludeReservationId: current.id,
        });

        // Le devis reste calculé même si la période est indisponible,
        // afin d'afficher un écart de prix informatif.
        const quote = await this.premium.quote({
            vehicleId,
            pickupAt: pickupAt.toISOString(),
            returnAt: returnAt.toISOString(),
            extraIds: extraRows.map((row) => row.extraId),
            promotionCode: current.promotionCode ?? undefined,
        });

        return {
            available: availability.available,
            message: availability.message,
            currentTotal: current.totalAmount,
            newTotal: quote.totalAmount,
            priceDifference: (
                Number(quote.totalAmount) - Number(current.totalAmount)
            ).toFixed(2),
            rentalDays: quote.rentalDays,
            dailyPrice: quote.dailyPrice,
            depositAmount: quote.depositAmount,
            pickupLocationName: quote.pickupLocationName,
            dropoffLocationName: quote.dropoffLocationName,
        };
    }

    // ==========================================
    // 4. ARCHIVER UNE RÉSERVATION
    // ==========================================

    async archiveReservation(
        reservationNumber: string,
        adminId: string,
    ): Promise<Reservation> {
        return toggleReservationArchived(
            this.dataSource,
            this.autoArchive,
            reservationNumber,
            new Date(),
            adminId,
        );
    }

    // ==========================================
    // 5. RESTAURER UNE RÉSERVATION ARCHIVÉE
    // ==========================================

    async restoreReservation(
        reservationNumber: string,
        adminId?: string,
    ): Promise<Reservation> {
        return toggleReservationArchived(
            this.dataSource,
            this.autoArchive,
            reservationNumber,
            null,
            adminId ?? null,
        );
    }

    // ==========================================
    // 6. SUPPRIMER DÉFINITIVEMENT UNE RÉSERVATION
    // ==========================================

    async deleteReservation(
        reservationNumber: string,
    ): Promise<{ deleted: true }> {
        return deleteCancelledReservation(this.dataSource, reservationNumber);
    }
}
