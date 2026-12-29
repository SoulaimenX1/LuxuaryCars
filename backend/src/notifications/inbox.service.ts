import { paymentWindowLabel } from '../settings/platform-rules.js';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { Reservation } from '../reservations/entities/reservation.entity.js';
import { EmailOutboxService } from './email-outbox.service.js';
import { checkLicence } from './licence-check.js';

type NoticeCategory = 'reservations' | 'rentals' | 'payments' | 'security' | 'fleet' | 'general';
type NoticePriority = 'info' | 'success' | 'warning' | 'critical';
type ReservationEvent =
  | 'created'
  | 'awaiting_payment'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'cancelled_unpaid'
  | 'active_rental'
  | 'completed';

export interface InboxItem {
  id: string;
  category: NoticeCategory;
  priority: NoticePriority;
  title: string;
  message: string;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

@Injectable()
export class InboxService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InboxService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;

  // Diffusion temps réel (Server-Sent Events).
  // Un ensemble d'écouteurs par destinataire : un abonné ne reçoit
  // JAMAIS les avis d'un autre utilisateur. Le suivi est en mémoire :
  // PostgreSQL reste la source de vérité persistante (rejouable après
  // reconnexion via GET /notifications/inbox).
  private readonly listeners = new Map<string, Set<(item: InboxItem) => void>>();

  constructor(
    private readonly db: DataSource,
    @Optional()
    private readonly emailOutbox?: EmailOutboxService,
  ) {}

  // Abonnement au flux d'un utilisateur. La fonction retournée
  // supprime l'abonnement (appelée à la fermeture du flux SSE).
  subscribe(userId: string, listener: (item: InboxItem) => void): () => void {
    let listeners = this.listeners.get(userId);
    if (!listeners) {
      listeners = new Set();
      this.listeners.set(userId, listeners);
    }
    listeners.add(listener);
    return () => {
      const current = this.listeners.get(userId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) this.listeners.delete(userId);
    };
  }

  // Envoyer un avis uniquement aux flux de SON destinataire.
  private publish(userId: string, item: InboxItem): void {
    const listeners = this.listeners.get(userId);
    if (!listeners) return;
    for (const listener of listeners) {
      try {
        listener(item);
      } catch (error) {
        this.logger.warn(`Notification stream listener failed: ${String(error)}`);
      }
    }
  }

  // La pagination est bornée côté serveur : jamais de lecture globale des comptes.
  async list(userId: string, category: string, unread: boolean, offset: number): Promise<InboxItem[]> {
    const categories = new Set(['all', 'reservations', 'rentals', 'payments', 'security', 'fleet', 'general']);
    const selected = categories.has(category) ? category : 'all';
    const rows = await this.db.query(`
      SELECT id,category,priority,title,message,action_url AS "actionUrl",
             read_at AS "readAt",created_at AS "createdAt"
      FROM user_notifications
      WHERE recipient_id=$1 AND archived_at IS NULL
        AND ($2::text='all' OR category=$2)
        AND ($3::boolean=false OR read_at IS NULL)
      ORDER BY created_at DESC,id DESC LIMIT 30 OFFSET $4`,
      [userId, selected, unread, Math.min(Math.max(offset, 0), 3000)]);
    return rows as InboxItem[];
  }

  async unreadCount(userId: string): Promise<number> {
    const rows = await this.db.query(`SELECT count(*)::int AS total FROM user_notifications
      WHERE recipient_id=$1 AND read_at IS NULL AND archived_at IS NULL`, [userId]);
    return Number(rows[0]?.total ?? 0);
  }

  async markRead(userId: string, id: string): Promise<boolean> {
    // TypeORM 1.x : un UPDATE ... RETURNING renvoie [lignes, nombre affecté].
    const result = await this.db.query(`UPDATE user_notifications SET read_at=coalesce(read_at,now())
      WHERE id=$1 AND recipient_id=$2 AND archived_at IS NULL RETURNING id`, [id, userId]);
    const rows: { id: string }[] = Array.isArray(result?.[0]) ? result[0] : result;
    return rows.length > 0;
  }

  async readAll(userId: string): Promise<void> {
    await this.db.query(`UPDATE user_notifications SET read_at=now()
      WHERE recipient_id=$1 AND read_at IS NULL AND archived_at IS NULL`, [userId]);
  }

  async archive(userId: string, id: string): Promise<boolean> {
    // TypeORM 1.x : un UPDATE ... RETURNING renvoie [lignes, nombre affecté].
    const result = await this.db.query(`UPDATE user_notifications SET archived_at=now()
      WHERE id=$1 AND recipient_id=$2 AND archived_at IS NULL RETURNING id`, [id, userId]);
    const rows: { id: string }[] = Array.isArray(result?.[0]) ? result[0] : result;
    return rows.length > 0;
  }

  async preferences(userId: string) {
    const rows = await this.db.query(`SELECT booking_updates AS "bookingUpdates",
      rental_reminders AS "rentalReminders",fleet_news AS "fleetNews",
      email_enabled AS "emailEnabled" FROM notification_preferences WHERE user_id=$1`, [userId]);
    return rows[0] ?? { bookingUpdates: true, rentalReminders: true, fleetNews: true, emailEnabled: false };
  }

  async updatePreferences(userId: string, values: {
    bookingUpdates: boolean; rentalReminders: boolean; fleetNews: boolean; emailEnabled: boolean;
  }) {
    await this.db.query(`INSERT INTO notification_preferences
      (user_id,booking_updates,rental_reminders,fleet_news,email_enabled)
      VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(user_id) DO UPDATE SET booking_updates=EXCLUDED.booking_updates,
      rental_reminders=EXCLUDED.rental_reminders,fleet_news=EXCLUDED.fleet_news,
      email_enabled=EXCLUDED.email_enabled,updated_at=now()`,
      [userId,values.bookingUpdates,values.rentalReminders,values.fleetNews,values.emailEnabled]);
    return this.preferences(userId);
  }

  private async insert(recipientId: string, category: NoticeCategory, priority: NoticePriority,
    title: string, message: string, url: string, eventKey: string, entityId: string | null): Promise<void> {
    // ON CONFLICT : plusieurs tentatives (ou instances) ne produisent pas de doublons.
    // Les paramètres sont castés explicitement : PostgreSQL ne doit pas
    // déduire un type différent pour un même paramètre réutilisé ($2).
    const rows: {
      id: string;
      category: NoticeCategory;
      priority: NoticePriority;
      title: string;
      message: string;
      action_url: string | null;
      read_at: Date | null;
      created_at: Date;
    }[] = await this.db.query(`INSERT INTO user_notifications
      (recipient_id,category,priority,title,message,action_url,event_key,entity_type,entity_id)
      SELECT id,$2::varchar,$3::varchar,$4::varchar,$5::text,$6::varchar,$7::varchar,
        CASE WHEN $8::uuid IS NULL THEN NULL ELSE 'reservation' END,$8::uuid
      FROM users WHERE id=$1::uuid AND status='active'
        AND (
          ($2::text='reservations' AND (SELECT booking_updates FROM notification_preferences WHERE user_id=users.id) IS DISTINCT FROM false)
          OR ($2::text='rentals' AND (SELECT rental_reminders FROM notification_preferences WHERE user_id=users.id) IS DISTINCT FROM false)
          OR ($2::text='fleet' AND (SELECT fleet_news FROM notification_preferences WHERE user_id=users.id) IS DISTINCT FROM false)
          OR ($2::text NOT IN ('reservations','rentals','fleet'))
        )
      ON CONFLICT(recipient_id,event_key) DO NOTHING
      RETURNING id,category,priority,title,message,action_url,read_at,created_at`,
      [recipientId,category,priority,title,message,url,eventKey,entityId]);

    // Temps réel : pousser uniquement une ligne RÉELLEMENT créée
    // (ON CONFLICT ... DO NOTHING ne renvoie aucune ligne en cas de
    // doublon). Les données sont filtrées par destinataire : un flux
    // ne peut jamais recevoir les avis d'un autre utilisateur.
    const created = rows[0];
    if (created) {
      this.publish(recipientId, {
        id: created.id,
        category: created.category,
        priority: created.priority,
        title: created.title,
        message: created.message,
        actionUrl: created.action_url,
        readAt: created.read_at ? new Date(created.read_at).toISOString() : null,
        createdAt: new Date(created.created_at).toISOString(),
      });
    }
  }

  // Décrit une réservation pour une notification administrative :
  // nom du client et véhicule (marque + modèle). Lecture seule,
  // aucune donnée sensible n'est exposée.
  private async describeReservation(
    reservation: Reservation,
  ): Promise<{ customerName: string; vehicleName: string }> {
    const rows: { customerName: string | null; vehicleName: string | null }[] =
      await this.db.query(
        `SELECT TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS "customerName",
                TRIM(CONCAT(b.name, ' ', m.name)) AS "vehicleName"
         FROM reservations r
         LEFT JOIN users u ON u.id = r.customer_id
         LEFT JOIN vehicles v ON v.id = r.vehicle_id
         LEFT JOIN vehicle_models m ON m.id = v.model_id
         LEFT JOIN brands b ON b.id = m.brand_id
         WHERE r.id = $1::uuid`,
        [reservation.id],
      );
    return {
      customerName: rows[0]?.customerName?.trim() || 'A customer',
      vehicleName: rows[0]?.vehicleName?.trim() || 'a vehicle',
    };
  }

  // Informe le client du sort de sa caution ; n'échoue jamais.
  async safelyNotifyDepositSettled(reservationId: string, settled: {
    customerId: string; reservationNumber: string; refundAmount: string;
    retainedAmount: string; reason: string | null;
  }): Promise<void> {
    const parts = [`Deposit for reservation ${settled.reservationNumber}: EUR ${settled.refundAmount} given back`];
    if (Number(settled.retainedAmount) > 0) parts.push(`EUR ${settled.retainedAmount} kept. Reason: ${settled.reason}`);
    try {
      await this.insert(settled.customerId, 'reservations', 'info', 'Your deposit has been settled',
        `${parts.join(', ')}${parts.length === 1 ? '.' : ''}`, '/account/payments',
        `reservation:${reservationId}:deposit_settled:customer`, reservationId);
    } catch (error) {
      this.logger.warn(`Deposit notice unavailable: ${String(error)}`);
    }
  }

  // À appeler UNIQUEMENT après le commit de la réservation.
  async reservationEvent(event: ReservationEvent, reservation: Reservation): Promise<void> {
    const number = reservation.reservationNumber;
    const reason = event === 'rejected' ? ` Reason: ${reservation.decisionReason || 'Not specified'}.` : '';
    const map: Record<ReservationEvent, { title: string; message: string; priority: NoticePriority }> = {
      created: { title: 'Reservation received — Pending approval', message: `Your reservation request ${number} is awaiting review.`, priority: 'info' },
      awaiting_payment: { title: 'Reservation approved — Payment required', message: `Reservation ${number} has been approved! You have ${paymentWindowLabel(reservation.paymentDeadlineAt)} to complete your secure payment.`, priority: 'info' },
      confirmed: { title: 'Reservation confirmed — Payment received', message: `Your payment for reservation ${number} is verified and confirmed.`, priority: 'success' },
      rejected: { title: 'Reservation request declined', message: `Your reservation request ${number} was declined.${reason}`, priority: 'warning' },
      cancelled: { title: 'Reservation cancelled', message: `Reservation ${number} has been cancelled.`, priority: 'warning' },
      cancelled_unpaid: { title: 'Reservation cancelled — Payment expired', message: `Reservation ${number} was cancelled because the payment window expired.`, priority: 'warning' },
      active_rental: { title: 'Vehicle active rental started', message: `Your rental journey for reservation ${number} is now active. Enjoy your journey.`, priority: 'success' },
      completed: { title: 'Rental completed & deposit processed', message: `Reservation ${number} is completed and your security deposit has been processed.`, priority: 'success' },
    };
    const notification = map[event];
    const customerLink = event === 'awaiting_payment'
      ? `/account/payments/${number}`
      : event === 'completed' || event === 'confirmed'
        ? '/account/payments'
        : '/account/reservations';
    await this.insert(reservation.customerId, 'reservations', notification.priority,
      notification.title, notification.message, customerLink,
      `reservation:${reservation.id}:${event}:customer`, reservation.id);

    const admins: { id: string }[] = await this.db.query(
      `SELECT id FROM users WHERE role='admin' AND status='active'`);
    if (admins.length) {
      // Notification administrative enrichie : qui a réservé quel véhicule.
      // Le lien cible la réservation précise (focus) pour qu'un clic ouvre
      // directement la bonne fiche dans la gestion des réservations.
      const { customerName, vehicleName } =
        await this.describeReservation(reservation);
      const adminMap: Record<ReservationEvent, { title: string; message: string; priority: NoticePriority }> = {
        created: {
          title: 'New reservation request',
          message: `${customerName} requested ${vehicleName} — reservation ${number}.`,
          priority: 'info',
        },
        awaiting_payment: {
          title: 'Reservation approved — awaiting payment',
          message: `Reservation ${number} for ${customerName} was approved. Awaiting payment within ${paymentWindowLabel(reservation.paymentDeadlineAt)}.`,
          priority: 'info',
        },
        confirmed: {
          title: 'New confirmed reservation',
          message: `${customerName} confirmed ${vehicleName} — reservation ${number}.`,
          priority: 'success',
        },
        rejected: {
          title: 'Reservation declined',
          message: `Reservation ${number} for ${customerName} was declined.`,
          priority: 'warning',
        },
        cancelled: {
          title: 'Reservation cancelled',
          message: `Reservation ${number} for ${customerName} was cancelled.`,
          priority: 'warning',
        },
        cancelled_unpaid: {
          title: 'Payment expired — cancelled',
          message: `Reservation ${number} for ${customerName} expired unpaid. Vehicle released.`,
          priority: 'warning',
        },
        active_rental: {
          title: 'Handover complete — active rental',
          message: `${customerName} picked up ${vehicleName} — reservation ${number} is active.`,
          priority: 'success',
        },
        completed: {
          title: 'Return processed & rental closed',
          message: `Reservation ${number} (${vehicleName}) closed and deposit settled.`,
          priority: 'success',
        },
      };
      const adminNotice = adminMap[event];
      const focusUrl =
        `/admin/reservations?focus=${encodeURIComponent(number)}`;
      for (const admin of admins) {
        await this.insert(admin.id, 'reservations', adminNotice.priority,
          adminNotice.title, adminNotice.message, focusUrl,
          `reservation:${reservation.id}:${event}:admin`, reservation.id);
      }
    }

    if (this.emailOutbox) {
      await this.emailOutbox.safelyNotifyReservationEvent(event, reservation);
    }
  }

  // Les annonces ciblent uniquement les membres actifs ayant conservé l'option Fleet News.
  async broadcastFleet(vehicleId: string, title: string, message: string): Promise<void> {
    await this.db.query(`INSERT INTO user_notifications
      (recipient_id,category,priority,title,message,action_url,event_key,entity_type,entity_id)
      SELECT u.id,'fleet','info',$2,$3,'/vehicles',$4,'vehicle',$1
      FROM users u LEFT JOIN notification_preferences p ON p.user_id=u.id
      WHERE u.status='active' AND p.fleet_news IS DISTINCT FROM false
      ON CONFLICT(recipient_id,event_key) DO NOTHING`,
      [vehicleId,title,message,`fleet:new:${vehicleId}`]);
  }

  // Permis enregistré : contrôle automatique, puis avis au client et aux
  // administrateurs. Renvoie les remarques du contrôle.
  async licenseUpdated(userId: string): Promise<string[]> {
    const [profile]: {
      name: string; number: string; country: string;
      dateOfBirth: string; issuedOn: string; expiresOn: string;
    }[] = await this.db.query(
      `SELECT TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS name,
              p.license_number AS number, p.license_country AS country,
              p.date_of_birth::text AS "dateOfBirth",
              p.license_issued_on::text AS "issuedOn",
              p.license_expires_on::text AS "expiresOn"
       FROM customer_profiles p JOIN users u ON u.id = p.user_id
       WHERE p.user_id = $1::uuid`, [userId]);
    if (!profile) return [];

    const settings: { key: string; value: string }[] = await this.db.query(
      `SELECT key, value FROM platform_settings
       WHERE key IN ('supercar_min_age', 'hypercar_min_age', 'min_licence_years')`);
    const rule = (key: string, fallback: number) => {
      const value = Number.parseInt(settings.find((row) => row.key === key)?.value ?? '', 10);
      return Number.isFinite(value) ? value : fallback;
    };
    const notes = checkLicence(profile, {
      supercarMinAge: rule('supercar_min_age', 25),
      hypercarMinAge: rule('hypercar_min_age', 28),
      minLicenceYears: rule('min_licence_years', 2),
    });

    await this.insert(userId, 'security', notes.length ? 'warning' : 'success', 'Driving licence saved',
      notes.length ? `Your driving licence is saved. ${notes.join(' ')}` : 'Your driving licence is saved. You can now book a car.',
      '/account/profile', `licence:updated:${Date.now()}`, null);

    // Même permis, même clé : changer seulement l'adresse ne dérange pas l'équipe.
    const { number, country, dateOfBirth, issuedOn, expiresOn } = profile;
    const version = createHash('sha256')
      .update([number, country, dateOfBirth, issuedOn, expiresOn].join('|')).digest('hex').slice(0, 16);
    const admins: { id: string }[] = await this.db.query(
      `SELECT id FROM users WHERE role = 'admin' AND status = 'active'`);
    for (const admin of admins) {
      await this.insert(admin.id, 'security', notes.length ? 'warning' : 'info',
        notes.length ? 'Driving licence to check' : 'New driving licence',
        `${profile.name} added a driving licence (${country}, ending ${number.slice(-4)}, valid until ${expiresOn}). ${notes.length ? notes.join(' ') : 'Automatic check: no problem found.'}`,
        `/admin/customers?customerId=${userId}&tab=licence`, `licence:${userId}:${version}:admin`, null);
    }
    return notes;
  }

  async safelyLicenseUpdated(userId: string): Promise<string[]> {
    try { return await this.licenseUpdated(userId); }
    catch (error) {
      this.logger.warn(`Licence notice unavailable: ${String(error)}`);
      return [];
    }
  }

  // Rappel « permis manquant » : avertit un client connecté qui n'a pas
  // encore enregistré son permis de conduire. Appelé à chaque connexion :
  // l'avis n'est créé que si aucun profil client (permis) n'existe pour
  // cet utilisateur actif. La catégorie « security » n'est jamais filtrée
  // par les préférences de notification.
  async licenseRequired(userId: string): Promise<void> {
    const profiles = await this.db.query(
      `SELECT 1 FROM customer_profiles WHERE user_id=$1 LIMIT 1`, [userId]);
    if (profiles.length > 0) return;
    await this.insert(userId, 'security', 'warning', 'Driving licence required',
      'You must register your driving licence to be able to book a vehicle.',
      '/account/profile', `licence:required:${Date.now()}`, null);
  }

  async safelyLicenseRequired(userId: string): Promise<void> {
    try { await this.licenseRequired(userId); }
    catch (error) { this.logger.warn(`Licence reminder unavailable: ${String(error)}`); }
  }

  async safelyNotify(event: ReservationEvent, reservation: Reservation): Promise<void> {
    try { await this.reservationEvent(event, reservation); }
    catch (error) { this.logger.error('Notification failed after committed reservation', error); }
  }

  async safelyReservationNoShow(
    customerId: string,
    reservationId: string,
  ): Promise<void> {
    try {
      const rows: InboxItem[] = await this.db.query(`
        SELECT id, category, priority, title, message,
               action_url AS "actionUrl", read_at AS "readAt",
               created_at AS "createdAt"
        FROM user_notifications
        WHERE recipient_id = $1::uuid
          AND event_key = $2
        LIMIT 1
      `, [customerId, `reservation:${reservationId}:no_show:customer`]);
      if (rows[0]) this.publish(customerId, rows[0]);
      if (this.emailOutbox) {
        await this.emailOutbox.safelyNotifyReservationNoShow(customerId, reservationId);
      }
    } catch (error) {
      this.logger.error('No-show notification could not be published', error);
    }
  }

  async safelyCheckInCodeIssued(input: {
    customerId: string;
    reservationId?: string;
    reservationNumber: string;
    code: string;
    expiresAt: Date | string;
    agencyName?: string;
  }): Promise<void> {
    if (!this.emailOutbox) return;
    await this.emailOutbox.safelyNotifyCheckInCodeIssued(input);
  }

  // Rappels 48h, 24h et 2h avant les événements. Le job peut tourner sur plusieurs instances.
  async scanReminders(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      // Une seule alerte par date d'expiration, même avec plusieurs serveurs.
      const expiringLicences: { user_id: string; license_expires_on: string }[] = await this.db.query(`
        SELECT user_id,license_expires_on FROM customer_profiles
        WHERE license_expires_on >= current_date
          AND license_expires_on <= current_date + interval '30 days'`);
      for (const profile of expiringLicences) {
        await this.insert(profile.user_id, 'security', 'warning', 'Driving licence expires soon',
          `Your driving licence expires on ${new Date(profile.license_expires_on).toISOString().slice(0, 10)}. Please update it before booking.`,
          '/account/profile', `licence:expiry:${new Date(profile.license_expires_on).toISOString().slice(0, 10)}`, null);
      }
      for (const [kind, column] of [['pickup', 'pickup_at'], ['return', 'return_at']] as const) {
        for (const hours of [48, 24, 2]) {
          const reservations: Reservation[] = await this.db.query(`SELECT * FROM reservations
            WHERE status IN ('confirmed','converted')
              AND ${column} BETWEEN now() + ($1::int * interval '1 hour') - interval '15 minutes'
                             AND now() + ($1::int * interval '1 hour')`, [hours]);
          for (const reservation of reservations) {
            const id = reservation.id;
            const number = (reservation as unknown as { reservation_number: string }).reservation_number;
            const customer = (reservation as unknown as { customer_id: string }).customer_id;
            const eventKey = `reminder:${id}:${kind}:${hours}h`;
            await this.insert(customer, 'rentals', hours === 2 ? 'warning' : 'info',
              `${kind === 'pickup' ? 'Pick-up' : 'Drop-off'} in ${hours} hours`,
              `Reminder for reservation ${number}. Check your booking for the confirmed location and time.`,
              '/account/reservations',eventKey,id);
          }
        }
      }
    } catch (error) { this.logger.warn(`Reminder scan unavailable: ${String(error)}`); }
    finally { this.running = false; }
  }

  onModuleInit(): void {
    void this.scanReminders();
    // Aucun package externe : intervalle 15 minutes, anti-doublons SQL.
    this.timer = setInterval(() => { void this.scanReminders(); }, 15 * 60_000);
    this.timer.unref?.();
  }
  onModuleDestroy(): void { if (this.timer) clearInterval(this.timer); }
}
