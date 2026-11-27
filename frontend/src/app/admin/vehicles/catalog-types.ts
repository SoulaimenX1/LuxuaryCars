import { adminAvailabilityUrl } from '@/lib/deep-links';

export interface Brand {
    id: string;
    name: string;
    logoUrl?: string | null;
}

export interface Category {
    id: string;
    name: string;
    description?: string | null;
}

export interface VehicleModel {
    id: string;
    brandId: string;
    categoryId: string;
    name: string;
}

export interface VehiclePhoto {
    id: string;
    storagePath: string;
    mediaType: 'image';
    altText: string | null;
    isPrimary: boolean;
    sortOrder: number;
}

export interface Vehicle {
    id: string;
    modelId: string;
    model: {
        id: string;
        brandId: string;
        categoryId: string;
        name: string;
    };
    manufactureYear: number;
    licensePlate: string;
    vin: string;
    color: string | null;
    transmission: string;
    fuelType: string;
    seats: number;
    powerHp: number | null;
    dailyPrice: string;
    securityDeposit: string;
    vehicleValue: string;
    mileageKm: number;
    description: string | null;
    status: string;
    createdAt: string;
    updatedAt: string;
    images?: VehiclePhoto[];
}

export interface MaintenanceHistoryEntry {
    id: string;
    vehicleId: string;
    reason: string;
    startedAt: string;
    startedBy: string | null;
    startedByName: string;
    endedAt: string | null;
    endedBy: string | null;
    endedByName: string | null;
    repairsConfirmed: boolean;
    safetyChecksConfirmed: boolean;
}

export interface AffectedReservationEntry {
    id: string;
    pickupAt: string;
    returnAt: string;
    status: string;
    customerName: string;
    customerEmail: string | null;
}

export interface VehicleMaintenanceSummary {
    vehicleId: string;
    licensePlate: string;
    status: string;
    activeMaintenance: MaintenanceHistoryEntry | null;
    affectedReservations: AffectedReservationEntry[];
    otherActiveBlocks: string[];
    history: MaintenanceHistoryEntry[];
}

export interface FleetVehicleOps {
    id?: string;
    hasActiveRental: boolean;
    hasActiveManualMaintenance: boolean;
    status: string;
}

export interface CatalogAvailabilityNote {
    tone: 'rental' | 'maintenance' | 'muted' | 'calendar';
    shortLabel: string;
    detailText: string;
    calendarHref?: string;
}

export function primaryImageOf(vehicle: Vehicle): VehiclePhoto | null {
    const images = vehicle.images ?? [];
    return (
        images.find((item) => item.mediaType === 'image' && item.isPrimary) ??
        images.find((item) => item.mediaType === 'image') ??
        null
    );
}

export function imageCountOf(vehicle: Vehicle): number {
    return (vehicle.images ?? []).filter((item) => item.mediaType === 'image').length;
}

export function getCatalogAvailabilityNote(
    vehicle: Vehicle,
    ops?: FleetVehicleOps,
): CatalogAvailabilityNote {
    if (ops?.hasActiveRental) {
        return {
            tone: 'rental',
            shortLabel: 'On active rental · Dates locked',
            detailText:
                'An active rental contract is currently underway. Public visibility remains separate from date-based availability.',
            calendarHref: adminAvailabilityUrl({ vehicleId: vehicle.id }),
        };
    }

    if (vehicle.status === 'maintenance' || ops?.hasActiveManualMaintenance) {
        return {
            tone: 'maintenance',
            shortLabel: 'In maintenance · Bookings blocked',
            detailText:
                'Vehicle is in maintenance. New customer bookings are blocked until maintenance is verified finished.',
        };
    }

    if (vehicle.status === 'retired') {
        return {
            tone: 'muted',
            shortLabel: 'Retired · Fleet archived',
            detailText: 'Retired unit excluded from public showroom and customer bookings.',
        };
    }

    if (vehicle.status === 'inactive') {
        return {
            tone: 'muted',
            shortLabel: 'Hidden online · Draft / paused',
            detailText:
                'Unpublished from public showroom. Existing reservations and calendar blocks remain intact.',
            calendarHref: adminAvailabilityUrl({ vehicleId: vehicle.id }),
        };
    }

    return {
        tone: 'calendar',
        shortLabel: 'Calendar: Check dates →',
        detailText:
            'Published on public showroom. Date availability is governed separately by reservations and blocks.',
        calendarHref: adminAvailabilityUrl({ vehicleId: vehicle.id }),
    };
}
