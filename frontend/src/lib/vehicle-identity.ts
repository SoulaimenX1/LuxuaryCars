// ==========================================================
// VEHICLE VISUAL IDENTITY — DATA RESOLUTION & NORMALIZATION
// ==========================================================
//
// Strict fidelity rules:
// 1. Always resolve vehicle photo from real vehicle media relationships:
//    (a) designated primary image, (b) first valid gallery image, (c) null.
// 2. Always resolve manufacturer logo from real Brand DB relations (`logoUrl` / `brandLogoUrl`).
//    Never guess or match by manufacturer name strings.
// 3. Never substitute another car's photo or hardcode plate-to-image tables.

export interface VehicleMediaCandidate {
  id?: string;
  storagePath?: string | null;
  url?: string | null;
  mediaType?: string | null;
  isPrimary?: boolean | null;
  sortOrder?: number | null;
}

export interface VehicleIdentitySource {
  id?: string | null;
  vehicleId?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  brand?: string | null;
  modelName?: string | null;
  model?: string | { id?: string; brandId?: string; categoryId?: string; name?: string } | null;
  vehicleName?: string | null;
  vehicleLabel?: string | null;
  brandLogoUrl?: string | null;
  logoUrl?: string | null;
  imageUrl?: string | null;
  vehiclePhoto?: string | null;
  categoryName?: string | null;
  category?: string | null;
  manufactureYear?: number | null;
  vehicleYear?: number | null;
  year?: number | null;
  licensePlate?: string | null;
  vin?: string | null;
  status?: string | null;
  images?: VehicleMediaCandidate[] | null;
}

export interface VehicleIdentityData {
  vehicleId: string | null;
  brandId: string | null;
  brandName: string | null;
  modelName: string | null;
  vehicleName: string;
  brandLogoUrl: string | null;
  imageUrl: string | null;
  categoryName: string | null;
  year: number | null;
  licensePlate: string | null;
  vin: string | null;
  status: string | null;
}

export interface AdminFleetBrandLite {
  id: string;
  name: string;
  logoUrl?: string | null;
}

export interface AdminFleetCategoryLite {
  id: string;
  name: string;
}

export interface AdminFleetPayloadLite {
  vehicles?: VehicleIdentitySource[];
  brands?: AdminFleetBrandLite[];
  categories?: AdminFleetCategoryLite[];
}

export function normalizeMediaUrl(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }
  return null;
}

export function resolveVehiclePhotoFromGallery(
  images?: VehicleMediaCandidate[] | null,
): string | null {
  if (!Array.isArray(images) || images.length === 0) return null;

  const validImages = images
    .filter((item) => {
      const isImage = !item.mediaType || item.mediaType === 'image';
      const candidateUrl = normalizeMediaUrl(item.storagePath ?? item.url);
      return isImage && Boolean(candidateUrl);
    })
    .slice()
    .sort((a, b) => {
      const aPri = a.isPrimary ? 1 : 0;
      const bPri = b.isPrimary ? 1 : 0;
      if (aPri !== bPri) return bPri - aPri;
      const aSort = typeof a.sortOrder === 'number' ? a.sortOrder : Number.MAX_SAFE_INTEGER;
      const bSort = typeof b.sortOrder === 'number' ? b.sortOrder : Number.MAX_SAFE_INTEGER;
      return aSort - bSort;
    });

  const best = validImages[0];
  return best ? normalizeMediaUrl(best.storagePath ?? best.url) : null;
}

export function resolveVehiclePhotoUrl(
  source?: VehicleIdentitySource | null,
): string | null {
  if (!source) return null;
  const galleryUrl = resolveVehiclePhotoFromGallery(source.images);
  if (galleryUrl) return galleryUrl;
  return (
    normalizeMediaUrl(source.imageUrl) ??
    normalizeMediaUrl(source.vehiclePhoto) ??
    null
  );
}

export function resolveBrandLogoUrl(
  source?: { brandLogoUrl?: string | null; logoUrl?: string | null } | null,
): string | null {
  if (!source) return null;
  return (
    normalizeMediaUrl(source.brandLogoUrl) ??
    normalizeMediaUrl(source.logoUrl) ??
    null
  );
}

export function buildAdminVehicleIdentityMap(
  payload?: AdminFleetPayloadLite | null,
): Map<string, VehicleIdentityData> {
  const map = new Map<string, VehicleIdentityData>();
  if (!payload || !Array.isArray(payload.vehicles)) return map;

  const brandsById = new Map(
    (payload.brands ?? []).map((b) => [b.id, b]),
  );
  const categoriesById = new Map(
    (payload.categories ?? []).map((c) => [c.id, c]),
  );

  for (const v of payload.vehicles) {
    const vehicleId = v.vehicleId ?? v.id ?? null;
    if (!vehicleId) continue;
    const modelObj = v.model && typeof v.model === 'object' ? v.model : null;
    const brandId = v.brandId ?? modelObj?.brandId ?? null;
    const brandRec = brandId ? brandsById.get(brandId) : undefined;
    const categoryId = modelObj?.categoryId ?? null;
    const categoryRec = categoryId ? categoriesById.get(categoryId) : undefined;

    const brandName = (v.brandName ?? v.brand ?? brandRec?.name ?? null)?.trim() || null;
    const modelName =
      (
        v.modelName ??
        (typeof v.model === 'string' ? v.model : modelObj?.name) ??
        null
      )?.trim() || null;

    const fullName =
      [brandName, modelName].filter(Boolean).join(' ').trim() ||
      (v.vehicleName ?? v.vehicleLabel ?? 'Fleet Vehicle').trim();

    map.set(vehicleId, {
      vehicleId,
      brandId,
      brandName,
      modelName,
      vehicleName: fullName,
      brandLogoUrl: resolveBrandLogoUrl({
        brandLogoUrl: v.brandLogoUrl ?? brandRec?.logoUrl ?? null,
        logoUrl: v.logoUrl ?? brandRec?.logoUrl ?? null,
      }),
      imageUrl: resolveVehiclePhotoUrl(v),
      categoryName: v.categoryName ?? v.category ?? categoryRec?.name ?? null,
      year:
        typeof v.manufactureYear === 'number'
          ? v.manufactureYear
          : typeof v.vehicleYear === 'number'
            ? v.vehicleYear
            : typeof v.year === 'number'
              ? v.year
              : null,
      licensePlate: v.licensePlate ?? null,
      vin: v.vin ?? null,
      status: v.status ?? null,
    });
  }

  return map;
}

export function resolveVehicleIdentity(
  source?: VehicleIdentitySource | null,
  fallbackMap?: Map<string, VehicleIdentityData> | null,
): VehicleIdentityData {
  const vehicleId = source?.vehicleId ?? source?.id ?? null;
  const fallback = vehicleId && fallbackMap ? fallbackMap.get(vehicleId) : undefined;

  const modelObj =
    source?.model && typeof source.model === 'object' ? source.model : null;
  const brandId = source?.brandId ?? modelObj?.brandId ?? fallback?.brandId ?? null;

  const brandName =
    (source?.brandName ?? source?.brand ?? fallback?.brandName ?? null)?.trim() || null;

  const modelName =
    (
      source?.modelName ??
      (typeof source?.model === 'string' ? source.model : modelObj?.name) ??
      fallback?.modelName ??
      null
    )?.trim() || null;

  const composedName = [brandName, modelName].filter(Boolean).join(' ').trim();
  const explicitName = (source?.vehicleName ?? source?.vehicleLabel ?? '').trim();

  const vehicleName =
    composedName || explicitName || fallback?.vehicleName || 'Fleet Vehicle';

  const brandLogoUrl =
    resolveBrandLogoUrl(source) ?? fallback?.brandLogoUrl ?? null;

  const imageUrl = resolveVehiclePhotoUrl(source) ?? fallback?.imageUrl ?? null;

  const yearRaw =
    source?.manufactureYear ??
    source?.vehicleYear ??
    source?.year ??
    fallback?.year ??
    null;

  return {
    vehicleId,
    brandId,
    brandName,
    modelName,
    vehicleName,
    brandLogoUrl,
    imageUrl,
    categoryName:
      source?.categoryName ?? source?.category ?? fallback?.categoryName ?? null,
    year: typeof yearRaw === 'number' && Number.isFinite(yearRaw) ? yearRaw : null,
    licensePlate: source?.licensePlate ?? fallback?.licensePlate ?? null,
    vin: source?.vin ?? fallback?.vin ?? null,
    status: source?.status ?? fallback?.status ?? null,
  };
}
