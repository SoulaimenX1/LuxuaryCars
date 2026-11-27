
import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';

import {
    ILike,
    In,
    QueryFailedError,
    Repository,
} from 'typeorm';

// ==========================================
// ENTITÉS POSTGRESQL
// ==========================================

import {
    Brand,
} from './entities/brand.entity.js';

import {
    Category,
} from './entities/category.entity.js';

import {
    VehicleModel,
} from './entities/vehicle-model.entity.js';

import {
    Vehicle,
    VehicleStatus,
} from './entities/vehicle.entity.js';

import {
    VehicleImage,
    MediaType,
} from './entities/vehicle-image.entity.js';

// ==========================================
// STOCKAGE DISQUE DES MÉDIAS (PHOTOS / VIDÉOS)
// ==========================================

import type {
    UploadedImageFile,
} from './vehicle-images.storage.js';

import {
    addVehicleGalleryPhoto,
    buildPublicVehicleQuery,
    deleteVehicleImagesByPlate,
    deleteVehicleMediaRowById,
    getVehiclePublicMedia,
    restoreLocalCatalogPhotos,
    savePrimaryVehicleImage,
    setPrimaryVehicleGalleryPhoto,
} from './vehicle-media.queries.js';

import {
    finishVehicleMaintenance,
    getFleetMaintenanceOverview,
    getVehicleMaintenanceSummary,
    startVehicleMaintenance,
    type MaintenanceSchemaState,
} from './vehicle-maintenance.queries.js';

import {
    createBrandQuery,
    createCategoryQuery,
    createModelQuery,
    deleteBrandLogoQuery,
    deleteBrandQuery,
    deleteCategoryQuery,
    deleteModelQuery,
    deleteVehicleQuery,
    findAllBrandsQuery,
    uploadBrandLogoQuery,
} from './vehicle-catalog.queries.js';

// ==========================================
// DTO DE CRÉATION
// ==========================================

import {
    CreateBrandDto,
} from './dto/create-brand.dto.js';

import {
    CreateCategoryDto,
} from './dto/create-category.dto.js';

import {
    CreateVehicleModelDto,
} from './dto/create-vehicle-model.dto.js';

import {
    CreateVehicleDto,
} from './dto/create-vehicle.dto.js';

// ==========================================
// DTO DE MODIFICATION ET DE CONSULTATION
// ==========================================

import {
    UpdateVehicleDto,
} from './dto/update-vehicle.dto.js';

import type {
    PublicVehicleDto,
} from './dto/public-vehicle.dto.js';

import {
    CheckAvailabilityDto,
} from './dto/check-availability.dto.js';

import {
    FinishMaintenanceDto,
    StartMaintenanceDto,
} from './dto/maintenance.dto.js';

// Service de notifications : une nouvelle voiture
// alimente automatiquement le flux du site.
import {
    NotificationsService,
} from '../notifications/notifications.service.js';

@Injectable()
export class VehiclesService {
    constructor(
        // Accès à la table brands.
        @InjectRepository(Brand)
        private readonly brandsRepository:
            Repository<Brand>,

        // Accès à la table categories.
        @InjectRepository(Category)
        private readonly categoriesRepository:
            Repository<Category>,

        // Accès à la table vehicle_models.
        @InjectRepository(VehicleModel)
        private readonly modelsRepository:
            Repository<VehicleModel>,

        // Accès à la table vehicles.
        @InjectRepository(Vehicle)
        private readonly vehiclesRepository:
            Repository<Vehicle>,

        // Accès à la table vehicle_images (photos).
        @InjectRepository(VehicleImage)
        private readonly vehicleImagesRepository:
            Repository<VehicleImage>,

        // Créer les notifications du site.
        private readonly notificationsService:
            NotificationsService,
    ) { }

    // ==========================================
    // 1. CONSULTER LES MARQUES
    // ==========================================

    async findAllBrands(options?: { inFleetOnly?: boolean }): Promise<Brand[]> {
        return findAllBrandsQuery(this.brandsRepository, options);
    }

    async findAllCategories(): Promise<Category[]> {
        return this.categoriesRepository.find({ order: { name: 'ASC' } });
    }

    async findAllModels(): Promise<VehicleModel[]> {
        return this.modelsRepository.find({ order: { name: 'ASC' } });
    }

    async createBrand(dto: CreateBrandDto): Promise<Brand> {
        return createBrandQuery(this.brandsRepository, dto);
    }

    async uploadBrandLogo(brandId: string, file: UploadedImageFile): Promise<Brand> {
        return uploadBrandLogoQuery(this.brandsRepository, brandId, file);
    }

    async deleteBrandLogo(brandId: string): Promise<Brand> {
        return deleteBrandLogoQuery(this.brandsRepository, brandId);
    }

    async createCategory(dto: CreateCategoryDto): Promise<Category> {
        return createCategoryQuery(this.categoriesRepository, dto);
    }

    async createModel(dto: CreateVehicleModelDto): Promise<VehicleModel> {
        return createModelQuery(
            {
                brandsRepository: this.brandsRepository,
                categoriesRepository: this.categoriesRepository,
                modelsRepository: this.modelsRepository,
            },
            dto,
        );
    }

    async deleteBrand(id: string, force = false): Promise<{ deleted: true }> {
        return deleteBrandQuery(
            {
                brandsRepository: this.brandsRepository,
                modelsRepository: this.modelsRepository,
            },
            id,
            force,
        );
    }

    async deleteCategory(id: string, force = false): Promise<{ deleted: true }> {
        return deleteCategoryQuery(
            {
                categoriesRepository: this.categoriesRepository,
                modelsRepository: this.modelsRepository,
            },
            id,
            force,
        );
    }

    async deleteModel(id: string, force = false): Promise<{ deleted: true }> {
        return deleteModelQuery(
            {
                modelsRepository: this.modelsRepository,
                vehiclesRepository: this.vehiclesRepository,
            },
            id,
            force,
        );
    }

    async deleteVehicle(licensePlate: string): Promise<{ deleted: true }> {
        return deleteVehicleQuery(this.vehiclesRepository, licensePlate);
    }

    // ==========================================
    // 7. CONSULTER LES VOITURES (ADMIN)
    // ==========================================

    async findAllVehicles(): Promise<Vehicle[]> {
        // Cette méthode retourne les données internes.
        // Elle est réservée aux administrateurs.
        const vehicles =
            await this.vehiclesRepository.find({
                relations: {
                    model: true,
                },

                order: {
                    createdAt: 'DESC',
                },
            });

        // ------------------------------------------
        // ASSOCIER LES PHOTOS
        // ------------------------------------------
        //
        // Les photos sont chargées séparément puis
        // rattachées à chaque voiture. Cela évite une
        // relation TypeORM circulaire entre les entités
        // Vehicle et VehicleImage.

        if (vehicles.length > 0) {
            const images =
                await this.vehicleImagesRepository.find({
                    where: {
                        vehicleId: In(
                            vehicles.map(
                                (vehicle) => vehicle.id,
                            ),
                        ),
                        mediaType: MediaType.IMAGE,
                    },

                    order: {
                        isPrimary: 'DESC',
                        sortOrder: 'ASC',
                        createdAt: 'DESC',
                    },
                });

            const imagesByVehicle =
                new Map<string, VehicleImage[]>();

            for (const image of images) {
                const list = imagesByVehicle.get(
                    image.vehicleId,
                );

                if (list) {
                    list.push(image);
                } else {
                    imagesByVehicle.set(
                        image.vehicleId,
                        [image],
                    );
                }
            }

            for (const vehicle of vehicles) {
                vehicle.images =
                    imagesByVehicle.get(vehicle.id) ?? [];
            }
        }

        return vehicles;
    }

    // ==========================================
    // 8. ENREGISTRER UNE VOITURE
    // ==========================================

    async createVehicle(
        dto: CreateVehicleDto,
    ): Promise<Vehicle> {
        // Nettoyer les informations reçues.
        const brandName = dto.brandName.trim();
        const modelName = dto.modelName.trim();

        const licensePlate =
            dto.licensePlate.trim().toUpperCase();

        const vin =
            dto.vin.trim().toUpperCase();

        // ------------------------------------------
        // A. RECHERCHER LA MARQUE
        // ------------------------------------------

        const brand =
            await this.brandsRepository.findOne({
                where: {
                    name: ILike(brandName),
                },
            });

        if (!brand) {
            throw new NotFoundException(
                'Brand not found',
            );
        }

        // ------------------------------------------
        // B. RECHERCHER LE MODÈLE
        // ------------------------------------------

        const model =
            await this.modelsRepository.findOne({
                where: {
                    brandId: brand.id,
                    name: ILike(modelName),
                },
            });

        if (!model) {
            throw new NotFoundException(
                'Vehicle model not found for this brand',
            );
        }

        // ------------------------------------------
        // C. VÉRIFIER L'IMMATRICULATION
        // ------------------------------------------

        const existingPlate =
            await this.vehiclesRepository.findOne({
                where: {
                    licensePlate,
                },
            });

        if (existingPlate) {
            throw new ConflictException(
                'This license plate already exists',
            );
        }

        // ------------------------------------------
        // D. VÉRIFIER LE NUMÉRO VIN
        // ------------------------------------------

        const existingVin =
            await this.vehiclesRepository.findOne({
                where: {
                    vin,
                },
            });

        if (existingVin) {
            throw new ConflictException(
                'This VIN already exists',
            );
        }

        // ------------------------------------------
        // E. PRÉPARER LA VOITURE
        // ------------------------------------------

        const vehicle =
            this.vehiclesRepository.create({
                // Associer automatiquement le modèle.
                modelId: model.id,

                manufactureYear:
                    dto.manufactureYear,

                licensePlate,
                vin,

                color:
                    dto.color?.trim() ?? null,

                transmission:
                    dto.transmission,

                fuelType:
                    dto.fuelType,

                seats:
                    dto.seats ?? 2,

                powerHp:
                    dto.powerHp ?? null,

                // PostgreSQL utilise le type NUMERIC.
                dailyPrice:
                    dto.dailyPrice.toFixed(2),

                securityDeposit:
                    dto.securityDeposit.toFixed(2),

                // Valeur du véhicule (toujours un nombre réel > 0).
                vehicleValue:
                    dto.vehicleValue.toFixed(2),

                mileageKm:
                    dto.mileageKm ?? 0,

                description:
                    dto.description?.trim() ?? null,

                // Caractéristiques éditoriales.
                engine:
                    dto.engine?.trim() ?? null,

                torqueNm:
                    dto.torqueNm ?? null,

                acceleration0To100:
                    dto.acceleration0To100 !== undefined
                        ? dto.acceleration0To100.toFixed(1)
                        : null,

                topSpeedKmh:
                    dto.topSpeedKmh ?? null,

                consumptionL100km:
                    dto.consumptionL100km !== undefined
                        ? dto.consumptionL100km.toFixed(1)
                        : null,

                isSpecial:
                    dto.isSpecial ?? false,

                isLimited:
                    dto.isLimited ?? false,

                editionSize:
                    dto.editionSize ?? null,

                // Une nouvelle voiture est active.
                status:
                    VehicleStatus.ACTIVE,
            });

        // ------------------------------------------
        // F. ENREGISTRER LA VOITURE
        // ------------------------------------------

        try {
            // Enregistrer la voiture.
            const savedVehicle =
                await this.vehiclesRepository.save(
                    vehicle,
                );

            // Publier automatiquement une notification :
            // édition limitée > édition spéciale > nouveau.
            await this.notificationsService
                .notifyNewVehicle({
                    vehicleId: savedVehicle.id,
                    brandName: brand.name,
                    modelName: model.name,
                    isSpecial:
                        savedVehicle.isSpecial === true,
                    isLimited:
                        savedVehicle.isLimited === true,
                    editionSize:
                        savedVehicle.editionSize ?? null,
                });

            return savedVehicle;
        } catch (error) {
            // Gérer les contraintes UNIQUE
            // sur l'immatriculation et le VIN.
            if (
                error instanceof QueryFailedError &&
                (error.driverError as { code?: string })
                    .code === '23505'
            ) {
                throw new ConflictException(
                    'License plate or VIN already exists',
                );
            }

            throw error;
        }
    }

    // ==========================================
    // 9. MODIFIER UNE VOITURE
    // ==========================================

    async updateVehicle(
        licensePlate: string,
        dto: UpdateVehicleDto,
    ): Promise<Vehicle> {
        // Nettoyer l'immatriculation.
        const plate =
            licensePlate.trim().toUpperCase();

        // Retrouver la voiture.
        const vehicle =
            await this.vehiclesRepository.findOne({
                where: {
                    licensePlate: plate,
                },
            });

        if (!vehicle) {
            throw new NotFoundException(
                'Vehicle not found',
            );
        }

        // Vérifier qu'au moins un champ
        // a été envoyé pour modification.
        const hasChanges = [
            dto.dailyPrice,
            dto.securityDeposit,
            dto.vehicleValue,
            dto.mileageKm,
            dto.status,
            dto.color,
            dto.description,
            dto.engine,
            dto.torqueNm,
            dto.acceleration0To100,
            dto.topSpeedKmh,
            dto.consumptionL100km,
            dto.isSpecial,
            dto.isLimited,
            dto.editionSize,
        ].some(
            (value) => value !== undefined,
        );

        if (!hasChanges) {
            throw new BadRequestException(
                'No vehicle information provided',
            );
        }

        // Le kilométrage ne peut pas diminuer.
        if (
            dto.mileageKm !== undefined &&
            dto.mileageKm < vehicle.mileageKm
        ) {
            throw new BadRequestException(
                'Mileage cannot be lower than current mileage',
            );
        }

        // Modifier le prix si nécessaire.
        if (dto.dailyPrice !== undefined) {
            vehicle.dailyPrice =
                dto.dailyPrice.toFixed(2);
        }

        // Modifier la caution si nécessaire.
        if (
            dto.securityDeposit !== undefined
        ) {
            vehicle.securityDeposit =
                dto.securityDeposit.toFixed(2);
        }

        // Modifier la valeur du véhicule si nécessaire.
        if (dto.vehicleValue !== undefined) {
            vehicle.vehicleValue =
                dto.vehicleValue.toFixed(2);
        }

        // Modifier le kilométrage si nécessaire.
        if (dto.mileageKm !== undefined) {
            vehicle.mileageKm =
                dto.mileageKm;
        }

        // Modifier le statut si nécessaire.
        if (dto.status !== undefined) {
            if (
                vehicle.status !== VehicleStatus.MAINTENANCE &&
                dto.status === VehicleStatus.MAINTENANCE
            ) {
                throw new ConflictException(
                    'Cannot set vehicle status to maintenance directly. Use Put in Maintenance with a reason.',
                );
            }
            if (
                vehicle.status === VehicleStatus.MAINTENANCE &&
                dto.status !== VehicleStatus.MAINTENANCE
            ) {
                throw new ConflictException(
                    'Cannot exit maintenance via generic status update. Use Finish Maintenance after confirming repairs and safety checks.',
                );
            }
            vehicle.status =
                dto.status;
        }

        // Modifier ou supprimer la couleur.
        if (dto.color !== undefined) {
            vehicle.color =
                dto.color === null
                    ? null
                    : dto.color.trim() || null;
        }

        // Modifier ou supprimer la description.
        if (dto.description !== undefined) {
            vehicle.description =
                dto.description === null
                    ? null
                    : dto.description.trim() || null;
        }

        // Modifier ou supprimer la motorisation.
        if (dto.engine !== undefined) {
            vehicle.engine =
                dto.engine === null
                    ? null
                    : dto.engine.trim() || null;
        }

        // Modifier le couple.
        if (dto.torqueNm !== undefined) {
            vehicle.torqueNm = dto.torqueNm;
        }

        // Modifier le 0 à 100 km/h.
        if (dto.acceleration0To100 !== undefined) {
            vehicle.acceleration0To100 =
                dto.acceleration0To100 !== null
                    ? dto.acceleration0To100.toFixed(1)
                    : null;
        }

        // Modifier la vitesse maximale.
        if (dto.topSpeedKmh !== undefined) {
            vehicle.topSpeedKmh = dto.topSpeedKmh;
        }

        // Modifier la consommation.
        if (dto.consumptionL100km !== undefined) {
            vehicle.consumptionL100km =
                dto.consumptionL100km !== null
                    ? dto.consumptionL100km.toFixed(1)
                    : null;
        }

        // Modifier les marqueurs d'édition.
        if (dto.isSpecial !== undefined) {
            vehicle.isSpecial = dto.isSpecial;
        }

        if (dto.isLimited !== undefined) {
            vehicle.isLimited = dto.isLimited;
        }

        if (dto.editionSize !== undefined) {
            vehicle.editionSize = dto.editionSize;
        }

        // Enregistrer les modifications.
        return await this.vehiclesRepository.save(
            vehicle,
        );
    }

    // Seules les photographies sont exposées au catalogue public.
    async getPublicMedia(vehicleId: string) {
        return getVehiclePublicMedia(
            this.vehiclesRepository,
            this.vehicleImagesRepository,
            vehicleId,
        );
    }

    // Add a photograph to the vehicle gallery without replacing its cover.
    async addGalleryPhoto(licensePlate: string, file: UploadedImageFile | undefined) {
        return addVehicleGalleryPhoto(
            this.vehiclesRepository,
            this.vehicleImagesRepository,
            licensePlate,
            file,
        );
    }

    // ==========================================
    // 9 bis. ENREGISTRER LA PHOTO D'UN VÉHICULE
    // ==========================================

    async saveVehicleImage(
        licensePlate: string,
        file: UploadedImageFile | undefined,
    ): Promise<VehicleImage> {
        return savePrimaryVehicleImage(
            this.vehiclesRepository,
            this.vehicleImagesRepository,
            licensePlate,
            file,
        );
    }

    // ==========================================
    // 9 quinquies. SUPPRIMER LA PHOTO D'UN VÉHICULE
    // ==========================================

    async deleteVehicleImage(
        licensePlate: string,
    ): Promise<{ deleted: number; storagePaths: string[] }> {
        return deleteVehicleImagesByPlate(
            this.vehiclesRepository,
            this.vehicleImagesRepository,
            licensePlate,
        );
    }

    // ==========================================
    // 9 sexies bis. SUPPRIMER UN MÉDIA PAR SON ID
    // ==========================================

    async deleteVehicleMediaById(
        mediaId: string,
    ): Promise<{
        deleted: number;
        id: string;
        vehicleId: string;
        mediaType: MediaType;
    }> {
        return deleteVehicleMediaRowById(this.vehicleImagesRepository, mediaId);
    }

    async setPrimaryVehiclePhoto(mediaId: string): Promise<VehicleImage> {
        return setPrimaryVehicleGalleryPhoto(this.vehicleImagesRepository, mediaId);
    }

    // ==========================================
    // 10. CONSULTER LE CATALOGUE PUBLIC
    // ==========================================

    async findPublicCatalog():
        Promise<PublicVehicleDto[]> {
        const rows = await buildPublicVehicleQuery(this.vehiclesRepository)
            .addSelect('vehicle.licensePlate', '_localPhotoPlate')
            .where(
                'vehicle.status = :status',
                {
                    status: VehicleStatus.ACTIVE,
                },
            )
            .orderBy(
                'brand.name',
                'ASC',
            )
            .addOrderBy(
                'model.name',
                'ASC',
            )
            .getRawMany<PublicVehicleDto & { _localPhotoPlate: string }>();

        return restoreLocalCatalogPhotos(rows);
    }

    // ==========================================
    // MÉTHODE PRIVÉE : CONVERTIR UNE DATE
    // ==========================================

    private parseDate(
        value: string,
        fieldName: string,
    ): Date {
        // Construire une date UTC à minuit.
        //
        // Exemple :
        // 2026-10-15 devient
        // 2026-10-15T00:00:00.000Z.

        const date = new Date(
            `${value}T00:00:00.000Z`,
        );

        // Vérifier que la date existe réellement.
        // Cela permet de refuser des dates
        // incorrectes, comme le 30 février.
        if (
            Number.isNaN(date.getTime()) ||
            date.toISOString().slice(0, 10) !== value
        ) {
            throw new BadRequestException(
                `${fieldName} must be a valid date`,
            );
        }

        return date;
    }

    // ==========================================
    // 11. RECHERCHER LES VOITURES DISPONIBLES
    // ==========================================

    async findAvailableVehicles(
        dto: CheckAvailabilityDto,
    ): Promise<PublicVehicleDto[]> {

        // ------------------------------------------
        // A. CONVERTIR LES DATES
        // ------------------------------------------

        const startAt = this.parseDate(
            dto.from,
            'from',
        );

        const endAt = this.parseDate(
            dto.to,
            'to',
        );

        // ------------------------------------------
        // B. VÉRIFIER L'ORDRE DES DATES
        // ------------------------------------------

        // La date de retour doit être
        // postérieure à la date de départ.
        if (endAt <= startAt) {
            throw new BadRequestException(
                'Return date must be after pickup date',
            );
        }

        // ------------------------------------------
        // C. RECHERCHER LES VOITURES DISPONIBLES
        // ------------------------------------------

        // La fonction PostgreSQL
        // find_available_vehicles()
        // vérifie automatiquement :
        //
        // 1. Le statut active de la voiture.
        // 2. L'absence de réservation incompatible.
        // 3. L'absence de maintenance programmée.
        //
        // Les paramètres sont transmis séparément
        // afin de ne jamais construire une requête SQL
        // avec des dates concaténées manuellement.

        const rows = await buildPublicVehicleQuery(this.vehiclesRepository)
            .addSelect('vehicle.licensePlate', '_localPhotoPlate')

            .where(
                'vehicle.status = :status',
                {
                    status: VehicleStatus.ACTIVE,
                },
            )

            .andWhere(
                `vehicle.id IN (
          SELECT available.id
          FROM find_available_vehicles(
            CAST(:startAt AS timestamptz),
            CAST(:endAt AS timestamptz)
          ) AS available
        )`,
                {
                    startAt: startAt.toISOString(),
                    endAt: endAt.toISOString(),
                },
            )

            // Afficher les résultats par marque
            // puis par nom de modèle.
            .orderBy(
                'brand.name',
                'ASC',
            )

            .addOrderBy(
                'model.name',
                'ASC',
            )

            // Retourner uniquement les
            // informations du catalogue public.
            .getRawMany<PublicVehicleDto & { _localPhotoPlate: string }>();

        return restoreLocalCatalogPhotos(rows);
    }

    // ==========================================
    // 12. GESTION MANUELLE DE LA MAINTENANCE
    // ==========================================

    private readonly maintenanceState: MaintenanceSchemaState = {
        ready: false,
    };

    async getMaintenanceOverview() {
        return getFleetMaintenanceOverview(
            this.vehiclesRepository.manager,
            this.maintenanceState,
        );
    }

    async getMaintenanceSummary(vehicleId: string) {
        return getVehicleMaintenanceSummary(
            this.vehiclesRepository.manager,
            this.maintenanceState,
            vehicleId,
        );
    }

    async startMaintenance(
        vehicleId: string,
        dto: StartMaintenanceDto,
        adminId: string,
    ) {
        return startVehicleMaintenance(
            this.vehiclesRepository.manager,
            this.maintenanceState,
            vehicleId,
            dto,
            adminId,
        );
    }

    async finishMaintenance(
        vehicleId: string,
        dto: FinishMaintenanceDto,
        adminId: string,
    ) {
        return finishVehicleMaintenance(
            this.vehiclesRepository.manager,
            this.maintenanceState,
            vehicleId,
            dto,
            adminId,
        );
    }
}
