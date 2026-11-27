import {
    BadRequestException,
    NotFoundException,
} from '@nestjs/common';
import { access, readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { Repository, SelectQueryBuilder } from 'typeorm';
import type { PublicVehicleDto } from './dto/public-vehicle.dto.js';
import { Brand } from './entities/brand.entity.js';
import { Category } from './entities/category.entity.js';
import { MediaType, VehicleImage } from './entities/vehicle-image.entity.js';
import { Vehicle, VehicleStatus } from './entities/vehicle.entity.js';
import {
    isAllowedImageMime,
    removeStoredVehicleMedia,
    storeVehicleMedia,
    vehicleImagesDir,
    type UploadedImageFile,
} from './vehicle-images.storage.js';

/** Scan `public/vehicles/` once to build a plate-indexed local photo fallback map. */
export async function buildLocalPhotoLookup(): Promise<{
    photoDir: string;
    matches: Map<string, string>;
}> {
    const photoDir = vehicleImagesDir();
    let filenames: string[];
    try {
        filenames = (await readdir(photoDir))
            .filter((name) => /\.(png|jpe?g|webp|avif|gif)$/i.test(name))
            .sort((a, b) => b.localeCompare(a));
    } catch {
        // Keep the catalog browsable even when the static directory is absent.
        filenames = [];
    }

    const matches = new Map<string, string>();
    for (const filename of filenames) {
        const match = /^(lc-\d{4})-(?:image-)?\d+\.(?:png|jpe?g|webp|avif|gif)$/i.exec(filename);
        if (match && !matches.has(match[1].toLowerCase())) {
            matches.set(match[1].toLowerCase(), filename);
        }
    }

    return { photoDir, matches };
}

/** Resolve a vehicle image URL, falling back non-destructively to disk files by plate. */
export async function resolveLocalPhotoUrl(
    photoDir: string,
    matches: Map<string, string>,
    licensePlate: string,
    currentUrl: string | null,
): Promise<string | null> {
    const normalizedPlate = (licensePlate ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    const fallbackFilename = matches.get(normalizedPlate);
    if (!fallbackFilename) {
        return currentUrl ?? null;
    }

    if (currentUrl && !currentUrl.startsWith('/vehicles/')) {
        return currentUrl;
    }
    if (currentUrl?.startsWith('/vehicles/')) {
        const imageFilename = basename(currentUrl);
        try {
            await access(join(photoDir, imageFilename));
            return currentUrl;
        } catch {
            // Referenced photo is missing on disk; fall back by license plate.
        }
    }

    return `/vehicles/${fallbackFilename}`;
}

/** Fill missing or broken local `/vehicles/` URLs and strip internal plate helpers. */
export async function restoreLocalCatalogPhotos(
    rows: Array<PublicVehicleDto & { _localPhotoPlate: string }>,
): Promise<PublicVehicleDto[]> {
    const { photoDir, matches } = await buildLocalPhotoLookup();

    return Promise.all(
        rows.map(async ({ _localPhotoPlate, ...vehicle }) => ({
            ...vehicle,
            imageUrl: await resolveLocalPhotoUrl(
                photoDir,
                matches,
                _localPhotoPlate,
                vehicle.imageUrl ?? null,
            ),
        })),
    );
}

/** Shared public catalog / availability projection exposing visitor-safe fields only. */
export function buildPublicVehicleQuery(
    vehiclesRepository: Repository<Vehicle>,
): SelectQueryBuilder<Vehicle> {
    return vehiclesRepository
        .createQueryBuilder('vehicle')
        .innerJoin('vehicle.model', 'model')
        .innerJoin(Brand, 'brand', 'brand.id = model.brandId')
        .innerJoin(Category, 'category', 'category.id = model.categoryId')
        .select('vehicle.id', 'id')
        .addSelect('brand.id', 'brandId')
        .addSelect('brand.name', 'brandName')
        .addSelect('brand.logo_url', 'brandLogoUrl')
        .addSelect('model.name', 'modelName')
        .addSelect('category.name', 'categoryName')
        .addSelect('vehicle.manufactureYear', 'manufactureYear')
        .addSelect('vehicle.color', 'color')
        .addSelect('vehicle.transmission', 'transmission')
        .addSelect('vehicle.fuelType', 'fuelType')
        .addSelect('vehicle.seats', 'seats')
        .addSelect('vehicle.powerHp', 'powerHp')
        .addSelect('vehicle.dailyPrice', 'dailyPrice')
        .addSelect('vehicle.securityDeposit', 'securityDeposit')
        .addSelect('vehicle.vehicleValue', 'vehicleValue')
        .addSelect('vehicle.description', 'description')
        .addSelect('vehicle.engine', 'engine')
        .addSelect('vehicle.torqueNm', 'torqueNm')
        .addSelect('vehicle.acceleration0To100', 'acceleration0To100')
        .addSelect('vehicle.topSpeedKmh', 'topSpeedKmh')
        .addSelect('vehicle.consumptionL100km', 'consumptionL100km')
        .addSelect('vehicle.isSpecial', 'isSpecial')
        .addSelect('vehicle.isLimited', 'isLimited')
        .addSelect('vehicle.editionSize', 'editionSize')
        .addSelect('vehicle.announcedAt', 'announcedAt')
        .addSelect(
            `(
                SELECT image.storage_path
                FROM vehicle_images image
                WHERE image.vehicle_id = vehicle.id
                  AND image.media_type = 'image'
                ORDER BY image.is_primary DESC,
                         image.sort_order ASC,
                         image.created_at DESC
                LIMIT 1
            )`,
            'imageUrl',
        )
        .addSelect(
            `(
                SELECT COUNT(*)::int
                FROM reservations reservation
                WHERE reservation.vehicle_id = vehicle.id
                  AND reservation.status IN (
                      'confirmed',
                      'converted',
                      'active_rental',
                      'completed'
                  )
            )`,
            'reservationCount',
        );
}

/** Return visitor-safe photo gallery items for an active vehicle. */
export async function getVehiclePublicMedia(
    vehiclesRepository: Repository<Vehicle>,
    vehicleImagesRepository: Repository<VehicleImage>,
    vehicleId: string,
) {
    const vehicle = await vehiclesRepository.findOne({
        where: { id: vehicleId, status: VehicleStatus.ACTIVE },
    });
    if (!vehicle) {
        throw new NotFoundException('Vehicle not found');
    }

    const photos = await vehicleImagesRepository.find({
        where: { vehicleId, mediaType: MediaType.IMAGE },
        order: { isPrimary: 'DESC', sortOrder: 'ASC', createdAt: 'DESC' },
    });

    return {
        photos: photos
            .filter((photo) => photo.mediaType === MediaType.IMAGE)
            .map((photo) => ({
                id: photo.id,
                url: photo.storagePath,
                alt: photo.altText ?? 'Vehicle photo',
            })),
    };
}

/** Append an uploaded photograph to a vehicle's gallery without overwriting its cover. */
export async function addVehicleGalleryPhoto(
    vehiclesRepository: Repository<Vehicle>,
    vehicleImagesRepository: Repository<VehicleImage>,
    licensePlate: string,
    file: UploadedImageFile | undefined,
): Promise<VehicleImage> {
    if (!file?.buffer?.length) {
        throw new BadRequestException('An image file is required');
    }
    if (!isAllowedImageMime(file.mimetype)) {
        throw new BadRequestException('Only JPEG, PNG, and WebP images are allowed');
    }
    if (file.size > 8 * 1024 * 1024) {
        throw new BadRequestException('Image exceeds 8 MB');
    }

    const vehicle = await vehiclesRepository.findOne({
        where: { licensePlate: licensePlate.trim().toUpperCase() },
    });
    if (!vehicle) {
        throw new NotFoundException('Vehicle not found');
    }

    const storagePath = await storeVehicleMedia(file, vehicle.licensePlate);
    try {
        const count = await vehicleImagesRepository.count({
            where: { vehicleId: vehicle.id, mediaType: MediaType.IMAGE },
        });
        const row = vehicleImagesRepository.create({
            vehicleId: vehicle.id,
            storagePath,
            mediaType: MediaType.IMAGE,
            altText: `${vehicle.licensePlate} — photo ${count + 1}`,
            isPrimary: count === 0,
            sortOrder: count,
        });
        return await vehicleImagesRepository.save(row);
    } catch (error) {
        await removeStoredVehicleMedia(storagePath);
        throw error;
    }
}

/** Upload and replace the primary cover image for a vehicle identified by plate. */
export async function savePrimaryVehicleImage(
    vehiclesRepository: Repository<Vehicle>,
    vehicleImagesRepository: Repository<VehicleImage>,
    licensePlate: string,
    file: UploadedImageFile | undefined,
): Promise<VehicleImage> {
    if (!file || !file.buffer || file.buffer.length === 0 || file.buffer.length > 8 * 1024 * 1024) {
        throw new BadRequestException('A valid image file (max 8 MB) is required');
    }
    if (!isAllowedImageMime(file.mimetype)) {
        throw new BadRequestException('Only JPEG, PNG, and WebP images are allowed');
    }

    const plate = licensePlate.trim().toUpperCase();
    const vehicle = await vehiclesRepository.findOne({
        where: { licensePlate: plate },
    });
    if (!vehicle) {
        throw new NotFoundException('Vehicle not found');
    }

    const storagePath = await storeVehicleMedia(file, plate);
    const previous = await vehicleImagesRepository.findOne({
        where: {
            vehicleId: vehicle.id,
            mediaType: MediaType.IMAGE,
            isPrimary: true,
        },
    });

    let image: VehicleImage;
    if (previous) {
        await removeStoredVehicleMedia(previous.storagePath);
        previous.storagePath = storagePath;
        previous.altText = `Photo ${plate}`;
        previous.createdAt = new Date();
        image = previous;
    } else {
        image = vehicleImagesRepository.create({
            vehicleId: vehicle.id,
            storagePath,
            mediaType: MediaType.IMAGE,
            altText: `Photo ${plate}`,
            isPrimary: true,
            sortOrder: 0,
        });
    }

    return vehicleImagesRepository.save(image);
}

/** Remove all stored images and rows associated with a vehicle license plate. */
export async function deleteVehicleImagesByPlate(
    vehiclesRepository: Repository<Vehicle>,
    vehicleImagesRepository: Repository<VehicleImage>,
    licensePlate: string,
): Promise<{ deleted: number; storagePaths: string[] }> {
    const vehicle = await vehiclesRepository.findOne({
        where: { licensePlate: licensePlate.trim().toUpperCase() },
    });
    if (!vehicle) {
        throw new NotFoundException('Vehicle not found');
    }

    const photos = await vehicleImagesRepository.find({
        where: { vehicleId: vehicle.id, mediaType: MediaType.IMAGE },
    });
    if (photos.length === 0) {
        throw new NotFoundException('No photo to delete for this vehicle');
    }

    for (const photo of photos) {
        await removeStoredVehicleMedia(photo.storagePath);
    }
    await vehicleImagesRepository.remove(photos);

    return {
        deleted: photos.length,
        storagePaths: photos.map((photo) => photo.storagePath),
    };
}

/** Delete one vehicle photo by id, normalize gallery order, and promote next photo if needed. */
export async function deleteVehicleMediaRowById(
    vehicleImagesRepository: Repository<VehicleImage>,
    mediaId: string,
): Promise<{
    deleted: number;
    id: string;
    vehicleId: string;
    mediaType: MediaType;
}> {
    const media = await vehicleImagesRepository.findOne({
        where: { id: mediaId },
    });
    if (!media) {
        throw new NotFoundException('Media not found');
    }
    if (media.mediaType !== MediaType.IMAGE) {
        throw new BadRequestException(
            'Only vehicle photographs can be changed through the active gallery',
        );
    }

    const { id: mediaRowId, vehicleId, mediaType, isPrimary } = media;
    await removeStoredVehicleMedia(media.storagePath);
    await vehicleImagesRepository.remove(media);

    const remaining = await vehicleImagesRepository.find({
        where: { vehicleId, mediaType },
        order: { isPrimary: 'DESC', sortOrder: 'ASC', createdAt: 'ASC' },
    });
    if (remaining.length > 0) {
        if (isPrimary) {
            remaining[0].isPrimary = true;
        }
        const reordered = remaining.map((item, index) => {
            item.sortOrder = index;
            return item;
        });
        await vehicleImagesRepository.save(reordered);
    }

    return {
        deleted: 1,
        id: mediaRowId,
        vehicleId,
        mediaType,
    };
}

/** Atomically promote the selected gallery photo to primary and persist gallery order. */
export async function setPrimaryVehicleGalleryPhoto(
    vehicleImagesRepository: Repository<VehicleImage>,
    mediaId: string,
): Promise<VehicleImage> {
    return vehicleImagesRepository.manager.transaction(async (manager) => {
        const repository = manager.getRepository(VehicleImage);
        const photo = await repository.findOne({
            where: { id: mediaId, mediaType: MediaType.IMAGE },
        });
        if (!photo) {
            throw new NotFoundException('Vehicle photo not found');
        }

        await repository.update(
            { vehicleId: photo.vehicleId, mediaType: MediaType.IMAGE, isPrimary: true },
            { isPrimary: false },
        );

        const existingGallery =
            typeof repository.find === 'function'
                ? await repository.find({
                      where: { vehicleId: photo.vehicleId, mediaType: MediaType.IMAGE },
                      order: { sortOrder: 'ASC', createdAt: 'ASC' },
                  })
                : [];

        photo.isPrimary = true;
        photo.sortOrder = 0;

        if (existingGallery.length > 0) {
            const remaining = existingGallery.filter((item) => item.id !== photo.id);
            for (const [index, item] of remaining.entries()) {
                item.isPrimary = false;
                item.sortOrder = index + 1;
            }
            await repository.save([photo, ...remaining]);
            return photo;
        }

        return repository.save(photo);
    });
}
