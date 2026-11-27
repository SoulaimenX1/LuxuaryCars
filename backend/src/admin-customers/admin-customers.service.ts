import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AccountStatus, User, UserRole } from '../users/entities/user.entity.js';
import { CustomerProfile } from '../customer-profiles/entities/customer-profile.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';

// Résultat renvoyé par une bascule de statut de compte.
export interface AccountStatusChange {
  id: string;
  status: AccountStatus;
  changed: boolean;
}

@Injectable()
export class AdminCustomersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(CustomerProfile) private readonly profiles: Repository<CustomerProfile>,
    @InjectRepository(Reservation) private readonly reservations: Repository<Reservation>,
  ) {}

  // Les informations de permis sont accessibles uniquement à l'admin.
  async findAll() {
    const users = await this.users.find({
      where: { role: UserRole.CUSTOMER },
      order: { createdAt: 'DESC' },
    });
    const profiles = await this.profiles.find();
    const reservations = await this.reservations.find({ order: { createdAt: 'DESC' } });
    const byUser = new Map(profiles.map((profile) => [profile.userId, profile]));

    type VehicleIdentityRow = {
      vehicleId: string;
      brandId: string | null;
      brandName: string | null;
      modelName: string | null;
      brandLogoUrl: string | null;
      categoryName: string | null;
      licensePlate: string | null;
      vehicleYear: number | null;
      imageUrl: string | null;
    };
    const vehicleIdentityMap = new Map<string, VehicleIdentityRow>();
    const vehicleIds = Array.from(new Set(reservations.map((r) => r.vehicleId).filter(Boolean)));
    if (vehicleIds.length > 0 && typeof this.reservations.manager?.query === 'function') {
      try {
        const rows = (await this.reservations.manager.query(
          `SELECT v.id AS "vehicleId",
                  b.id AS "brandId",
                  b.name AS "brandName",
                  m.name AS "modelName",
                  b.logo_url AS "brandLogoUrl",
                  c.name AS "categoryName",
                  v.license_plate AS "licensePlate",
                  v.manufacture_year AS "vehicleYear",
                  (SELECT vi.storage_path FROM vehicle_images vi
                   WHERE vi.vehicle_id = v.id AND vi.media_type = 'image'
                   ORDER BY vi.is_primary DESC, vi.sort_order ASC, vi.created_at DESC
                   LIMIT 1) AS "imageUrl"
           FROM vehicles v
           JOIN vehicle_models m ON m.id = v.model_id
           JOIN brands b ON b.id = m.brand_id
           LEFT JOIN categories c ON c.id = m.category_id
           WHERE v.id = ANY($1::uuid[])`,
          [vehicleIds],
        )) as VehicleIdentityRow[];
        for (const row of rows) {
          vehicleIdentityMap.set(row.vehicleId, row);
        }
      } catch {
        // Non-blocking enrichment if raw query is unavailable in isolated unit tests
      }
    }

    return users
      .map(({ id, firstName, lastName, email, phone, status, createdAt }) => ({
        id,
        firstName,
        lastName,
        email,
        phone,
        status,
        createdAt,
        profile: byUser.get(id) ?? null,
        reservations: reservations
          .filter(
            (reservation) =>
              reservation.customerId === id && String(reservation.status) !== 'no_show',
          )
          .map((reservation) => {
            const v = vehicleIdentityMap.get(reservation.vehicleId);
            if (!v) return reservation;
            const vehicleName = [v.brandName, v.modelName].filter(Boolean).join(' ').trim();
            return Object.assign({}, reservation, {
              vehicleName: vehicleName || null,
              brandId: v.brandId ?? null,
              brandName: v.brandName ?? null,
              modelName: v.modelName ?? null,
              brandLogoUrl: v.brandLogoUrl ?? null,
              categoryName: v.categoryName ?? null,
              licensePlate: v.licensePlate ?? null,
              vehicleYear: v.vehicleYear ?? null,
              imageUrl: v.imageUrl ?? null,
            });
          }),
      }));
  }

  async findById(id: string) {
    const customers = await this.findAll();
    const customer = customers.find((item) => item.id === id);
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  // ==========================================
  // GESTION DU STATUT DU COMPTE CLIENT
  // ==========================================

  // Suspendre un compte client : le client ne peut plus se connecter
  // ni effectuer la moindre action authentifiée (le JwtAuthGuard
  // refuse tout jeton dont le compte n'est plus actif). Aucune
  // réservation ni donnée financière existante n'est modifiée.
  async suspendCustomer(id: string, adminId: string): Promise<AccountStatusChange> {
    return this.changeAccountStatus(id, adminId, AccountStatus.SUSPENDED);
  }

  // Réactiver un compte précédemment suspendu. Opération idempotente.
  async reactivateCustomer(id: string, adminId: string): Promise<AccountStatusChange> {
    return this.changeAccountStatus(id, adminId, AccountStatus.ACTIVE);
  }

  private async changeAccountStatus(
    id: string,
    adminId: string,
    status: AccountStatus,
  ): Promise<AccountStatusChange> {
    // Un administrateur ne peut pas suspendre/désactiver son propre
    // compte par erreur depuis la gestion clientèle.
    if (id === adminId) {
      throw new BadRequestException(
        'Administrators cannot change the status of their own account',
      );
    }

    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('Customer not found');

    // Seuls les comptes clients sont concernés : jamais un staff
    // ni un autre administrateur.
    if (user.role !== UserRole.CUSTOMER) {
      throw new BadRequestException(
        'Only customer accounts can be suspended or reactivated',
      );
    }

    // Idempotence : déjà dans l'état demandé, on renvoie l'existant
    // sans écriture ni erreur.
    if (user.status === status) {
      return { id: user.id, status: user.status, changed: false };
    }

    user.status = status;
    await this.users.save(user);
    return { id: user.id, status: user.status, changed: true };
  }
}
