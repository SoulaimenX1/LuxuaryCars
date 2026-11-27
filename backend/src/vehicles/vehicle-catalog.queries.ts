import { ConflictException, NotFoundException } from '@nestjs/common';
import {
    ILike,
    In,
    QueryFailedError,
    type EntityManager,
    type Repository,
} from 'typeorm';
import { Brand } from './entities/brand.entity.js';
import { Category } from './entities/category.entity.js';
import { VehicleModel } from './entities/vehicle-model.entity.js';
import { Vehicle, VehicleStatus } from './entities/vehicle.entity.js';
import {
    deleteBrandLogoFile,
    saveBrandLogoFile,
} from './brand-logos.storage.js';
import type { UploadedImageFile } from './vehicle-images.storage.js';
import type { CreateBrandDto } from './dto/create-brand.dto.js';
import type { CreateCategoryDto } from './dto/create-category.dto.js';
import type { CreateVehicleModelDto } from './dto/create-vehicle-model.dto.js';

export interface VehicleCatalogRepos {
    brandsRepository: Repository<Brand>;
    categoriesRepository: Repository<Category>;
    modelsRepository: Repository<VehicleModel>;
    vehiclesRepository: Repository<Vehicle>;
}

function isPgErrorCode(error: unknown, code: string): boolean {
    return (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string } | undefined)?.code === code
    );
}

function assertNotInUse(
    label: string,
    dependents: number,
    dependentLabel: string,
): void {
    if (dependents > 0) {
        throw new ConflictException(
            `This ${label} is used by ${dependents} ${dependentLabel}. Use a forced delete to remove it together with them.`,
        );
    }
}

async function saveWithConflict<T extends object>(
    repository: Repository<T>,
    entity: T,
    conflictMessage: string,
): Promise<T> {
    try {
        return await repository.save(entity);
    } catch (error) {
        if (isPgErrorCode(error, '23505')) {
            throw new ConflictException(conflictMessage);
        }
        throw error;
    }
}

async function deleteModelsCascade(
    modelsRepository: Repository<VehicleModel>,
    models: VehicleModel[],
    entityLabel: string,
    finish: (manager: EntityManager) => Promise<unknown>,
): Promise<void> {
    const modelIds = models.map((model) => model.id);

    try {
        await modelsRepository.manager.transaction(async (manager) => {
            if (modelIds.length > 0) {
                // Linked vehicles go first; PostgreSQL 23503 aborts the whole transaction
                // if any vehicle still holds reservations or customer reviews.
                await manager.delete(Vehicle, { modelId: In(modelIds) });
                await manager.delete(VehicleModel, { id: In(modelIds) });
            }
            await finish(manager);
        });
    } catch (error) {
        if (isPgErrorCode(error, '23503')) {
            throw new ConflictException(
                `This ${entityLabel} contains vehicles with reservations or reviews. Delete those vehicles first to preserve rental history.`,
            );
        }
        throw error;
    }
}

/** Return brands ordered alphabetically, optionally filtered to brands with active vehicles. */
export async function findAllBrandsQuery(
    brandsRepository: Repository<Brand>,
    options?: { inFleetOnly?: boolean },
): Promise<Brand[]> {
    if (options?.inFleetOnly) {
        const rows = await brandsRepository
            .createQueryBuilder('brand')
            .innerJoin('vehicle_models', 'model', 'model.brand_id = brand.id')
            .innerJoin('vehicles', 'vehicle', 'vehicle.model_id = model.id')
            .where('vehicle.status = :status', { status: VehicleStatus.ACTIVE })
            .select('brand.id', 'id')
            .addSelect('brand.name', 'name')
            .addSelect('brand.logo_url', 'logoUrl')
            .groupBy('brand.id')
            .addGroupBy('brand.name')
            .addGroupBy('brand.logo_url')
            .orderBy('brand.name', 'ASC')
            .getRawMany<{ id: string; name: string; logoUrl: string | null }>();

        return rows.map((row) => {
            const brand = new Brand();
            brand.id = row.id;
            brand.name = row.name;
            brand.logoUrl = row.logoUrl ?? null;
            return brand;
        });
    }

    return brandsRepository.find({ order: { name: 'ASC' } });
}

/** Create a vehicle brand, rejecting case-insensitive duplicates. */
export async function createBrandQuery(
    brandsRepository: Repository<Brand>,
    dto: CreateBrandDto,
): Promise<Brand> {
    const name = dto.name.trim();
    const existingBrand = await brandsRepository.findOne({ where: { name: ILike(name) } });
    if (existingBrand) {
        throw new ConflictException('This brand already exists');
    }

    const brand = brandsRepository.create({ name });
    return saveWithConflict(brandsRepository, brand, 'This brand already exists');
}

/** Replace and persist the logo file for a brand. */
export async function uploadBrandLogoQuery(
    brandsRepository: Repository<Brand>,
    brandId: string,
    file: UploadedImageFile,
): Promise<Brand> {
    const brand = await brandsRepository.findOne({ where: { id: brandId } });
    if (!brand) {
        throw new NotFoundException(`Brand not found (ID: ${brandId}).`);
    }

    if (brand.logoUrl) {
        await deleteBrandLogoFile(brand.logoUrl);
    }

    const { storagePath } = await saveBrandLogoFile(brand.name, file);
    brand.logoUrl = storagePath;
    return brandsRepository.save(brand);
}

/** Delete an existing brand logo file and clear its stored path. */
export async function deleteBrandLogoQuery(
    brandsRepository: Repository<Brand>,
    brandId: string,
): Promise<Brand> {
    const brand = await brandsRepository.findOne({ where: { id: brandId } });
    if (!brand) {
        throw new NotFoundException(`Brand not found (ID: ${brandId}).`);
    }

    if (brand.logoUrl) {
        await deleteBrandLogoFile(brand.logoUrl);
        brand.logoUrl = null;
        return brandsRepository.save(brand);
    }
    return brand;
}

/** Create a vehicle category, rejecting case-insensitive duplicates. */
export async function createCategoryQuery(
    categoriesRepository: Repository<Category>,
    dto: CreateCategoryDto,
): Promise<Category> {
    const name = dto.name.trim();
    const existingCategory = await categoriesRepository.findOne({ where: { name: ILike(name) } });
    if (existingCategory) {
        throw new ConflictException('This category already exists');
    }

    const category = categoriesRepository.create({
        name,
        description: dto.description?.trim() ?? null,
    });
    return saveWithConflict(categoriesRepository, category, 'This category already exists');
}

/** Create a vehicle model linked to an existing brand and category. */
export async function createModelQuery(
    repos: Pick<
        VehicleCatalogRepos,
        'brandsRepository' | 'categoriesRepository' | 'modelsRepository'
    >,
    dto: CreateVehicleModelDto,
): Promise<VehicleModel> {
    const brandName = dto.brandName.trim();
    const categoryName = dto.categoryName.trim();
    const name = dto.name.trim();

    const brand = await repos.brandsRepository.findOne({ where: { name: ILike(brandName) } });
    if (!brand) {
        throw new NotFoundException('Brand not found');
    }

    const category = await repos.categoriesRepository.findOne({
        where: { name: ILike(categoryName) },
    });
    if (!category) {
        throw new NotFoundException('Category not found');
    }

    const existingModel = await repos.modelsRepository.findOne({
        where: { brandId: brand.id, name: ILike(name) },
    });
    if (existingModel) {
        throw new ConflictException('This vehicle model already exists');
    }

    const model = repos.modelsRepository.create({
        brandId: brand.id,
        categoryId: category.id,
        name,
    });
    return saveWithConflict(
        repos.modelsRepository,
        model,
        'This vehicle model already exists',
    );
}

/** Delete a brand (optionally cascading linked models and unused vehicles) and its logo file. */
export async function deleteBrandQuery(
    repos: Pick<VehicleCatalogRepos, 'brandsRepository' | 'modelsRepository'>,
    id: string,
    force = false,
): Promise<{ deleted: true }> {
    const brand = await repos.brandsRepository.findOne({ where: { id } });
    if (!brand) {
        throw new NotFoundException('Brand not found');
    }

    const linkedModels = await repos.modelsRepository.find({ where: { brandId: id } });
    if (!force) {
        assertNotInUse('brand', linkedModels.length, 'vehicle model(s)');
    }

    await deleteModelsCascade(repos.modelsRepository, linkedModels, 'brand', (manager) =>
        manager.delete(Brand, { id: brand.id }),
    );

    if (brand.logoUrl) {
        await deleteBrandLogoFile(brand.logoUrl);
    }

    return { deleted: true };
}

/** Delete a category (optionally cascading linked models and unused vehicles). */
export async function deleteCategoryQuery(
    repos: Pick<VehicleCatalogRepos, 'categoriesRepository' | 'modelsRepository'>,
    id: string,
    force = false,
): Promise<{ deleted: true }> {
    const category = await repos.categoriesRepository.findOne({ where: { id } });
    if (!category) {
        throw new NotFoundException('Category not found');
    }

    const linkedModels = await repos.modelsRepository.find({ where: { categoryId: id } });
    if (!force) {
        assertNotInUse('category', linkedModels.length, 'vehicle model(s)');
    }

    await deleteModelsCascade(repos.modelsRepository, linkedModels, 'category', (manager) =>
        manager.delete(Category, { id: category.id }),
    );

    return { deleted: true };
}

/** Delete a vehicle model (optionally cascading unused vehicles). */
export async function deleteModelQuery(
    repos: Pick<VehicleCatalogRepos, 'modelsRepository' | 'vehiclesRepository'>,
    id: string,
    force = false,
): Promise<{ deleted: true }> {
    const model = await repos.modelsRepository.findOne({ where: { id } });
    if (!model) {
        throw new NotFoundException('Vehicle model not found');
    }

    const linkedVehicles = await repos.vehiclesRepository.count({ where: { modelId: id } });
    if (!force) {
        assertNotInUse('model', linkedVehicles, 'vehicle(s)');
    }

    await deleteModelsCascade(
        repos.modelsRepository,
        [model],
        'model',
        async () => undefined,
    );

    return { deleted: true };
}

/** Delete a single vehicle by normalized license plate, preserving history on FK restriction. */
export async function deleteVehicleQuery(
    vehiclesRepository: Repository<Vehicle>,
    licensePlate: string,
): Promise<{ deleted: true }> {
    const plate = licensePlate.trim().toUpperCase();
    const vehicle = await vehiclesRepository.findOne({ where: { licensePlate: plate } });
    if (!vehicle) {
        throw new NotFoundException('Vehicle not found');
    }

    try {
        await vehiclesRepository.remove(vehicle);
    } catch (error) {
        if (isPgErrorCode(error, '23503')) {
            throw new ConflictException(
                'This vehicle has reservations or reviews and cannot be deleted.',
            );
        }
        throw error;
    }

    return { deleted: true };
}
