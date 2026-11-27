'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    useCallback,
    useDeferredValue,
    useEffect,
    useMemo,
    useRef,
    useState,
    type FormEvent,
} from 'react';

import styles from './vehicles.module.css';

const PublicCatalogView = dynamic(() => import('./PublicCatalogView'), {
    ssr: false,
    loading: () => <AppSkeleton height="320px" />,
});
import {
    imageCountOf,
    primaryImageOf,
    type Brand,
    type Category,
    type FleetVehicleOps,
    type Vehicle,
    type VehicleMaintenanceSummary,
    type VehicleModel,
    type VehiclePhoto,
} from './catalog-types';

import { formatAmount } from '@/lib/format';
import { useConfirm } from '@/components/confirm-dialog';
import { useToast } from '@/components/toast';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { AppErrorState, AppPagination, AppSkeleton } from '@/components/ui';
import {
    downloadCsv,
    formatAdminDate,
    formatAdminDateTime,
    formatAdminNumber,
    formatCsvAmount,
    formatEnumLabel,
    paginateItems,
} from '@/lib/admin-utils';
import { readApiError, readApiErrorMessage } from '@/lib/error-messages';
import { AdminCheckbox, AdminSelect } from '@/components/admin-controls';
import VehicleBrandLogo from '@/components/vehicles/VehicleBrandLogo';
import VehicleThumbnail from '@/components/vehicles/VehicleThumbnail';
import { SearchParamsSync, useSyncedSearchQuery } from '@/components/SearchParamsSync';
import {
    adminAvailabilityUrl,
    adminMaintenanceUrl,
    adminRentalUrl,
    adminReservationUrl,
    cleanSafeId,
    replaceQueryParams,
    scrollAndHighlightElement,
} from '@/lib/deep-links';
import {
    List,
    LayoutGrid,
    Search,
    X,
    Filter,
    Eye,
    Edit3,
    Camera,
    ExternalLink,
    Check,
    Copy,
    Plus,
    Gauge,
    Zap,
    Car,
    ShieldCheck,
    Sparkles,
    UploadCloud,
    Maximize2,
    CheckCircle2,
    AlertCircle,
    Archive,
    ArrowLeft,
    ArrowRight,
    Download,
    Layers,
    RotateCw,
    Trash2,
    Sliders,
    ChevronDown,
    ChevronUp,
    Save,
    Wrench,
    PauseCircle,
} from 'lucide-react';

// ==========================================================
// TYPES DES DONNÉES DU BACKEND
// ==========================================================

interface ManagementData {
    vehicles: Vehicle[];
    brands: Brand[];
    categories: Category[];
    models: VehicleModel[];
}

const MAINTENANCE_PRESET_REASONS = [
    'Periodic Service',
    'Mechanical Issue',
    'Engine',
    'Brakes',
    'Tires',
    'Accident / Damage',
    'Inspection',
    'Other',
] as const;

// ==========================================================
// OUTILS
// ==========================================================

const FLEET_UPDATE_ERROR = 'Unable to update fleet information right now. Please try again.';

const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;
const ALLOWED_UPLOAD_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const FLEET_PAGE_SIZE = 20;

function validateVehicleImageFile(file: File): string | null {
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(file.type)) {
        return 'Invalid image format. Please choose a JPEG, PNG, or WebP photograph.';
    }
    if (file.size > MAX_UPLOAD_BYTES) {
        return 'Image exceeds the 8 MB upload limit. Please compress or choose a smaller file.';
    }
    return null;
}

// Accord simple (« 1 model » / « 3 models »).
function pluralize(count: number, singular: string): string {
    return `${count} ${singular}${count === 1 ? '' : 's'}`;
}

// ==========================================================
// CATALOGUE : LIGNES ET GESTIONNAIRE
// ==========================================================

// Une entrée supprimable du catalogue (marque, catégorie ou
// modèle), enrichie des informations utiles à l'administrateur.
interface CatalogRow {
    id: string;
    name: string;
    // Clé de chargement, au format « <ressource>:<libellé> ».
    key: string;
    // Utilisation par la flotte (« Used by 3 models »).
    usage: string;
    // Vrai si l'entrée est encore référencée : la suppression
    // entraîne alors la suppression (cascade) des éléments liés.
    cascade: boolean;
    // Résumé des éléments liés, « 5 models and 5 vehicles ».
    cascadeSummary: string;
    // URL du logo officiel de la marque (facultatif).
    logoUrl?: string | null;
}

// Trie les entrées du catalogue : les éléments supprimables
// (non utilisés) d'abord, puis par ordre alphabétique.
function compareCatalogRows(a: CatalogRow, b: CatalogRow): number {
    if (a.cascade !== b.cascade) {
        return a.cascade ? 1 : -1;
    }

    return a.name.localeCompare(b.name);
}

// Carte de gestion d'un type d'entrée du catalogue : recherche
// instantanée, nombre d'éléments et suppression par ligne.
function CatalogManager({
    title,
    emptyMessage,
    searchPlaceholder,
    rows,
    deletingKey,
    onDelete,
    onUploadLogo,
    onDeleteLogo,
    uploadingLogoId,
}: {
    title: string;
    emptyMessage: string;
    searchPlaceholder: string;
    rows: CatalogRow[];
    deletingKey: string;
    onDelete: (row: CatalogRow) => void;
    onUploadLogo?: (row: CatalogRow, file: File) => void;
    onDeleteLogo?: (row: CatalogRow) => void;
    uploadingLogoId?: string | null;
}) {
    const [query, setQuery] = useState('');
    const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});

    const visibleRows = useMemo(() => {
        const needle = query.trim().toLowerCase();

        if (needle === '') {
            return rows;
        }

        return rows.filter((row) =>
            row.name.toLowerCase().includes(needle),
        );
    }, [rows, query]);

    return (
        <>
            <header className={styles.catalogHead}>
                <h3>{title}</h3>
                <span className={styles.catalogCount}>
                    {rows.length}
                </span>
            </header>

            {rows.length === 0 ? (
                <p className={styles.catalogEmpty}>
                    {emptyMessage}
                </p>
            ) : (
                <>
                    <input
                        type="search"
                        className={styles.catalogSearch}
                        value={query}
                        placeholder={searchPlaceholder}
                        aria-label={searchPlaceholder}
                        onChange={(event) =>
                            setQuery(event.target.value)
                        }
                    />

                    {visibleRows.length === 0 ? (
                        <p className={styles.catalogEmpty}>
                            No match for &quot;{query.trim()}&quot;.
                        </p>
                    ) : (
                        <ul className={styles.catalogList}>
                            {visibleRows.map((row) => (
                                <li
                                    key={row.id}
                                    className={styles.catalogItem}
                                >
                                    {row.logoUrl !== undefined && (
                                        <div className={styles.catalogLogoBox}>
                                            {row.logoUrl && !brokenLogos[row.logoUrl] ? (
                                                <Image
                                                    src={row.logoUrl}
                                                    alt={row.name}
                                                    width={44}
                                                    height={44}
                                                    unoptimized
                                                    style={{ width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
                                                    className={styles.catalogLogoImg}
                                                    onError={() =>
                                                        setBrokenLogos((prev) => ({
                                                            ...prev,
                                                            [row.logoUrl!]: true,
                                                        }))
                                                    }
                                                />
                                            ) : (
                                                <div className={styles.catalogLogoPlaceholder} title="No logo uploaded">
                                                    <Car size={16} opacity={0.4} />
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    <div className={styles.catalogInfo}>
                                        <span
                                            className={styles.catalogName}
                                            title={row.name}
                                        >
                                            {row.name}
                                        </span>

                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                                            {row.cascade ? (
                                                <span className={styles.taxonomyCascadePill} title={`Protected: in use by ${row.cascadeSummary}`}>
                                                    <AlertCircle size={10} /> Protected · {row.usage}
                                                </span>
                                            ) : (
                                                <span className={styles.taxonomySafePill} title="Safe to remove: no linked models or vehicles">
                                                    <CheckCircle2 size={10} /> Unused (Safe)
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {onUploadLogo && (
                                        <div className={styles.catalogLogoActions}>
                                            <input
                                                type="file"
                                                id={`brand-logo-input-${row.id}`}
                                                accept=".png,.webp,.svg,image/png,image/webp,image/svg+xml"
                                                style={{ display: 'none' }}
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0];
                                                    if (file) {
                                                        onUploadLogo(row, file);
                                                    }
                                                    e.target.value = '';
                                                }}
                                            />
                                            <label
                                                htmlFor={`brand-logo-input-${row.id}`}
                                                className={styles.catalogLogoBtn}
                                                title={row.logoUrl ? `Replace logo for ${row.name}` : `Upload official logo for ${row.name}`}
                                            >
                                                <UploadCloud size={13} />
                                                {uploadingLogoId === row.id
                                                    ? 'Saving…'
                                                    : row.logoUrl
                                                    ? 'Replace'
                                                    : 'Upload Logo'}
                                            </label>

                                            {row.logoUrl && onDeleteLogo && (
                                                <button
                                                    type="button"
                                                    className={styles.catalogLogoRemoveBtn}
                                                    title={`Remove official logo for ${row.name}`}
                                                    disabled={uploadingLogoId === row.id}
                                                    onClick={() => onDeleteLogo(row)}
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            )}
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        className={
                                            row.cascade
                                                ? `${styles.catalogDelete} ${styles.catalogDeleteDisabled}`
                                                : styles.catalogDelete
                                        }
                                        disabled={
                                            deletingKey === row.key || row.cascade
                                        }
                                        aria-disabled={row.cascade}
                                        title={
                                            row.cascade
                                                ? `Deletion blocked: in use by ${row.cascadeSummary}. Remove referencing items before deleting.`
                                                : `Delete ${row.name}`
                                        }
                                        onClick={() => {
                                            if (!row.cascade) {
                                                onDelete(row);
                                            }
                                        }}
                                    >
                                        {deletingKey === row.key
                                            ? 'Deleting...'
                                            : row.cascade
                                            ? 'Protected'
                                            : 'Delete'}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            )}
        </>
    );
}

// ==========================================================
// PAGE ADMIN VEHICLES
// ==========================================================

function formatFleetSpecLabel(raw: string): string {
    switch (raw) {
        case 'automatic':
            return 'Auto';
        case 'semi_automatic':
            return 'Semi-auto';
        case 'manual':
            return 'Manual';
        case 'plug_in_hybrid':
            return 'Plug-in hybrid';
        case 'hybrid':
            return 'Hybrid';
        case 'petrol':
            return 'Petrol';
        case 'gasoline':
            return 'Gasoline';
        case 'diesel':
            return 'Diesel';
        case 'electric':
            return 'Electric';
        default:
            return raw.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
    }
}

export default function AdminVehiclesPage() {
    const router = useRouter();
    const confirm = useConfirm();
    const toast = useToast();
    const { ensureVerified } = useAdminStepUp();

    // ========================================================
    // DONNÉES PRINCIPALES
    // ========================================================

    const [data, setData] = useState<ManagementData>({
        vehicles: [],
        brands: [],
        categories: [],
        models: [],
    });

    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);

    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    // ========================================================
    // FORMULAIRE MARQUE
    // ========================================================

    const [brandName, setBrandName] = useState('');

    // ========================================================
    // FORMULAIRE CATÉGORIE
    // ========================================================

    const [categoryName, setCategoryName] = useState('');
    const [categoryDescription, setCategoryDescription] =
        useState('');

    // ========================================================
    // FORMULAIRE MODÈLE
    // ========================================================

    const [modelBrandName, setModelBrandName] = useState('');
    const [modelCategoryName, setModelCategoryName] =
        useState('');
    const [modelName, setModelName] = useState('');

    // ========================================================
    // FORMULAIRE NOUVEAU VÉHICULE
    // ========================================================

    const [vehicleModelId, setVehicleModelId] = useState('');
    const [manufactureYear, setManufactureYear] =
        useState('2026');
    const [licensePlate, setLicensePlate] = useState('');
    const [vin, setVin] = useState('');
    const [color, setColor] = useState('');
    const [transmission, setTransmission] =
        useState('automatic');
    const [fuelType, setFuelType] = useState('petrol');
    const [seats, setSeats] = useState('2');
    const [powerHp, setPowerHp] = useState('');
    const [dailyPrice, setDailyPrice] = useState('');
    const [securityDeposit, setSecurityDeposit] =
        useState('');
    const [vehicleValue, setVehicleValue] = useState('');
    const [mileageKm, setMileageKm] = useState('0');
    const [description, setDescription] = useState('');

    // Caractéristiques éditoriales et éditions.
    const [engine, setEngine] = useState('');
    const [torqueNm, setTorqueNm] = useState('');
    const [acceleration0To100, setAcceleration] =
        useState('');
    const [topSpeedKmh, setTopSpeed] = useState('');
    const [consumptionL100km, setConsumption] =
        useState('');
    const [isSpecial, setIsSpecial] = useState(false);
    const [isLimited, setIsLimited] = useState(false);
    const [editionSize, setEditionSize] = useState('');

    // ========================================================
    // MODIFICATION D'UN VÉHICULE
    // ========================================================

    const [editVehicleId, setEditVehicleId] = useState('');

    const [editDailyPrice, setEditDailyPrice] =
        useState('');
    const [editDeposit, setEditDeposit] = useState('');
    const [editValue, setEditValue] = useState('');
    const [editMileage, setEditMileage] = useState('');
    const [editColor, setEditColor] = useState('');
    const [editDescription, setEditDescription] =
        useState('');
    const [editStatus, setEditStatus] = useState('active');

    // ========================================================
    // FILTRES DE LA FLOTTE
    // ========================================================

    const [fleetSearch, setFleetSearch] = useState('');
    const deferredFleetSearch = useDeferredValue(fleetSearch);
    const [fleetBrand, setFleetBrand] = useState('all');
    const [fleetCategory, setFleetCategory] = useState('all');
    const [fleetStatus, setFleetStatus] = useState('all');

    // ========================================================
    // FILTERS FOR THE VEHICLE PHOTO GALLERY
    // ========================================================

    // Recherche libre (marque, modèle, plaque, VIN).
    const [mediaSearch, setMediaSearch] = useState('');
    const deferredMediaSearch = useDeferredValue(mediaSearch);

    // Portée : tous les véhicules, avec ou sans photo.
    const [mediaScope, setMediaScope] = useState<
        'all' | 'with' | 'without'
    >('all');

    // Véhicule retenu dans l'atelier média. La sélection est
    // identifiée par l'identifiant unique du véhicule (jamais par
    // marque ou modèle), afin de cibler la bonne voiture physique.
    const [selectedMediaVehicleId, setSelectedMediaVehicleId] =
        useState('');

    // ========================================================
    // PHOTOS DES VÉHICULES (GESTION DE FLOTTE)
    // ========================================================

    // Fichier image choisi pour chaque immatriculation.
    const [imageFiles, setImageFiles] = useState<
        Record<string, File | null>
    >({});

    const [galleryFile, setGalleryFile] = useState<File | null>(null);

    // Média en cours d'envoi, au format « <plaque>:<type> ».
    const [uploadingKey, setUploadingKey] = useState('');

    // Média en cours de suppression, même format.
    const [deletingKey, setDeletingKey] = useState('');

    // Verrou synchrone + cible précise pour empêcher les soumissions en double.
    const mediaActionLockRef = useRef(false);
    const [activePhotoAction, setActivePhotoAction] = useState<{
        kind: 'primary' | 'delete';
        photoId: string;
    } | null>(null);

    // Onglet actif de la page : flotte, médias, catalogue ou formulaires.
    const [activeTab, setActiveTab] = useState<
        'fleet' | 'media' | 'catalog' | 'forms'
    >('fleet');

    // Sous-mode pour les formulaires d'Atelier : création, modification, taxonomie.
    const [formsMode, setFormsMode] = useState<'create' | 'edit' | 'taxonomy'>('create');
    const [taxonomySubTab, setTaxonomySubTab] = useState<'brands' | 'categories' | 'models'>('brands');
    const [showAdvancedSpecs, setShowAdvancedSpecs] = useState(false);

    // Visionneuse Lightbox plein écran pour le Studio Média.
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
    const [brokenImageSrcs, setBrokenImageSrcs] = useState<Record<string, boolean>>({});
    const markBrokenImage = useCallback((src: string) => {
        setBrokenImageSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
    }, []);

    // Dropzone drag-and-drop & cible d'envoi.
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [dropzoneTarget, setDropzoneTarget] = useState<'gallery' | 'cover'>('gallery');
    const [dropzonePreview, setDropzonePreview] = useState<{
        file: File;
        url: string;
    } | null>(null);

    useEffect(() => {
        return () => {
            if (dropzonePreview?.url) {
                URL.revokeObjectURL(dropzonePreview.url);
            }
        };
    }, [dropzonePreview]);

    const handleSelectDropzoneFile = useCallback(
        (file: File | null, target: 'gallery' | 'cover', plate: string) => {
            if (!file) {
                setDropzonePreview(null);
                if (target === 'gallery') {
                    setGalleryFile(null);
                } else if (plate) {
                    setImageFiles((prev) => ({ ...prev, [plate]: null }));
                }
                return;
            }
            const validationError = validateVehicleImageFile(file);
            if (validationError) {
                setError(validationError);
                toast.error(validationError, 'Media Upload');
                return;
            }
            setError('');
            const previewUrl = URL.createObjectURL(file);
            setDropzonePreview({ file, url: previewUrl });
            if (target === 'gallery') {
                setGalleryFile(file);
            } else if (plate) {
                setImageFiles((prev) => ({ ...prev, [plate]: file }));
            }
        },
        [toast],
    );

    // Gestion du tiroir Catalogue Public et télémétrie flotte.
    const [catalogManageVehicleId, setCatalogManageVehicleId] = useState<string | null>(null);
    const [fleetOpsByVehicleId, setFleetOpsByVehicleId] = useState<Map<string, FleetVehicleOps>>(
        () => new Map(),
    );
    const [fleetOpsError, setFleetOpsError] = useState('');
    const [refreshing, setRefreshing] = useState(false);
    const [fleetPage, setFleetPage] = useState(1);

    const initialQuery = useSyncedSearchQuery();
    const [urlQuery, setUrlQuery] = useState(initialQuery);
    const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);

    const handleQueryChange = useCallback((next: string) => {
        setUrlQuery(next);
    }, []);

    // Nouveaux états UX : Mode d'affichage, Tri, et Tiroir de Détails
    const [viewMode, setViewMode] = useState<'list' | 'gallery'>('list');
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
    const [fleetSort, setFleetSort] = useState<
        'default' | 'price-asc' | 'price-desc' | 'year-desc' | 'year-asc' | 'name-asc' | 'mileage-asc'
    >('default');
    const [inspectingVehicleId, setInspectingVehicleId] = useState<string | null>(null);
    const [copiedVin, setCopiedVin] = useState(false);
    const [drawerActivePhotoIndex, setDrawerActivePhotoIndex] = useState(0);
    const [maintenanceSummary, setMaintenanceSummary] = useState<VehicleMaintenanceSummary | null>(null);
    const [maintenanceLoading, setMaintenanceLoading] = useState(false);
    const [maintenanceSummaryError, setMaintenanceSummaryError] = useState('');
    const [maintenanceReasonPreset, setMaintenanceReasonPreset] = useState<string>(MAINTENANCE_PRESET_REASONS[0]);
    const [maintenanceCustomReason, setMaintenanceCustomReason] = useState('');
    const [repairsConfirmed, setRepairsConfirmed] = useState(false);
    const [safetyChecksConfirmed, setSafetyChecksConfirmed] = useState(false);
    const inspectingVehicle = useMemo(
        () => (inspectingVehicleId ? data.vehicles.find((v) => v.id === inspectingVehicleId) ?? null : null),
        [data.vehicles, inspectingVehicleId],
    );
    const setInspectingVehicle = useCallback((vehicle: Vehicle | null) => {
        setDrawerActivePhotoIndex(0);
        setCopiedVin(false);
        setRepairsConfirmed(false);
        setSafetyChecksConfirmed(false);
        setMaintenanceReasonPreset(MAINTENANCE_PRESET_REASONS[0]);
        setMaintenanceCustomReason('');
        setInspectingVehicleId(vehicle?.id ?? null);
    }, [setDrawerActivePhotoIndex, setCopiedVin, setInspectingVehicleId]);

    const handleAuthResponse = useCallback(
        (response: Response): boolean => {
            if (response.status === 401) {
                router.replace('/login');
                return true;
            }
            if (response.status === 403) {
                router.replace('/account');
                return true;
            }
            return false;
        },
        [router],
    );

    const loadMaintenanceSummary = useCallback(async (vehicleId: string) => {
        setMaintenanceLoading(true);
        setMaintenanceSummaryError('');
        try {
            const response = await fetch(
                `/api/admin/vehicles?maintenanceVehicleId=${encodeURIComponent(vehicleId)}`,
                { method: 'GET', cache: 'no-store' },
            );
            if (handleAuthResponse(response)) return;
            if (!response.ok) {
                throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
            }
            const summary = (await response.json()) as VehicleMaintenanceSummary;
            setMaintenanceSummary(summary);
        } catch (caught) {
            setMaintenanceSummary(null);
            setMaintenanceSummaryError(
                caught instanceof Error
                    ? caught.message
                    : 'Unable to load maintenance summary for this unit.',
            );
        } finally {
            setMaintenanceLoading(false);
        }
    }, [handleAuthResponse]);

    const activeMaintenanceVehicleId =
        inspectingVehicleId ?? catalogManageVehicleId ?? (editVehicleId || null);

    const [prevMaintVehId, setPrevMaintVehId] = useState<string | null>(null);
    if (activeMaintenanceVehicleId !== prevMaintVehId) {
        setPrevMaintVehId(activeMaintenanceVehicleId);
        setMaintenanceSummaryError('');
        if (!activeMaintenanceVehicleId) {
            setMaintenanceSummary(null);
        }
    }

    useEffect(() => {
        if (!activeMaintenanceVehicleId) return;
        const timer = window.setTimeout(() => {
            void loadMaintenanceSummary(activeMaintenanceVehicleId);
        }, 0);
        return () => window.clearTimeout(timer);
    }, [activeMaintenanceVehicleId, loadMaintenanceSummary]);

    // ========================================================
    // CHARGEMENT DES DONNÉES
    // ========================================================

    const loadData = useCallback(
        async () => {
            setError('');
            setFleetOpsError('');
            setRefreshing(true);

            try {
                const [response, overviewResponse] = await Promise.all([
                    fetch('/api/admin/vehicles', {
                        method: 'GET',
                        cache: 'no-store',
                    }),
                    fetch('/api/admin/vehicles?maintenanceOverview=1', {
                        method: 'GET',
                        cache: 'no-store',
                    }).catch(() => null),
                ]);

                if (handleAuthResponse(response)) return;

                if (!response.ok) {
                    throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
                }

                const result: ManagementData =
                    await response.json();

                setData({
                    vehicles: Array.isArray(result.vehicles)
                        ? result.vehicles
                        : [],

                    brands: Array.isArray(result.brands)
                        ? result.brands
                        : [],

                    categories: Array.isArray(result.categories)
                        ? result.categories
                        : [],

                    models: Array.isArray(result.models)
                        ? result.models
                        : [],
                });

                if (overviewResponse && overviewResponse.ok) {
                    const overviewPayload = (await overviewResponse.json()) as {
                        fleetVehicles?: FleetVehicleOps[];
                    };
                    const nextMap = new Map<string, FleetVehicleOps>();
                    if (Array.isArray(overviewPayload.fleetVehicles)) {
                        for (const item of overviewPayload.fleetVehicles) {
                            if (item?.id) {
                                nextMap.set(item.id, item);
                            }
                        }
                    }
                    setFleetOpsByVehicleId(nextMap);
                } else {
                    setFleetOpsError(
                        'Live rental & maintenance occupancy indicators could not be refreshed.',
                    );
                }
            } catch (caught) {
                setError(
                    caught instanceof Error
                        ? caught.message
                        : 'Unable to load fleet.',
                );
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [handleAuthResponse],
    );

    useEffect(() => {
        // Exécuter le chargement de manière asynchrone
        // pour respecter les règles React 19.
        const timerId = window.setTimeout(
            () => {
                void loadData();
            },
            0,
        );

        return () => {
            window.clearTimeout(timerId);
        };
    }, [loadData]);

    // ========================================================
    // INDEX POUR RETROUVER MARQUE ET CATÉGORIE
    // ========================================================

    const brandsById = useMemo(
        () =>
            new Map(
                data.brands.map((brand) => [
                    brand.id,
                    brand,
                ]),
            ),
        [data.brands],
    );

    const categoriesById = useMemo(
        () =>
            new Map(
                data.categories.map((category) => [
                    category.id,
                    category,
                ]),
            ),
        [data.categories],
    );

    // ========================================================
    // UTILISATION DU CATALOGUE
    // ========================================================
    //
    // Une marque / catégorie / modèle ne peut être supprimé que
    // s'il n'est plus utilisé par la flotte. On pré-calcule ces
    // compteurs pour verrouiller les lignes concernées et éviter
    // à l'administrateur une suppression refusée par le serveur.

    const modelsPerBrand = useMemo(() => {
        const counts = new Map<string, number>();

        for (const model of data.models) {
            counts.set(
                model.brandId,
                (counts.get(model.brandId) ?? 0) + 1,
            );
        }

        return counts;
    }, [data.models]);

    const modelsPerCategory = useMemo(() => {
        const counts = new Map<string, number>();

        for (const model of data.models) {
            counts.set(
                model.categoryId,
                (counts.get(model.categoryId) ?? 0) + 1,
            );
        }

        return counts;
    }, [data.models]);

    const vehiclesPerModel = useMemo(() => {
        const counts = new Map<string, number>();

        for (const vehicle of data.vehicles) {
            counts.set(
                vehicle.modelId,
                (counts.get(vehicle.modelId) ?? 0) + 1,
            );
        }

        return counts;
    }, [data.vehicles]);

    // Nombre de véhicules par marque (via le modèle du véhicule).
    const vehiclesPerBrand = useMemo(() => {
        const counts = new Map<string, number>();

        for (const vehicle of data.vehicles) {
            const brandId = vehicle.model.brandId;

            counts.set(
                brandId,
                (counts.get(brandId) ?? 0) + 1,
            );
        }

        return counts;
    }, [data.vehicles]);

    // Nombre de véhicules par catégorie.
    const vehiclesPerCategory = useMemo(() => {
        const counts = new Map<string, number>();

        for (const vehicle of data.vehicles) {
            const categoryId = vehicle.model.categoryId;

            counts.set(
                categoryId,
                (counts.get(categoryId) ?? 0) + 1,
            );
        }

        return counts;
    }, [data.vehicles]);

    const brandRows: CatalogRow[] = data.brands
        .map((brand) => {
            const models = modelsPerBrand.get(brand.id) ?? 0;
            const vehicles =
                vehiclesPerBrand.get(brand.id) ?? 0;

            return {
                id: brand.id,
                name: brand.name,
                key: `brand:${brand.name}`,
                logoUrl: brand.logoUrl ?? null,
                usage:
                    models === 0
                        ? 'Unused'
                        : `Used by ${pluralize(models, 'model')}`,
                cascade: models > 0,
                cascadeSummary: `${pluralize(
                    models,
                    'model',
                )} and ${pluralize(vehicles, 'vehicle')}`,
            };
        })
        .sort(compareCatalogRows);

    const categoryRows: CatalogRow[] = data.categories
        .map((category) => {
            const models =
                modelsPerCategory.get(category.id) ?? 0;
            const vehicles =
                vehiclesPerCategory.get(category.id) ?? 0;

            return {
                id: category.id,
                name: category.name,
                key: `category:${category.name}`,
                usage:
                    models === 0
                        ? 'Unused'
                        : `Used by ${pluralize(models, 'model')}`,
                cascade: models > 0,
                cascadeSummary: `${pluralize(
                    models,
                    'model',
                )} and ${pluralize(vehicles, 'vehicle')}`,
            };
        })
        .sort(compareCatalogRows);

    const modelRows: CatalogRow[] = data.models
        .map((model) => {
            const used = vehiclesPerModel.get(model.id) ?? 0;

            const brandName =
                brandsById.get(model.brandId)?.name ?? '';

            const label = `${brandName} ${model.name}`.trim();

            return {
                id: model.id,
                name: label,
                key: `model:${label}`,
                usage:
                    used === 0
                        ? 'Unused'
                        : `Used by ${pluralize(used, 'vehicle')}`,
                cascade: used > 0,
                cascadeSummary: pluralize(used, 'vehicle'),
            };
        })
        .sort(compareCatalogRows);

    // ========================================================
    // FILTRAGE DE LA FLOTTE
    // ========================================================

    const fleetStatuses = useMemo(
        () =>
            Array.from(
                new Set([
                    'active',
                    'maintenance',
                    'inactive',
                    ...data.vehicles.map(
                        (vehicle) => vehicle.status,
                    ),
                ]),
            ).sort(),
        [data.vehicles],
    );

    const hasFleetFilters =
        fleetSearch.trim() !== '' ||
        fleetBrand !== 'all' ||
        fleetCategory !== 'all' ||
        fleetStatus !== 'all' ||
        fleetSort !== 'default';

    const filteredFleet = useMemo(() => {
        const query = deferredFleetSearch.trim().toLowerCase();

        return data.vehicles.filter((vehicle) => {
            const brandName =
                brandsById.get(
                    vehicle.model.brandId,
                )?.name ?? '';

            const categoryName =
                categoriesById.get(
                    vehicle.model.categoryId,
                )?.name ?? '';

            const searchableText = [
                brandName,
                vehicle.model.name,
                vehicle.licensePlate,
                vehicle.vin,
                categoryName,
            ]
                .join(' ')
                .toLowerCase();

            const matchesSearch =
                query === '' ||
                searchableText.includes(query);

            const matchesBrand =
                fleetBrand === 'all' ||
                brandName === fleetBrand;

            const matchesCategory =
                fleetCategory === 'all' ||
                categoryName === fleetCategory;

            const matchesStatus =
                fleetStatus === 'all' ||
                (fleetStatus === 'missing_photos'
                    ? (vehicle.images ?? []).filter((img) => img.mediaType === 'image').length === 0
                    : fleetStatus === 'active_rental'
                        ? Boolean(fleetOpsByVehicleId.get(vehicle.id)?.hasActiveRental)
                        : vehicle.status === fleetStatus);

            return (
                matchesSearch &&
                matchesBrand &&
                matchesCategory &&
                matchesStatus
            );
        });
    }, [
        data.vehicles,
        deferredFleetSearch,
        fleetBrand,
        fleetCategory,
        fleetStatus,
        brandsById,
        categoriesById,
        fleetOpsByVehicleId,
    ]);

    const sortedFilteredFleet = useMemo(() => {
        const list = [...filteredFleet];
        switch (fleetSort) {
            case 'price-asc':
                return list.sort((a, b) => Number(a.dailyPrice) - Number(b.dailyPrice));
            case 'price-desc':
                return list.sort((a, b) => Number(b.dailyPrice) - Number(a.dailyPrice));
            case 'year-desc':
                return list.sort((a, b) => b.manufactureYear - a.manufactureYear);
            case 'year-asc':
                return list.sort((a, b) => a.manufactureYear - b.manufactureYear);
            case 'name-asc':
                return list.sort((a, b) => {
                    const brandA = brandsById.get(a.model.brandId)?.name ?? '';
                    const brandB = brandsById.get(b.model.brandId)?.name ?? '';
                    const fullA = `${brandA} ${a.model.name}`.toLowerCase();
                    const fullB = `${brandB} ${b.model.name}`.toLowerCase();
                    return fullA.localeCompare(fullB);
                });
            case 'mileage-asc':
                return list.sort((a, b) => a.mileageKm - b.mileageKm);
            default:
                return list;
        }
    }, [filteredFleet, fleetSort, brandsById]);

    const pagedFleet = useMemo(
        () => paginateItems(sortedFilteredFleet, fleetPage, FLEET_PAGE_SIZE),
        [sortedFilteredFleet, fleetPage],
    );

    function resetFleetFilters() {
        setFleetSearch('');
        setFleetBrand('all');
        setFleetCategory('all');
        setFleetStatus('all');
        setFleetSort('default');
        setFleetPage(1);
    }

    function handleExportFleetCsv() {
        const ok = downloadCsv(
            `luxecars-fleet-${new Date().toISOString().slice(0, 10)}.csv`,
            [
                'Brand',
                'Model',
                'Category',
                'Year',
                'Plate',
                'VIN',
                'Transmission',
                'Fuel Type',
                'Seats',
                'Catalog Status',
                'Operational State',
                'Mileage (km)',
                'Daily Rate (EUR)',
                'Deposit (EUR)',
                'Vehicle Value (EUR)',
                'Photos Count',
            ],
            sortedFilteredFleet.map((v) => {
                const brand = brandsById.get(v.model.brandId)?.name ?? '';
                const category = categoriesById.get(v.model.categoryId)?.name ?? '';
                const ops = fleetOpsByVehicleId.get(v.id);
                const opState = ops?.hasActiveRental
                    ? 'On Active Rental'
                    : ops?.hasActiveManualMaintenance
                        ? 'Maintenance Block'
                        : 'Available';
                const photoCount = (v.images ?? []).filter((img) => img.mediaType === 'image').length;
                return [
                    brand,
                    v.model.name,
                    category,
                    v.manufactureYear,
                    v.licensePlate,
                    v.vin,
                    formatEnumLabel(v.transmission),
                    formatEnumLabel(v.fuelType),
                    v.seats,
                    formatEnumLabel(v.status),
                    opState,
                    v.mileageKm,
                    formatCsvAmount(v.dailyPrice),
                    formatCsvAmount(v.securityDeposit),
                    formatCsvAmount(v.vehicleValue),
                    photoCount,
                ];
            }),
        );
        if (ok) {
            toast.success(`Exported ${sortedFilteredFleet.length} fleet vehicle(s).`, 'Export Complete');
        } else {
            toast.info('No matching fleet vehicles to export.', 'Nothing to Export');
        }
    }

    const activeVehiclesCount = useMemo(
        () => data.vehicles.filter((v) => v.status === 'active').length,
        [data.vehicles]
    );

    const inactiveVehiclesCount = useMemo(
        () => data.vehicles.filter((v) => v.status === 'inactive').length,
        [data.vehicles]
    );

    const maintenanceVehiclesCount = useMemo(
        () => data.vehicles.filter((v) => v.status === 'maintenance').length,
        [data.vehicles]
    );

    const retiredVehiclesCount = useMemo(
        () => data.vehicles.filter((v) => v.status === 'retired').length,
        [data.vehicles]
    );

    function statusPillClass(status: string): string {
        if (status === 'active') return styles.fleetStatusPillActive;
        if (status === 'maintenance') return styles.fleetStatusPillMaintenance;
        return styles.fleetStatusPillInactive;
    }

    const handleCopyVin = useCallback(async (vinToCopy: string) => {
        try {
            await navigator.clipboard.writeText(vinToCopy);
            setCopiedVin(true);
            toast.show('VIN copied to clipboard', 'info');
            setTimeout(() => setCopiedVin(false), 2000);
        } catch {
            // Fallback clipboard handling
        }
    }, [setCopiedVin, toast]);

    const applyEditFormVehicle = useCallback((vehicle: Vehicle) => {
        setEditVehicleId(vehicle.id);
        setRepairsConfirmed(false);
        setSafetyChecksConfirmed(false);
        setMaintenanceReasonPreset(MAINTENANCE_PRESET_REASONS[0]);
        setMaintenanceCustomReason('');
        setEditDailyPrice(vehicle.dailyPrice);
        setEditDeposit(vehicle.securityDeposit);
        setEditValue(vehicle.vehicleValue);
        setEditMileage(String(vehicle.mileageKm));
        setEditColor(vehicle.color ?? '');
        setEditDescription(vehicle.description ?? '');
        setEditStatus(vehicle.status);
    }, []);

    const openVehicleDrawer = useCallback((vehicle: Vehicle) => {
        setDeepLinkNotice(null);
        setInspectingVehicle(vehicle);
        replaceQueryParams({ vehicleId: vehicle.id, action: 'inspect' }, 'push');
    }, [setInspectingVehicle]);

    const closeVehicleDrawer = useCallback(() => {
        setInspectingVehicle(null);
        replaceQueryParams({ vehicleId: null, action: null }, 'replace');
    }, [setInspectingVehicle]);

    useEffect(() => {
        if (!inspectingVehicle && lightboxIndex === null) return;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previousOverflow;
        };
    }, [inspectingVehicle, lightboxIndex]);

    useEffect(() => {
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape' && lightboxIndex === null && inspectingVehicle) {
                closeVehicleDrawer();
            }
        }
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [inspectingVehicle, lightboxIndex, closeVehicleDrawer]);

    useEffect(() => {
        const params = new URLSearchParams(urlQuery);
        const tabParam = params.get('tab');
        if (
            !params.get('vehicleId') &&
            (tabParam === 'fleet' ||
                tabParam === 'media' ||
                tabParam === 'catalog' ||
                tabParam === 'forms')
        ) {
            const timerId = window.setTimeout(() => {
                setActiveTab(tabParam);
            }, 0);
            return () => window.clearTimeout(timerId);
        }
    }, [urlQuery]);

    useEffect(() => {
        if (loading) return;
        let innerTimer: number | undefined;
        const syncTimer = window.setTimeout(() => {
            const params = new URLSearchParams(urlQuery);
            const rawVehicleId = params.get('vehicleId');
            const safeVehicleId = cleanSafeId(rawVehicleId);
            const actionParam = params.get('action');
            const filterParam = params.get('filter');

            if (
                filterParam &&
                [
                    'all',
                    'active',
                    'inactive',
                    'maintenance',
                    'retired',
                    'active_rental',
                    'missing_photos',
                ].includes(filterParam)
            ) {
                setFleetStatus(filterParam);
            }

            if (!rawVehicleId) {
                setDeepLinkNotice(null);
                return;
            }

            if (!safeVehicleId) {
                setInspectingVehicle(null);
                setDeepLinkNotice(
                    `Invalid vehicle identifier "${rawVehicleId}". Select a vehicle from the fleet list below.`,
                );
                return;
            }

            const matched = data.vehicles.find((v) => v.id === safeVehicleId);
            if (!matched) {
                setInspectingVehicle(null);
                setDeepLinkNotice(
                    `Vehicle "${safeVehicleId}" was not found in the fleet catalog.`,
                );
                return;
            }

            setDeepLinkNotice(null);

            if (actionParam === 'edit') {
                applyEditFormVehicle(matched);
                setFormsMode('edit');
                setActiveTab('forms');
                setInspectingVehicle(null);
                setCatalogManageVehicleId(null);
                innerTimer = window.setTimeout(() => {
                    const formEl = document.querySelector(`.${styles.formsSectionCard}`);
                    formEl?.scrollIntoView({ behavior: 'smooth' });
                }, 120);
                return;
            }

            if (actionParam === 'media') {
                setSelectedMediaVehicleId(matched.id);
                setActiveTab('media');
                setInspectingVehicle(null);
                setCatalogManageVehicleId(null);
                innerTimer = window.setTimeout(() => {
                    const mediaStudioEl = document.querySelector(`.${styles.mediaStudio}`);
                    mediaStudioEl?.scrollIntoView({ behavior: 'smooth' });
                }, 120);
                return;
            }

            if (actionParam === 'manage') {
                setActiveTab('catalog');
                setInspectingVehicle(null);
                setCatalogManageVehicleId(matched.id);
                return;
            }

            const matchedBrandName = brandsById.get(matched.model.brandId)?.name ?? '';
            const matchedCategoryName = categoriesById.get(matched.model.categoryId)?.name ?? '';

            setActiveTab('fleet');
            setFleetSearch((prev) => (prev !== '' ? '' : prev));
            setFleetBrand((prev) => (prev !== 'all' && prev !== matchedBrandName ? 'all' : prev));
            setFleetCategory((prev) =>
                prev !== 'all' && prev !== matchedCategoryName ? 'all' : prev,
            );
            setFleetStatus((prev) => (prev !== 'all' && prev !== matched.status ? 'all' : prev));
            setFleetPage(1);
            setInspectingVehicle(matched);

            const targetId = matched.id;
            innerTimer = window.setTimeout(() => {
                scrollAndHighlightElement(`[data-vehicle-id="${targetId}"]`);
            }, 120);
        }, 0);
        return () => {
            window.clearTimeout(syncTimer);
            if (innerTimer) window.clearTimeout(innerTimer);
        };
    }, [loading, data.vehicles, urlQuery, brandsById, categoriesById, applyEditFormVehicle, setInspectingVehicle]);

    async function handleOpenEditVehicle(vehicle: Vehicle) {
        if (!(await ensureVerified({ actionLabel: `Edit vehicle ${vehicle.licensePlate}` }))) return;
        applyEditFormVehicle(vehicle);
        setFormsMode('edit');
        setActiveTab('forms');
        setInspectingVehicle(null);
        setCatalogManageVehicleId(null);
        replaceQueryParams({ vehicleId: vehicle.id, action: 'edit' }, 'push');
        setTimeout(() => {
            const formEl = document.querySelector(`.${styles.formsSectionCard}`);
            formEl?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
    }

    async function handleOpenMediaVehicle(vehicle: Vehicle) {
        if (!(await ensureVerified({ actionLabel: `Manage media for ${vehicle.licensePlate}` }))) return;
        setSelectedMediaVehicleId(vehicle.id);
        setActiveTab('media');
        setInspectingVehicle(null);
        setCatalogManageVehicleId(null);
        replaceQueryParams({ vehicleId: vehicle.id, action: 'media' }, 'push');
        setTimeout(() => {
            const mediaStudioEl = document.querySelector(`.${styles.mediaStudio}`);
            mediaStudioEl?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
    }

    // ========================================================
    // FILTER THE FLEET BY PHOTO COVERAGE
    // ========================================================

    const hasMediaFilters =
        mediaSearch.trim() !== '' ||
        mediaScope !== 'all';

    const filteredMedia = useMemo(() => {
        const query = deferredMediaSearch.trim().toLowerCase();

        return data.vehicles.filter((vehicle) => {
            const brandName =
                brandsById.get(
                    vehicle.model.brandId,
                )?.name ?? '';

            const searchableText = [
                brandName,
                vehicle.model.name,
                vehicle.licensePlate,
                vehicle.vin,
            ]
                .join(' ')
                .toLowerCase();

            const matchesSearch =
                query === '' ||
                searchableText.includes(query);

            const media = vehicle.images ?? [];

            const hasPhoto = media.some(
                (item) => item.mediaType === 'image',
            );

            const matchesScope =
                mediaScope === 'all' ||
                (mediaScope === 'with'
                    ? hasPhoto
                    : !hasPhoto);

            return matchesSearch && matchesScope;
        });
    }, [
        data.vehicles,
        deferredMediaSearch,
        mediaScope,
        brandsById,
    ]);

    function resetMediaFilters() {
        setMediaSearch('');
        setMediaScope('all');
    }

    // ========================================================
    // ATELIER MÉDIA : VÉHICULE RETENU ET MÉDIAS ASSOCIÉS
    // ========================================================
    //
    // La sélection est dérivée de la liste filtrée : si le
    // véhicule retenu quitte le filtre, on retombe sur le
    // premier résultat (sans effet secondaire ni état fantôme).

    const selectedMediaVehicle = useMemo(() => {
        if (filteredMedia.length === 0) {
            return null;
        }

        return (
            filteredMedia.find(
                (vehicle) => vehicle.id === selectedMediaVehicleId,
            ) ??
            filteredMedia[0] ??
            null
        );
    }, [filteredMedia, selectedMediaVehicleId]);

    const selectedMediaBrand = selectedMediaVehicle
        ? brandsById.get(selectedMediaVehicle.model.brandId)
        : undefined;

    // Toutes les photos (couverture + galerie) du
    // véhicule retenu, telles que renvoyées par le backend.
    const selectedMediaImages = useMemo(
        () =>
            (selectedMediaVehicle?.images ?? []).filter(
                (item) => item.mediaType === 'image',
            ),
        [selectedMediaVehicle],
    );

    const selectedMediaCover =
        selectedMediaImages.find((item) => item.isPrimary) ??
        selectedMediaImages[0] ??
        null;

    const selectedMediaGallery = selectedMediaCover
        ? selectedMediaImages.filter(
              (item) => item.id !== selectedMediaCover.id,
          )
        : selectedMediaImages;

    const selectedMediaPlate = selectedMediaVehicle?.licensePlate ?? '';

    const selectedMediaUploading =
        selectedMediaPlate !== '' &&
        uploadingKey === `${selectedMediaPlate}:image`;

    const selectedMediaDeleting =
        selectedMediaPlate !== '' &&
        deletingKey === `${selectedMediaPlate}:image`;

    const selectedMediaFile = selectedMediaPlate
        ? imageFiles[selectedMediaPlate] ?? null
        : null;

    // Valeurs scalaires prêtes à l'affichage (évite toute
    // dépendance au rétrécissement de type dans les rappels).
    const selectedMediaBrandName = selectedMediaBrand?.name ?? 'Luxury';
    const selectedMediaModelName = selectedMediaVehicle?.model.name ?? '';
    const selectedMediaYear = selectedMediaVehicle?.manufactureYear ?? null;
    const selectedMediaColor = selectedMediaVehicle?.color ?? '';

    // ========================================================
    // LIGHTBOX KEYBOARD NAVIGATION & DAM STATS
    // ========================================================

    useEffect(() => {
        if (lightboxIndex === null) return;
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape') {
                setLightboxIndex(null);
            } else if (e.key === 'ArrowLeft') {
                setLightboxIndex((prev) =>
                    prev !== null && prev > 0 ? prev - 1 : selectedMediaImages.length - 1
                );
            } else if (e.key === 'ArrowRight') {
                setLightboxIndex((prev) =>
                    prev !== null && prev < selectedMediaImages.length - 1 ? prev + 1 : 0
                );
            }
        }
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [lightboxIndex, selectedMediaImages.length]);

    // Métriques Digital Asset Management (DAM)
    const mediaDamStats = useMemo(() => {
        const totalVehicles = data.vehicles.length;
        let totalPhotos = 0;
        let coveredVehicles = 0;
        let missingVehicles = 0;

        data.vehicles.forEach((v) => {
            const count = (v.images ?? []).filter((item) => item.mediaType === 'image').length;
            totalPhotos += count;
            if (count > 0) {
                coveredVehicles++;
            } else {
                missingVehicles++;
            }
        });

        const coverageRate = totalVehicles > 0 ? Math.round((coveredVehicles / totalVehicles) * 100) : 0;
        return { totalVehicles, totalPhotos, coveredVehicles, missingVehicles, coverageRate };
    }, [data.vehicles]);

    // ========================================================
    // VÉHICULE SÉLECTIONNÉ POUR MODIFICATION
    // ========================================================

    const selectedEditVehicle =
        data.vehicles.find(
            (vehicle) => vehicle.id === editVehicleId,
        ) ?? null;

    // ========================================================
    // POST GÉNÉRIQUE
    // ========================================================

    async function createResource(
        resource:
            | 'brand'
            | 'category'
            | 'model'
            | 'vehicle',
        payload: Record<string, unknown>,
        successMessage: string,
    ): Promise<boolean> {
        setActionLoading(true);
        setError('');
        setSuccess('');

        try {
            const response = await fetch(
                '/api/admin/vehicles',
                {
                    method: 'POST',

                    headers: {
                        'Content-Type': 'application/json',
                    },

                    body: JSON.stringify({
                        resource,
                        data: payload,
                    }),
                },
            );

            if (handleAuthResponse(response)) return false;

            if (!response.ok) {
                throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
            }

            setSuccess(successMessage);
            toast.success(successMessage, 'Catalogue');

            await loadData();
            return true;
        } catch (caught) {
            const message =
                caught instanceof Error
                    ? caught.message
                    : 'Operation failed.';
            setError(message);
            toast.error(message, 'Catalogue');
            return false;
        } finally {
            setActionLoading(false);
        }
    }

    // ========================================================
    // AJOUTER UNE MARQUE
    // ========================================================

    async function submitBrand(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        const name = brandName.trim();

        if (name.length < 2) {
            setError(
                'Brand name must contain at least 2 characters.',
            );
            return;
        }

        const ok = await createResource(
            'brand',
            { name },
            `Brand ${name} created successfully.`,
        );

        if (ok) {
            setBrandName('');
        }
    }

    // ========================================================
    // AJOUTER UNE CATÉGORIE
    // ========================================================

    async function submitCategory(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        const name = categoryName.trim();

        if (name.length < 2) {
            setError(
                'Category name must contain at least 2 characters.',
            );
            return;
        }

        const ok = await createResource(
            'category',
            {
                name,

                ...(categoryDescription.trim()
                    ? {
                        description:
                            categoryDescription.trim(),
                    }
                    : {}),
            },
            `Category ${name} created successfully.`,
        );

        if (ok) {
            setCategoryName('');
            setCategoryDescription('');
        }
    }

    // ========================================================
    // AJOUTER UN MODÈLE
    // ========================================================

    async function submitModel(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        if (
            !modelBrandName ||
            !modelCategoryName ||
            !modelName.trim()
        ) {
            setError(
                'Brand, category and model name are required.',
            );
            return;
        }

        const ok = await createResource(
            'model',
            {
                brandName: modelBrandName,
                categoryName: modelCategoryName,
                name: modelName.trim(),
            },
            `Model ${modelName.trim()} created successfully.`,
        );

        if (ok) {
            setModelName('');
        }
    }

    // ========================================================
    // AJOUTER UN VÉHICULE
    // ========================================================

    async function submitVehicle(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        const selectedModel = data.models.find(
            (model) => model.id === vehicleModelId,
        );

        if (!selectedModel) {
            setError('Please select a vehicle model.');
            return;
        }

        const normalizedVin = vin.trim().toUpperCase();
        if (!VIN_PATTERN.test(normalizedVin)) {
            const msg = 'VIN must be 17 alphanumeric characters (excluding I, O, and Q).';
            setError(msg);
            toast.error(msg, 'Vehicle Validation');
            return;
        }

        // La valeur du véhicule doit toujours être un nombre réel > 0.
        if (
            !vehicleValue.trim() ||
            !Number.isFinite(Number(vehicleValue)) ||
            Number(vehicleValue) <= 0
        ) {
            setError(
                'Vehicle value is required and must be a positive number.',
            );
            return;
        }

        const brand = brandsById.get(
            selectedModel.brandId,
        );

        if (!brand) {
            setError(
                'Unable to identify the selected brand.',
            );
            return;
        }

        const payload: Record<string, unknown> = {
            brandName: brand.name,
            modelName: selectedModel.name,

            manufactureYear:
                Number(manufactureYear),

            licensePlate:
                licensePlate.trim().toUpperCase(),

            vin:
                vin.trim().toUpperCase(),

            transmission,
            fuelType,

            seats:
                Number(seats),

            dailyPrice:
                Number(dailyPrice),

            securityDeposit:
                Number(securityDeposit),

            vehicleValue:
                Number(vehicleValue),

            mileageKm:
                Number(mileageKm),
        };

        if (color.trim()) {
            payload.color = color.trim();
        }

        if (powerHp.trim()) {
            payload.powerHp = Number(powerHp);
        }

        if (description.trim()) {
            payload.description = description.trim();
        }

        // Caractéristiques éditoriales.
        if (engine.trim()) {
            payload.engine = engine.trim();
        }

        if (torqueNm.trim()) {
            payload.torqueNm = Number(torqueNm);
        }

        if (acceleration0To100.trim()) {
            payload.acceleration0To100 = Number(
                acceleration0To100,
            );
        }

        if (topSpeedKmh.trim()) {
            payload.topSpeedKmh = Number(topSpeedKmh);
        }

        if (consumptionL100km.trim()) {
            payload.consumptionL100km = Number(
                consumptionL100km,
            );
        }

        // Éditions — le type de notification est déduit
        // automatiquement côté backend.
        if (isLimited) {
            payload.isLimited = true;

            if (editionSize.trim()) {
                payload.editionSize = Number(editionSize);
            }
        } else if (isSpecial) {
            payload.isSpecial = true;
        }

        const created = await createResource(
            'vehicle',
            payload,
            'Vehicle added to the fleet.',
        );

        if (created) {
            setLicensePlate('');
            setVin('');
            setColor('');
            setPowerHp('');
            setDailyPrice('');
            setSecurityDeposit('');
            setVehicleValue('');
            setMileageKm('0');
            setDescription('');
            setEngine('');
            setTorqueNm('');
            setAcceleration('');
            setTopSpeed('');
            setConsumption('');
            setIsSpecial(false);
            setIsLimited(false);
            setEditionSize('');
        }
    }

    // ========================================================
    // CHOISIR UN VÉHICULE À MODIFIER
    // ========================================================

    function selectVehicleForEdit(vehicleId: string) {
        const vehicle = data.vehicles.find(
            (item) => item.id === vehicleId,
        );

        if (!vehicle) {
            setEditVehicleId(vehicleId);
            return;
        }

        applyEditFormVehicle(vehicle);
    }

    // ========================================================
    // ACTIVER / DÉSACTIVER UN VÉHICULE (RACCOURCI)
    // ========================================================

    async function toggleVehicleStatus(vehicle: Vehicle) {
        if (vehicle.status === 'maintenance') {
            openVehicleDrawer(vehicle);
            return;
        }

        const nextStatus =
            vehicle.status === 'active'
                ? 'inactive'
                : 'active';

        const approved = await confirm({
            title:
                nextStatus === 'active'
                    ? 'Activate vehicle'
                    : 'Deactivate vehicle',
            message:
                nextStatus === 'active'
                    ? `${vehicle.licensePlate} will become available to customers again.`
                    : `${vehicle.licensePlate} will be hidden from customers. Existing reservations and history are preserved.`,
            confirmLabel:
                nextStatus === 'active'
                    ? 'Activate'
                    : 'Deactivate',
            tone: nextStatus === 'active' ? 'success' : 'danger',
        });
        if (!approved) {
            return;
        }

        setActionLoading(true);
        setError('');
        setSuccess('');

        try {
            const response = await fetch(
                '/api/admin/vehicles',
                {
                    method: 'PATCH',

                    headers: {
                        'Content-Type': 'application/json',
                    },

                    body: JSON.stringify({
                        licensePlate: vehicle.licensePlate,

                        data: {
                            status: nextStatus,
                        },
                    }),
                },
            );

            if (handleAuthResponse(response)) return;

            if (!response.ok) {
                throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
            }

            const message =
                nextStatus === 'active'
                    ? `${vehicle.licensePlate} is now available to customers.`
                    : `${vehicle.licensePlate} is now inactive and hidden from customers.`;
            setSuccess(message);
            toast.success(message, 'Fleet status');

            await loadData();
        } catch (caught) {
            const failure =
                caught instanceof Error
                    ? caught.message
                    : 'Unable to update vehicle status.';
            setError(failure);
            toast.error(failure, 'Fleet status');
        } finally {
            setActionLoading(false);
        }
    }

    async function saveCatalogPricing(
        vehicle: Vehicle,
        dailyPrice: number,
        securityDeposit: number,
    ): Promise<boolean> {
        setActionLoading(true);
        setError('');
        setSuccess('');

        try {
            const response = await fetch('/api/admin/vehicles', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    licensePlate: vehicle.licensePlate,
                    data: {
                        dailyPrice: Number(dailyPrice),
                        securityDeposit: Number(securityDeposit),
                    },
                }),
            });

            if (handleAuthResponse(response)) return false;

            if (!response.ok) {
                throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
            }

            if (editVehicleId === vehicle.id) {
                setEditDailyPrice(String(dailyPrice));
                setEditDeposit(String(securityDeposit));
            }

            const message = `${vehicle.licensePlate} pricing updated (€${formatAmount(dailyPrice)}/day · €${formatAmount(securityDeposit)} deposit).`;
            setSuccess(message);
            toast.success(message, 'Public Catalogue');

            await loadData();
            return true;
        } catch (caught) {
            const failure =
                caught instanceof Error
                    ? caught.message
                    : 'Unable to update vehicle pricing.';
            setError(failure);
            toast.error(failure, 'Public Catalogue');
            return false;
        } finally {
            setActionLoading(false);
        }
    }

    async function handlePutInMaintenance(vehicle: Vehicle) {
        if (maintenanceSummary?.otherActiveBlocks.includes('active_rental_in_progress')) {
            const msg = 'Cannot put this vehicle into maintenance while it has an active rental.';
            setError(msg);
            toast.error(msg, 'Maintenance');
            return;
        }

        const resolvedReason =
            maintenanceReasonPreset === 'Other'
                ? maintenanceCustomReason.trim()
                : maintenanceReasonPreset;

        if (resolvedReason.length < 3) {
            toast.error('Please enter a maintenance reason (at least 3 characters).', 'Maintenance');
            return;
        }

        const affectedCount = maintenanceSummary?.affectedReservations.length ?? 0;
        const warningNote =
            affectedCount > 0
                ? ` Warning: ${affectedCount} existing reservation(s) are scheduled for this vehicle and will NOT be cancelled automatically.`
                : '';

        const approved = await confirm({
            title: `Put ${vehicle.licensePlate} in maintenance?`,
            message: `Reason: "${resolvedReason}". This vehicle will become unavailable for new bookings immediately.${warningNote}`,
            confirmLabel: 'Put in Maintenance',
            tone: 'danger',
        });

        if (!approved) {
            return;
        }

        setActionLoading(true);
        setError('');
        setSuccess('');

        try {
            const response = await fetch('/api/admin/vehicles', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    resource: 'maintenance-start',
                    data: {
                        vehicleId: vehicle.id,
                        reason: resolvedReason,
                    },
                }),
            });

            if (handleAuthResponse(response)) return;

            if (!response.ok) {
                throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
            }

            const result = (await response.json()) as { warning?: string | null };
            const msg = result.warning
                ? `${vehicle.licensePlate} placed in maintenance. ${result.warning}`
                : `${vehicle.licensePlate} placed in maintenance (${resolvedReason}).`;

            setSuccess(msg);
            toast.success(msg, 'Maintenance');
            setMaintenanceCustomReason('');
            if (editVehicleId === vehicle.id) {
                setEditStatus('maintenance');
            }
            await loadData();
            await loadMaintenanceSummary(vehicle.id);
        } catch (caught) {
            const failure =
                caught instanceof Error
                    ? caught.message
                    : 'Unable to put vehicle in maintenance.';
            setError(failure);
            toast.error(failure, 'Maintenance');
        } finally {
            setActionLoading(false);
        }
    }

    async function handleFinishMaintenance(vehicle: Vehicle) {
        if (!repairsConfirmed || !safetyChecksConfirmed) {
            toast.error('Confirm both repairs and safety checks before finishing maintenance.', 'Maintenance');
            return;
        }

        const approved = await confirm({
            title: `Finish maintenance for ${vehicle.licensePlate}?`,
            message: 'Repairs and safety checks are confirmed. Availability will be restored only if no other block exists.',
            confirmLabel: 'Finish Maintenance',
            tone: 'success',
        });

        if (!approved) {
            return;
        }

        setActionLoading(true);
        setError('');
        setSuccess('');

        try {
            const response = await fetch('/api/admin/vehicles', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    resource: 'maintenance-finish',
                    data: {
                        vehicleId: vehicle.id,
                        repairsConfirmed: true,
                        safetyChecksConfirmed: true,
                    },
                }),
            });

            if (handleAuthResponse(response)) return;

            if (!response.ok) {
                throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
            }

            const result = (await response.json()) as {
                restored: boolean;
                blockingReasons?: string[];
            };

            const msg = result.restored
                ? `Maintenance finished for ${vehicle.licensePlate}. Vehicle is active and available.`
                : `Maintenance finished for ${vehicle.licensePlate}, but availability remains blocked (${(result.blockingReasons ?? []).join(', ')}).`;

            setSuccess(msg);
            toast.success(msg, 'Maintenance');
            setRepairsConfirmed(false);
            setSafetyChecksConfirmed(false);
            if (editVehicleId === vehicle.id) {
                setEditStatus(result.restored ? 'active' : 'maintenance');
            }
            await loadData();
            await loadMaintenanceSummary(vehicle.id);
        } catch (caught) {
            const failure =
                caught instanceof Error
                    ? caught.message
                    : 'Unable to finish maintenance.';
            setError(failure);
            toast.error(failure, 'Maintenance');
        } finally {
            setActionLoading(false);
        }
    }

    // ========================================================
    // MODIFIER UN VÉHICULE
    // ========================================================

    async function updateVehicle(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        if (!selectedEditVehicle) {
            setError('Please select a vehicle.');
            return;
        }

        if (
            selectedEditVehicle.status !== 'maintenance' &&
            editStatus === 'maintenance'
        ) {
            const msg = 'Use Put in Maintenance with a reason instead of the generic status selector.';
            setError(msg);
            toast.error(msg, 'Maintenance');
            return;
        }

        if (
            selectedEditVehicle.status === 'maintenance' &&
            editStatus !== 'maintenance'
        ) {
            const msg = 'Use Finish Maintenance after confirming repairs and safety checks to exit maintenance.';
            setError(msg);
            toast.error(msg, 'Maintenance');
            return;
        }

        setActionLoading(true);
        setError('');
        setSuccess('');

        try {
            const patchData: Record<string, unknown> = {
                dailyPrice: Number(editDailyPrice),
                securityDeposit: Number(editDeposit),
                vehicleValue: Number(editValue),
                mileageKm: Number(editMileage),
                color: editColor.trim(),
                description: editDescription.trim(),
            };

            if (editStatus !== selectedEditVehicle.status) {
                patchData.status = editStatus;
            }

            const response = await fetch(
                '/api/admin/vehicles',
                {
                    method: 'PATCH',

                    headers: {
                        'Content-Type': 'application/json',
                    },

                    body: JSON.stringify({
                        licensePlate:
                            selectedEditVehicle.licensePlate,

                        data: patchData,
                    }),
                },
            );

            if (handleAuthResponse(response)) return;

            if (!response.ok) {
                throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
            }

            const message = `${selectedEditVehicle.licensePlate} updated successfully.`;
            setSuccess(message);
            toast.success(message, 'Vehicle updated');

            await loadData();
        } catch (caught) {
            const failure =
                caught instanceof Error
                    ? caught.message
                    : 'Unable to update vehicle.';
            setError(failure);
            toast.error(failure, 'Vehicle updated');
        } finally {
            setActionLoading(false);
        }
    }

    // ========================================================
    // GESTION DES PHOTOS DE LA FLOTTE
    // ========================================================

    async function uploadVehicleMedia(plate: string) {
        const file = imageFiles[plate];
        if (!file) {
            setError('Select an image file from your computer first.');
            return;
        }

        setUploadingKey(`${plate}:image`);
        setError('');
        setSuccess('');

        try {
            const form = new FormData();
            form.append('licensePlate', plate);
            form.append('image', file);

            const response = await fetch(
                '/api/admin/vehicles/image',
                {
                    method: 'POST',
                    body: form,
                },
            );

            if (response.status === 401) {
                router.replace('/login');
                return;
            }

            if (response.status === 403) {
                router.replace('/account');
                return;
            }

            if (!response.ok) {
                throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
            }

            const message = `Photo updated for ${plate}.`;
            setSuccess(message);
            toast.success(message, 'Vehicle photo');

            setImageFiles((previous) => ({...previous, [plate]: null}));
            setDropzonePreview(null);
            await loadData();
        } catch (caught) {
            const failure =
                caught instanceof Error
                    ? caught.message
                    : 'Unable to upload photo.';
            setError(failure);
            toast.error(failure, 'Vehicle photo');
        } finally {
            setUploadingKey('');
        }
    }

    function renderMaintenanceControls(vehicle: Vehicle) {
        const summaryForVehicle =
            maintenanceSummary && maintenanceSummary.vehicleId === vehicle.id
                ? maintenanceSummary
                : null;
        const hasActiveManualMaintenance = summaryForVehicle
            ? Boolean(summaryForVehicle.activeMaintenance)
            : false;
        const hasActiveRentalBlock = Boolean(
            summaryForVehicle?.otherActiveBlocks.includes('active_rental_in_progress'),
        );

        return (
            <div className={styles.maintenanceControlGroup}>
                {maintenanceSummaryError && (
                    <div className={styles.maintenanceWarningBox} role="alert">
                        <strong>Maintenance Check Issue</strong>
                        <span>{maintenanceSummaryError}</span>
                    </div>
                )}
                {hasActiveRentalBlock && (
                    <div className={styles.maintenanceWarningBox} role="alert">
                        <strong>Active Rental Restriction</strong>
                        <span>
                            Cannot put this vehicle into maintenance while it has an active rental.
                        </span>
                    </div>
                )}

                {summaryForVehicle && summaryForVehicle.affectedReservations.length > 0 && (
                    <div className={styles.maintenanceWarningBox} role="status">
                        <strong>
                            <AlertCircle size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                            {summaryForVehicle.affectedReservations.length} existing reservation(s) affected (never auto-cancelled):
                        </strong>
                        <ul className={styles.maintenanceWarningList}>
                            {summaryForVehicle.affectedReservations.slice(0, 4).map((res) => (
                                <li key={res.id}>
                                    <Link
                                        href={adminReservationUrl({ reservationId: res.id })}
                                        className="luxEntityLink"
                                    >
                                        {formatAdminDate(res.pickupAt)} → {formatAdminDate(res.returnAt)} • {res.status.toUpperCase()} ({res.customerName})
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {summaryForVehicle && summaryForVehicle.otherActiveBlocks.length > 0 && (
                    <div className={styles.maintenanceWarningBox}>
                        <span>
                            Independent active block(s): <strong>{summaryForVehicle.otherActiveBlocks.join(', ')}</strong>.
                        </span>
                    </div>
                )}

                {vehicle.status === 'maintenance' && !hasActiveManualMaintenance && !maintenanceLoading && (
                    <div className={styles.maintenanceWarningBox}>
                        <strong>Existing Maintenance — No Manual Record</strong>
                        <span>
                            This vehicle is currently marked as Maintenance without an active manual maintenance log.
                        </span>
                    </div>
                )}

                {!hasActiveManualMaintenance ? (
                    <div className={styles.maintenanceControlGroup}>
                        <span className={styles.vehicleDrawerLabel}>Maintenance Reason</span>
                        <AdminSelect
                            id={`fleet-maint-reason-${vehicle.id}`}
                            ariaLabel="Maintenance reason"
                            value={maintenanceReasonPreset}
                            options={MAINTENANCE_PRESET_REASONS.map((preset) => ({
                                value: preset,
                                label: preset,
                            }))}
                            disabled={actionLoading || vehicle.status === 'retired'}
                            onChange={(nextReason) => setMaintenanceReasonPreset(nextReason)}
                        />

                        {maintenanceReasonPreset === 'Other' && (
                            <input
                                type="text"
                                className={styles.maintenanceInput}
                                placeholder="Enter custom maintenance reason..."
                                value={maintenanceCustomReason}
                                maxLength={200}
                                onChange={(e) => setMaintenanceCustomReason(e.target.value)}
                                disabled={actionLoading}
                            />
                        )}

                        <button
                            type="button"
                            className={styles.vehicleDrawerSecondaryBtn}
                            disabled={actionLoading || vehicle.status === 'retired' || hasActiveRentalBlock}
                            onClick={() => void handlePutInMaintenance(vehicle)}
                        >
                            <AlertCircle size={15} />
                            Put in Maintenance
                        </button>
                    </div>
                ) : (
                    <div className={styles.maintenanceControlGroup}>
                        {summaryForVehicle?.activeMaintenance && (
                            <div className={styles.vehicleDrawerItem}>
                                <span className={styles.vehicleDrawerLabel}>Active Maintenance</span>
                                <span className={styles.vehicleDrawerValue}>
                                    {summaryForVehicle.activeMaintenance.reason}
                                </span>
                                <span className={styles.maintenanceHistoryMeta}>
                                    Started {formatAdminDateTime(summaryForVehicle.activeMaintenance.startedAt)} by {summaryForVehicle.activeMaintenance.startedByName}
                                </span>
                            </div>
                        )}

                        <AdminCheckbox
                            id={`fleet-repairs-confirmed-${vehicle.id}`}
                            checked={repairsConfirmed}
                            onChange={setRepairsConfirmed}
                            disabled={actionLoading}
                            label="Repairs/service completed."
                        />

                        <AdminCheckbox
                            id={`fleet-safety-confirmed-${vehicle.id}`}
                            checked={safetyChecksConfirmed}
                            onChange={setSafetyChecksConfirmed}
                            disabled={actionLoading}
                            label="Vehicle safety checks passed."
                        />

                        <button
                            type="button"
                            className={styles.vehicleDrawerPrimaryBtn}
                            disabled={actionLoading || !repairsConfirmed || !safetyChecksConfirmed}
                            onClick={() => void handleFinishMaintenance(vehicle)}
                        >
                            <CheckCircle2 size={15} />
                            Finish Maintenance
                        </button>
                    </div>
                )}

                <Link
                    href={adminMaintenanceUrl({ vehicleId: vehicle.id })}
                    className={styles.vehicleDrawerSecondaryBtn}
                    style={{ textDecoration: 'none' }}
                >
                    <ExternalLink size={14} />
                    View Maintenance Details
                </Link>

                <div className={styles.vehicleDrawerItem}>
                    <span className={styles.vehicleDrawerLabel}>
                        Maintenance History {maintenanceLoading ? '(Loading...)' : `(${summaryForVehicle?.history.length ?? 0})`}
                    </span>
                    {summaryForVehicle && summaryForVehicle.history.length > 0 ? (
                        <ul className={styles.maintenanceHistoryList}>
                            {summaryForVehicle.history.slice(0, 5).map((entry) => (
                                <li key={entry.id} className={styles.maintenanceHistoryItem}>
                                    <Link
                                        href={adminMaintenanceUrl({
                                            recordId: entry.id,
                                            tab: entry.endedAt ? 'history' : 'active',
                                        })}
                                        className="luxEntityLink"
                                        style={{ display: 'block', width: '100%' }}
                                    >
                                        <div className={styles.maintenanceHistoryTop}>
                                            <span>{entry.reason}</span>
                                            <span>{entry.endedAt ? 'Completed' : 'In Maintenance'}</span>
                                        </div>
                                        <span className={styles.maintenanceHistoryMeta} style={{ display: 'block' }}>
                                            {formatAdminDateTime(entry.startedAt)} → {entry.endedAt ? formatAdminDateTime(entry.endedAt) : 'Ongoing'}
                                        </span>
                                        <span className={styles.maintenanceHistoryMeta} style={{ display: 'block' }}>
                                            Admin: {entry.startedByName}{entry.endedByName ? ` • Released by ${entry.endedByName}` : ''}
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <span className={styles.maintenanceHistoryMeta}>
                            No maintenance records yet.
                        </span>
                    )}
                </div>
            </div>
        );
    }

    async function uploadGalleryPhoto(plate: string) {
        if (!galleryFile) {
            setError('Select a photograph to add to the gallery.');
            return;
        }

        setUploadingKey(`${plate}:gallery`);
        setError('');
        setSuccess('');
        try {
            const form = new FormData();
            form.append('licensePlate', plate);
            form.append('file', galleryFile);
            const response = await fetch('/api/admin/vehicles/gallery', {
                method: 'POST',
                body: form,
            });
            if (response.status === 401) {
                router.replace('/login');
                return;
            }
            if (response.status === 403) {
                router.replace('/account');
                return;
            }
            if (!response.ok) {
                throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
            }
            const message = `Photograph added to ${plate}.`;
            setSuccess(message);
            toast.success(message, 'Vehicle photo');
            setGalleryFile(null);
            setDropzonePreview(null);
            await loadData();
        } catch (caught) {
            const failure = caught instanceof Error ? caught.message : 'Unable to add photograph.';
            setError(failure);
            toast.error(failure, 'Vehicle photo');
        } finally {
            setUploadingKey('');
        }
    }

    async function assertMediaResponseAuthorized(response: Response): Promise<boolean> {
        if (response.status === 401) {
            router.replace('/login');
            return false;
        }
        if (response.status === 403) {
            const apiError = await readApiError(response, FLEET_UPDATE_ERROR);
            if (
                apiError.code === 'ADMIN_MFA_STEP_UP_REQUIRED' ||
                apiError.code === 'FRESH_PASSKEY_REQUIRED' ||
                /verification/i.test(apiError.message)
            ) {
                throw new Error(apiError.message);
            }
            router.replace('/account');
            return false;
        }
        if (!response.ok) {
            throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
        }
        return true;
    }

    async function setPrimaryPhoto(photo: VehiclePhoto, plate: string) {
        if (
            mediaActionLockRef.current ||
            uploadingKey !== '' ||
            deletingKey !== '' ||
            activePhotoAction !== null
        ) {
            return;
        }
        if (photo.isPrimary || photo.id === selectedMediaCover?.id) {
            return;
        }

        mediaActionLockRef.current = true;
        setActivePhotoAction({ kind: 'primary', photoId: photo.id });
        setUploadingKey(`${plate}:primary`);
        setError('');
        setSuccess('');
        try {
            const response = await fetch(
                `/api/admin/vehicles/media/${encodeURIComponent(photo.id)}`,
                { method: 'PATCH' },
            );
            const authorized = await assertMediaResponseAuthorized(response);
            if (!authorized) {
                return;
            }

            setData((prev) => ({
                ...prev,
                vehicles: prev.vehicles.map((vehicle) => {
                    if (vehicle.licensePlate !== plate || !vehicle.images) {
                        return vehicle;
                    }
                    const promoted = vehicle.images.find((img) => img.id === photo.id);
                    if (!promoted) {
                        return vehicle;
                    }
                    const remaining = vehicle.images
                        .filter((img) => img.id !== photo.id)
                        .map((img, index) => ({
                            ...img,
                            isPrimary: false,
                            sortOrder: index + 1,
                        }));
                    return {
                        ...vehicle,
                        images: [{ ...promoted, isPrimary: true, sortOrder: 0 }, ...remaining],
                    };
                }),
            }));
            if (lightboxIndex !== null) {
                setLightboxIndex(0);
            }

            const message = `Primary photograph updated for ${plate}.`;
            setSuccess(message);
            toast.success(message, 'Vehicle photo');
            await loadData();
        } catch (caught) {
            const failure = caught instanceof Error ? caught.message : 'Unable to set primary photograph.';
            setError(failure);
            toast.error(failure, 'Vehicle photo');
        } finally {
            mediaActionLockRef.current = false;
            setActivePhotoAction(null);
            setUploadingKey('');
        }
    }

    async function deletePhoto(photo: VehiclePhoto, plate: string) {
        if (
            mediaActionLockRef.current ||
            uploadingKey !== '' ||
            deletingKey !== '' ||
            activePhotoAction !== null
        ) {
            return;
        }

        mediaActionLockRef.current = true;

        try {
            const targetVehicle = data.vehicles.find((vehicle) => vehicle.licensePlate === plate);
            const vehicleImages = (targetVehicle?.images ?? []).filter(
                (img) => img.mediaType === 'image',
            );
            const isPrimaryPhoto = Boolean(
                photo.isPrimary || photo.id === selectedMediaCover?.id,
            );
            const remainingCount = Math.max(
                0,
                vehicleImages.filter((img) => img.id !== photo.id).length,
            );

            const approved = await confirm({
                title: isPrimaryPhoto
                    ? 'Remove primary cover photograph?'
                    : 'Remove gallery photograph',
                message: isPrimaryPhoto
                    ? `This is the current primary cover image for ${plate}. ${
                          remainingCount > 0
                              ? 'Removing it will automatically promote the next gallery photograph as the new cover image.'
                              : 'Removing it will leave this vehicle without a cover image.'
                      } This action cannot be undone.`
                    : `This photograph will be permanently removed from ${plate}. This action cannot be undone.`,
                confirmLabel: isPrimaryPhoto ? 'Remove primary photo' : 'Remove photo',
                tone: 'danger',
            });
            if (!approved) {
                return;
            }

            setActivePhotoAction({ kind: 'delete', photoId: photo.id });
            setDeletingKey(`${plate}:image`);
            setError('');
            setSuccess('');

            const response = await fetch(
                `/api/admin/vehicles/media/${encodeURIComponent(photo.id)}`,
                { method: 'DELETE' },
            );
            const authorized = await assertMediaResponseAuthorized(response);
            if (!authorized) {
                return;
            }

            setData((prev) => ({
                ...prev,
                vehicles: prev.vehicles.map((vehicle) => {
                    if (vehicle.licensePlate !== plate || !vehicle.images) {
                        return vehicle;
                    }
                    const nextImages = vehicle.images
                        .filter((img) => img.id !== photo.id)
                        .map((img, index) => ({
                            ...img,
                            isPrimary: isPrimaryPhoto ? index === 0 : img.isPrimary,
                            sortOrder: index,
                        }));
                    return {
                        ...vehicle,
                        images: nextImages,
                    };
                }),
            }));

            const message = isPrimaryPhoto
                ? `Primary photograph removed from ${plate}.`
                : `Photograph removed from ${plate}.`;
            setSuccess(message);
            toast.success(message, 'Vehicle photo');

            await loadData();
        } catch (caught) {
            const failure =
                caught instanceof Error
                    ? caught.message
                    : 'Unable to remove photograph.';
            setError(failure);
            toast.error(failure, 'Vehicle photo');
        } finally {
            mediaActionLockRef.current = false;
            setActivePhotoAction(null);
            setDeletingKey('');
        }
    }

    // ========================================================
    // SUPPRIMER UNE RESSOURCE DU CATALOGUE OU UN VÉHICULE
    // ========================================================
    //
    // - brand / category / model : suppression du catalogue.
    // - vehicle : suppression d'une voiture de la flotte.
    //
    // Le backend refuse (409) une suppression qui violerait
    // une contrainte de clé étrangère (RESTRICT).

    async function deleteResource(
        resource:
            | 'brand'
            | 'category'
            | 'model'
            | 'vehicle',
        label: string,
        params: {
            id?: string;
            licensePlate?: string;
        },
        options?: {
            force?: boolean;
            cascadeSummary?: string;
        },
    ) {
        const isVehicle = resource === 'vehicle';

        const approved = await confirm({
            title: `Delete ${label}?`,
            message: isVehicle
                ? `Vehicle "${label}" will be removed from the fleet permanently. This action cannot be undone.`
                : options?.force
                    ? `"${label}" is still used by ${
                          options.cascadeSummary ??
                          'related items'
                      }. Deleting it will also permanently remove those linked items. Vehicles with reservations or reviews are protected and will block the deletion. This action cannot be undone.`
                    : `"${label}" will be removed from the collection permanently. This action cannot be undone.`,
            confirmLabel: 'Delete',
            tone: 'danger',
        });

        if (!approved) {
            return;
        }

        setDeletingKey(`${resource}:${label}`);
        setError('');
        setSuccess('');

        const query = new URLSearchParams({ resource });

        if (params.id) {
            query.set('id', params.id);
        }

        if (params.licensePlate) {
            query.set(
                'licensePlate',
                params.licensePlate,
            );
        }

        // Demande la suppression en cascade au serveur.
        if (options?.force && !isVehicle) {
            query.set('force', 'true');
        }

        try {
            const response = await fetch(
                `/api/admin/vehicles?${query.toString()}`,
                {
                    method: 'DELETE',
                },
            );

            if (response.status === 401) {
                router.replace('/login');
                return;
            }

            if (response.status === 403) {
                router.replace('/account');
                return;
            }

            if (!response.ok) {
                throw new Error(await readApiErrorMessage(response, FLEET_UPDATE_ERROR));
            }

            const message = `${label} deleted successfully.`;
            setSuccess(message);
            toast.success(message, 'Catalogue');

            await loadData();
        } catch (caught) {
            const failure =
                caught instanceof Error
                    ? caught.message
                    : 'Unable to delete resource.';
            setError(failure);
            toast.error(failure, 'Catalogue');
        } finally {
            setDeletingKey('');
        }
    }

    // ========================================================
    // LOGOS OFFICIELS DES MARQUES (UPLOAD ET SUPPRESSION)
    // ========================================================

    const [uploadingLogoId, setUploadingLogoId] = useState<string | null>(null);

    const handleBrandLogoUpload = async (row: CatalogRow, file: File) => {
        setUploadingLogoId(row.id);
        try {
            const formData = new FormData();
            formData.append('brandId', row.id);
            formData.append('logo', file);

            const response = await fetch('/api/admin/vehicles/brand-logo', {
                method: 'POST',
                body: formData,
            });

            if (handleAuthResponse(response)) return;

            if (!response.ok) {
                const err = await readApiErrorMessage(response, FLEET_UPDATE_ERROR);
                toast.error(err || 'Unable to upload logo file.', 'Brand Registry');
                return;
            }

            const updatedBrand = (await response.json()) as Brand;
            setData((prev) => ({
                ...prev,
                brands: prev.brands.map((b) =>
                    b.id === row.id ? { ...b, logoUrl: updatedBrand.logoUrl } : b,
                ),
            }));

            toast.success(`Official logo for ${row.name} has been updated.`, 'Brand Registry');
        } catch {
            toast.error('A network error occurred while uploading the logo.', 'Brand Registry');
        } finally {
            setUploadingLogoId(null);
        }
    };

    const handleBrandLogoDelete = async (row: CatalogRow) => {
        const approved = await confirm({
            title: `Remove Logo for ${row.name}`,
            message: `Are you sure you want to remove the official logo for ${row.name}? This brand will be omitted from the Home marquee until a new logo is uploaded.`,
            confirmLabel: 'Remove Logo',
            tone: 'danger',
        });

        if (!approved) {
            return;
        }

        setUploadingLogoId(row.id);
        try {
            const response = await fetch(
                `/api/admin/vehicles/brand-logo?brandId=${encodeURIComponent(row.id)}`,
                {
                    method: 'DELETE',
                },
            );

            if (handleAuthResponse(response)) return;

            if (!response.ok) {
                const err = await readApiErrorMessage(response, FLEET_UPDATE_ERROR);
                toast.error(err || 'Unable to delete logo.', 'Brand Registry');
                return;
            }

            setData((prev) => ({
                ...prev,
                brands: prev.brands.map((b) =>
                    b.id === row.id ? { ...b, logoUrl: null } : b,
                ),
            }));

            toast.success(`Official logo for ${row.name} was removed.`, 'Brand Registry');
        } catch {
            toast.error('A network error occurred while removing the logo.', 'Brand Registry');
        } finally {
            setUploadingLogoId(null);
        }
    };

    // ========================================================
    // INTERFACE
    // ========================================================

    // Classe d'une section selon l'onglet actif : les sections
    // des autres onglets sont masquées (display: none).
    function tabClass(
        tab: 'fleet' | 'media' | 'catalog' | 'forms',
    ) {
        return `${styles.section} ${
            activeTab === tab ? '' : styles.tabHidden
        }`;
    }

    return (
        <main className={styles.page}>
            <SearchParamsSync onQueryChange={handleQueryChange} />

            <div className={styles.container}>

                {/* ================================================= */}
                {/* UNIFIED LUXURY HEADER                             */}
                {/* ================================================= */}

                <header className={styles.fleetHeader}>
                    <div className={styles.fleetHeaderTopRow}>
                        <div className={styles.fleetHeaderLeft}>
                            <p className={styles.eyebrow}>
                                <Link href="/admin">Dashboard</Link> · Fleet Operations
                            </p>

                            <div className={styles.fleetHeaderTitleBlock}>
                                <h1 className={styles.fleetHeaderTitle}>
                                    Fleet
                                </h1>
                            </div>
                        </div>

                        <div className={styles.fleetHeaderRight}>
                            {activeTab !== 'catalog' && (
                                <button
                                    type="button"
                                    className={styles.headerActionSecondary}
                                    onClick={handleExportFleetCsv}
                                    disabled={loading || sortedFilteredFleet.length === 0}
                                    title="Export filtered fleet inventory to CSV"
                                >
                                    <Download size={14} />
                                    Export CSV
                                </button>
                            )}

                            <button
                                type="button"
                                className={styles.headerActionSecondary}
                                onClick={() => void loadData()}
                                disabled={loading || refreshing}
                                title="Refresh fleet database"
                            >
                                <RotateCw size={14} className={refreshing ? 'animate-spin' : ''} />
                                {refreshing ? 'Syncing…' : 'Refresh'}
                            </button>

                            <button
                                type="button"
                                className={styles.fleetBtnAdd}
                                onClick={async () => {
                                    if (!(await ensureVerified({ actionLabel: 'Create new fleet vehicle' }))) return;
                                    setCatalogManageVehicleId(null);
                                    setFormsMode('create');
                                    setActiveTab('forms');
                                    setTimeout(() => {
                                        const formEl = document.querySelector(`.${styles.formsSectionCard}`);
                                        formEl?.scrollIntoView({ behavior: 'smooth' });
                                    }, 100);
                                }}
                            >
                                <Plus size={16} />
                                New Vehicle
                            </button>
                        </div>
                    </div>
                </header>

                {/* ================================================= */}
                {/* MESSAGES                                         */}
                {/* ================================================= */}

                {error && data.vehicles.length === 0 && !loading && (
                    <div style={{ marginTop: 18 }}>
                        <AppErrorState
                            title="Could not load fleet inventory"
                            message={error}
                            onRetry={() => {
                                setError('');
                                setLoading(true);
                                void loadData();
                            }}
                            retrying={refreshing}
                        />
                    </div>
                )}

                {fleetOpsError && (
                    <div className={styles.error} role="status">
                        {fleetOpsError}
                    </div>
                )}

                {error && (data.vehicles.length > 0 || loading) && (
                    <div className={styles.error} role="alert">
                        {error}
                    </div>
                )}

                {success && (
                    <div className={styles.success} role="status">
                        {success}
                    </div>
                )}

                {deepLinkNotice && (
                    <div className="luxDeepLinkBanner" role="status">
                        <span>{deepLinkNotice}</span>
                        <button
                            type="button"
                            className="luxDeepLinkResetBtn"
                            onClick={() => {
                                setDeepLinkNotice(null);
                                replaceQueryParams({ vehicleId: null, action: null }, 'replace');
                            }}
                        >
                            Clear deep link
                        </button>
                    </div>
                )}

                {/* ================================================= */}
                {/* NAVIGATION TABS                                  */}
                {/* ================================================= */}

                <nav className={styles.tabs} aria-label="Fleet management">
                    <button
                        type="button"
                        className={activeTab === 'fleet' ? styles.tabActive : undefined}
                        aria-current={activeTab === 'fleet' ? 'page' : undefined}
                        onClick={() => {
                            setCatalogManageVehicleId(null);
                            setActiveTab('fleet');
                        }}
                    >
                        <Car size={15} />
                        Fleet
                        <span>{data.vehicles.length}</span>
                    </button>

                    <button
                        type="button"
                        className={activeTab === 'media' ? styles.tabActive : undefined}
                        aria-current={activeTab === 'media' ? 'page' : undefined}
                        onClick={() => {
                            setCatalogManageVehicleId(null);
                            setActiveTab('media');
                        }}
                    >
                        <Camera size={15} />
                        Media
                        {mediaDamStats.missingVehicles > 0 ? (
                            <span title={`${mediaDamStats.missingVehicles} vehicles missing cover photo`}>
                                {mediaDamStats.totalPhotos}
                            </span>
                        ) : (
                            <span>{mediaDamStats.totalPhotos}</span>
                        )}
                    </button>

                    <button
                        type="button"
                        className={activeTab === 'catalog' ? styles.tabActive : undefined}
                        aria-current={activeTab === 'catalog' ? 'page' : undefined}
                        onClick={() => setActiveTab('catalog')}
                    >
                        <Eye size={15} />
                        Public Catalogue
                        <span>{activeVehiclesCount}</span>
                    </button>

                    <button
                        type="button"
                        className={activeTab === 'forms' ? styles.tabActive : undefined}
                        aria-current={activeTab === 'forms' ? 'page' : undefined}
                        onClick={async () => {
                            if (!(await ensureVerified({ actionLabel: 'Open fleet creation & edit forms' }))) return;
                            setCatalogManageVehicleId(null);
                            setActiveTab('forms');
                        }}
                    >
                        <Edit3 size={15} />
                        Forms &amp; Taxonomy
                        <span>{data.models.length}</span>
                    </button>
                </nav>

                {/* ================================================= */}
                {/* FLEET SECTION (LIST + GALLERY)                   */}
                {/* ================================================= */}

                <section className={tabClass('fleet')}>
                    <div className={styles.fleetKpiGrid} aria-label="Fleet inventory summary" style={{ marginBottom: 18 }}>
                        <button
                            type="button"
                            className={`${styles.fleetKpiCard} ${fleetStatus === 'all' ? styles.fleetKpiCardSelected : ''}`}
                            onClick={() => {
                                setFleetStatus('all');
                                setFleetPage(1);
                                setActiveTab('fleet');
                            }}
                        >
                            <div className={styles.fleetKpiTop}>
                                <span className={styles.fleetKpiLabel}>Total Vehicles</span>
                                <span className={styles.fleetKpiIcon}><Car size={15} /></span>
                            </div>
                            <strong className={styles.fleetKpiValue}>{data.vehicles.length}</strong>
                        </button>

                        <button
                            type="button"
                            className={`${styles.fleetKpiCard} ${styles.fleetKpiCardActive} ${fleetStatus === 'active' ? styles.fleetKpiCardSelected : ''}`}
                            onClick={() => {
                                setFleetStatus('active');
                                setFleetPage(1);
                                setActiveTab('fleet');
                            }}
                        >
                            <div className={styles.fleetKpiTop}>
                                <span className={styles.fleetKpiLabel}>Active</span>
                                <span className={`${styles.fleetKpiIcon} ${styles.fleetKpiIconActive}`}><CheckCircle2 size={15} /></span>
                            </div>
                            <strong className={styles.fleetKpiValue}>{activeVehiclesCount}</strong>
                        </button>

                        <button
                            type="button"
                            className={`${styles.fleetKpiCard} ${styles.fleetKpiCardMaintenance} ${fleetStatus === 'maintenance' ? styles.fleetKpiCardSelected : ''}`}
                            onClick={() => {
                                setFleetStatus('maintenance');
                                setFleetPage(1);
                                setActiveTab('fleet');
                            }}
                        >
                            <div className={styles.fleetKpiTop}>
                                <span className={styles.fleetKpiLabel}>Maintenance</span>
                                <span className={`${styles.fleetKpiIcon} ${styles.fleetKpiIconMaintenance}`}><Wrench size={15} /></span>
                            </div>
                            <strong className={styles.fleetKpiValue}>{maintenanceVehiclesCount}</strong>
                        </button>

                        <button
                            type="button"
                            className={`${styles.fleetKpiCard} ${styles.fleetKpiCardInactive} ${fleetStatus === 'inactive' ? styles.fleetKpiCardSelected : ''}`}
                            onClick={() => {
                                setFleetStatus('inactive');
                                setFleetPage(1);
                                setActiveTab('fleet');
                            }}
                        >
                            <div className={styles.fleetKpiTop}>
                                <span className={styles.fleetKpiLabel}>Inactive</span>
                                <span className={`${styles.fleetKpiIcon} ${styles.fleetKpiIconInactive}`}><PauseCircle size={15} /></span>
                            </div>
                            <strong className={styles.fleetKpiValue}>{inactiveVehiclesCount}</strong>
                        </button>

                        <button
                            type="button"
                            className={`${styles.fleetKpiCard} ${styles.fleetKpiCardRetired} ${fleetStatus === 'retired' ? styles.fleetKpiCardSelected : ''}`}
                            onClick={() => {
                                setFleetStatus('retired');
                                setFleetPage(1);
                                setActiveTab('fleet');
                            }}
                        >
                            <div className={styles.fleetKpiTop}>
                                <span className={styles.fleetKpiLabel}>Retired</span>
                                <span className={`${styles.fleetKpiIcon} ${styles.fleetKpiIconRetired}`}><Archive size={15} /></span>
                            </div>
                            <strong className={styles.fleetKpiValue}>{retiredVehiclesCount}</strong>
                        </button>
                    </div>

                    {loading ? (
                        <div className={styles.loadingStack} aria-label="Loading fleet collection">
                            <AppSkeleton height="64px" />
                            <AppSkeleton height="64px" />
                            <AppSkeleton height="64px" />
                            <AppSkeleton height="64px" />
                        </div>
                    ) : (
                        <>
                            {/* Toolbar compact : Row 1 Recherche | Row 2 Filtres & Affichage */}
                            <div className={styles.fleetToolbar}>
                                <div className={styles.fleetSearchRow}>
                                    <div className={styles.fleetSearchBox}>
                                        <Search className={styles.fleetSearchIcon} />
                                        <input
                                            id="fleet-search"
                                            type="search"
                                            className={styles.fleetSearchInput}
                                            placeholder="Search brand, model, plate or VIN..."
                                            aria-label="Search fleet vehicles by brand, model, plate or VIN"
                                            value={fleetSearch}
                                            onChange={(e) => {
                                                setFleetSearch(e.target.value);
                                                setFleetPage(1);
                                            }}
                                        />
                                        {fleetSearch && (
                                            <button
                                                type="button"
                                                className={styles.fleetSearchClear}
                                                onClick={() => {
                                                    setFleetSearch('');
                                                    setFleetPage(1);
                                                }}
                                                aria-label="Clear search"
                                            >
                                                <X size={14} />
                                            </button>
                                        )}
                                    </div>

                                    <button
                                        type="button"
                                        className={styles.fleetMobileFilterToggle}
                                        aria-expanded={mobileFiltersOpen}
                                        onClick={() => setMobileFiltersOpen((prev) => !prev)}
                                    >
                                        <Filter size={14} />
                                        Filters
                                        {hasFleetFilters ? (
                                            <span className={styles.fleetMobileFilterBadge}>Active</span>
                                        ) : null}
                                        {mobileFiltersOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                    </button>
                                </div>

                                <div
                                    className={`${styles.fleetFilterRow} ${
                                        mobileFiltersOpen ? styles.fleetFilterRowOpen : ''
                                    }`}
                                >
                                    <AdminSelect
                                        id="fleet-brand"
                                        className={styles.fleetFilterControl}
                                        triggerSize="toolbar"
                                        ariaLabel="Filter by brand"
                                        value={fleetBrand}
                                        onChange={(val) => {
                                            setFleetBrand(val);
                                            setFleetPage(1);
                                        }}
                                        options={[
                                            { value: 'all', label: `All brands (${data.brands.length})` },
                                            ...data.brands.map((b) => ({
                                                value: b.name,
                                                label: b.name,
                                                brandLogoUrl: b.logoUrl ?? null,
                                                brandName: b.name,
                                            })),
                                        ]}
                                    />

                                    <AdminSelect
                                        id="fleet-category"
                                        className={styles.fleetFilterControl}
                                        triggerSize="toolbar"
                                        ariaLabel="Filter by category"
                                        value={fleetCategory}
                                        onChange={(val) => {
                                            setFleetCategory(val);
                                            setFleetPage(1);
                                        }}
                                        options={[
                                            { value: 'all', label: `All categories (${data.categories.length})` },
                                            ...data.categories.map((c) => ({ value: c.name, label: c.name })),
                                        ]}
                                    />

                                    <AdminSelect
                                        id="fleet-status"
                                        className={styles.fleetFilterControl}
                                        triggerSize="toolbar"
                                        ariaLabel="Filter by status"
                                        value={fleetStatus}
                                        onChange={(val) => {
                                            setFleetStatus(val);
                                            setFleetPage(1);
                                        }}
                                        options={[
                                            { value: 'all', label: 'All statuses' },
                                            ...fleetStatuses.map((s) => ({ value: s, label: s.toUpperCase() })),
                                            { value: 'active_rental', label: 'ON ACTIVE RENTAL' },
                                            { value: 'missing_photos', label: 'MISSING PHOTOS' },
                                        ]}
                                    />

                                    <AdminSelect
                                        id="fleet-sort"
                                        className={styles.fleetFilterControl}
                                        triggerSize="toolbar"
                                        ariaLabel="Sort fleet"
                                        value={fleetSort}
                                        onChange={(val) => {
                                            setFleetSort(val as 'default' | 'price-asc' | 'price-desc' | 'year-desc' | 'year-asc' | 'name-asc' | 'mileage-asc');
                                            setFleetPage(1);
                                        }}
                                        options={[
                                            { value: 'default', label: 'Sort: Default Order' },
                                            { value: 'price-asc', label: 'Price: Low to High' },
                                            { value: 'price-desc', label: 'Price: High to Low' },
                                            { value: 'year-desc', label: 'Year: Newest First' },
                                            { value: 'year-asc', label: 'Year: Oldest First' },
                                            { value: 'name-asc', label: 'Brand & Model (A-Z)' },
                                            { value: 'mileage-asc', label: 'Mileage: Lowest First' },
                                        ]}
                                    />

                                    {/* Segmented Control List / Gallery */}
                                    <div className={styles.fleetViewSwitcher} role="group" aria-label="Display mode">
                                        <button
                                            type="button"
                                            className={`${styles.fleetViewBtn} ${viewMode === 'list' ? styles.fleetViewBtnActive : ''}`}
                                            onClick={() => setViewMode('list')}
                                            aria-pressed={viewMode === 'list'}
                                            title="Table List View"
                                        >
                                            <List size={15} />
                                            List
                                        </button>
                                        <button
                                            type="button"
                                            className={`${styles.fleetViewBtn} ${viewMode === 'gallery' ? styles.fleetViewBtnActive : ''}`}
                                            onClick={() => setViewMode('gallery')}
                                            aria-pressed={viewMode === 'gallery'}
                                            title="Luxury Showroom Gallery"
                                        >
                                            <LayoutGrid size={15} />
                                            Gallery
                                        </button>
                                    </div>
                                </div>

                                <div className={styles.fleetToolbarMeta}>
                                    <span className={styles.fleetCountText}>
                                        Showing <strong>{sortedFilteredFleet.length}</strong> of {data.vehicles.length} vehicles
                                    </span>

                                    {hasFleetFilters && (
                                        <button
                                            type="button"
                                            className={styles.fleetClearBtn}
                                            onClick={resetFleetFilters}
                                        >
                                            <X size={12} />
                                            Clear all filters
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Résultat vide */}
                            {sortedFilteredFleet.length === 0 ? (
                                <div className={styles.fleetEmpty}>
                                    <p>No vehicles match your search and filter criteria.</p>
                                    <button
                                        type="button"
                                        className={styles.fleetClearBtn}
                                        onClick={resetFleetFilters}
                                    >
                                        Clear all filters
                                    </button>
                                </div>
                            ) : viewMode === 'list' ? (
                                /* ========================================== */
                                /* MODE A — COMPACT LIST                      */
                                /* ========================================== */
                                <div className={styles.fleetTableCard}>
                                    <div className={styles.fleetTableWrapper}>
                                        <table className={styles.fleetTable}>
                                             <colgroup>
                                                 <col className={styles.fleetColVehicle} />
                                                 <col className={styles.fleetColIdent} />
                                                 <col className={styles.fleetColSpecs} />
                                                 <col className={styles.fleetColMileage} />
                                                 <col className={styles.fleetColStatus} />
                                                 <col className={styles.fleetColPricing} />
                                                 <col className={styles.fleetColActions} />
                                             </colgroup>
                                             <thead>
                                                 <tr>
                                                     <th className={styles.fleetTh}>Vehicle</th>
                                                     <th className={styles.fleetTh}>Identification</th>
                                                     <th className={styles.fleetTh}>Specifications</th>
                                                     <th className={styles.fleetTh}>Mileage</th>
                                                     <th className={styles.fleetTh}>Status</th>
                                                     <th className={styles.fleetTh}>Pricing</th>
                                                     <th className={`${styles.fleetTh} ${styles.fleetThActions}`}>Actions</th>
                                                 </tr>
                                             </thead>
                                             <tbody>
                                                 {pagedFleet.items.map((vehicle) => {
                                                     const brand = brandsById.get(vehicle.model.brandId);
                                                     const category = categoriesById.get(vehicle.model.categoryId);
                                                     const brandName = brand?.name ?? 'Luxury';
                                                     const brandLogoUrl = brand?.logoUrl ?? null;
                                                     const categoryName = category?.name ?? 'Supercar';
                                                     const primaryImage = primaryImageOf(vehicle);
                                                     const ops = fleetOpsByVehicleId.get(vehicle.id);

                                                     return (
                                                         <tr
                                                             key={vehicle.id}
                                                             data-vehicle-id={vehicle.id}
                                                             className={styles.fleetRow}
                                                         >
                                                             <td className={styles.fleetTdVehicleCell}>
                                                                 <div className={styles.fleetTdVehicle}>
                                                                     <VehicleThumbnail
                                                                         imageUrl={primaryImage?.storagePath ?? null}
                                                                         alt={primaryImage?.altText ?? `${brandName} ${vehicle.model.name}`}
                                                                         variant="table"
                                                                         size="md"
                                                                         className={styles.fleetTableThumbBox}
                                                                     />
                                                                     <div className={styles.fleetVehicleMeta}>
                                                                         <div className={styles.fleetVehicleIdentityRow}>
                                                                             <VehicleBrandLogo
                                                                                 brandName={brandName}
                                                                                 logoUrl={brandLogoUrl}
                                                                                 size="sm"
                                                                                 labelMode="badge-only"
                                                                             />
                                                                             <button
                                                                                 type="button"
                                                                                 className={`${styles.fleetVehicleTitle} ${styles.fleetTitleBtn}`}
                                                                                 onClick={() => openVehicleDrawer(vehicle)}
                                                                                 title={`${brandName} ${vehicle.model.name}`}
                                                                             >
                                                                                 {brandName} {vehicle.model.name}
                                                                             </button>
                                                                         </div>
                                                                         <span className={styles.fleetVehicleSubtitle}>
                                                                             <span>{vehicle.manufactureYear}</span>
                                                                             <span>•</span>
                                                                             <span>{categoryName}</span>
                                                                         </span>
                                                                     </div>
                                                                 </div>
                                                             </td>

                                                            <td data-label="Identification">
                                                                <span className={styles.fleetPlateBadge}>
                                                                    {vehicle.licensePlate}
                                                                </span>
                                                                <span className={styles.fleetVinCode} title={vehicle.vin}>
                                                                    {vehicle.vin}
                                                                </span>
                                                            </td>

                                                            <td data-label="Specifications">
                                                                <div className={styles.fleetSpecsList}>
                                                                    <span className={styles.fleetSpecChip} title="Transmission">
                                                                        {formatFleetSpecLabel(vehicle.transmission)}
                                                                    </span>
                                                                    <span className={styles.fleetSpecChip} title="Fuel Type">
                                                                        {formatFleetSpecLabel(vehicle.fuelType)}
                                                                    </span>
                                                                    {vehicle.powerHp ? (
                                                                        <span className={styles.fleetSpecChip} title="Power">
                                                                            {vehicle.powerHp} hp
                                                                        </span>
                                                                    ) : null}
                                                                    <span className={styles.fleetSpecChip} title="Seats">
                                                                        {vehicle.seats} seats
                                                                    </span>
                                                                </div>
                                                            </td>

                                                            <td data-label="Mileage">
                                                                <span className={styles.fleetMileage}>
                                                                    {formatAdminNumber(vehicle.mileageKm)} km
                                                                </span>
                                                            </td>

                                                            <td data-label="Status">
                                                                <button
                                                                    type="button"
                                                                    className={`${styles.fleetStatusPill} ${statusPillClass(vehicle.status)}`}
                                                                    disabled={actionLoading}
                                                                    aria-pressed={vehicle.status === 'active'}
                                                                    title={
                                                                        vehicle.status === 'maintenance'
                                                                            ? 'In Maintenance — click to open maintenance controls'
                                                                            : vehicle.status === 'active'
                                                                                ? 'Active — click to hide from customers'
                                                                                : 'Hidden from customers — click to activate'
                                                                    }
                                                                    onClick={() => void toggleVehicleStatus(vehicle)}
                                                                >
                                                                    <span className={styles.fleetStatusDot} />
                                                                    {vehicle.status}
                                                                </button>
                                                                {(ops?.hasActiveRental || ops?.hasActiveManualMaintenance) && (
                                                                    <div className={styles.fleetOpsPillsRow}>
                                                                        {ops.hasActiveRental && (
                                                                            <span className={styles.fleetOpsBadgeRental}>
                                                                                On Active Rental
                                                                            </span>
                                                                        )}
                                                                        {ops.hasActiveManualMaintenance && !ops.hasActiveRental && (
                                                                            <span className={styles.fleetOpsBadgeBlocked}>
                                                                                Blocked
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </td>

                                                            <td data-label="Pricing">
                                                                <div className={styles.fleetPriceMain}>
                                                                    €{formatAmount(vehicle.dailyPrice)}
                                                                    <span> / d</span>
                                                                </div>
                                                                <span className={styles.fleetPriceDeposit}>
                                                                    Dep: €{formatAmount(vehicle.securityDeposit)}
                                                                </span>
                                                            </td>

                                                            <td className={styles.fleetTdActions}>
                                                                <button
                                                                    type="button"
                                                                    className={styles.fleetBtnDetails}
                                                                    onClick={() => openVehicleDrawer(vehicle)}
                                                                >
                                                                    <Eye size={14} />
                                                                    View Details
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            ) : (
                                /* ========================================== */
                                /* MODE B — PREMIUM GALLERY                   */
                                /* ========================================== */
                                 <div className={styles.fleetGalleryGrid}>
                                     {pagedFleet.items.map((vehicle) => {
                                         const brand = brandsById.get(vehicle.model.brandId);
                                         const category = categoriesById.get(vehicle.model.categoryId);
                                         const brandName = brand?.name ?? 'Luxury';
                                         const brandLogoUrl = brand?.logoUrl ?? null;
                                         const categoryName = category?.name ?? 'Supercar';
                                         const primaryImage = primaryImageOf(vehicle);
                                         const ops = fleetOpsByVehicleId.get(vehicle.id);

                                         return (
                                             <article
                                                 key={vehicle.id}
                                                 data-vehicle-id={vehicle.id}
                                                 className={styles.fleetGalleryCard}
                                             >
                                                 <div
                                                     className={styles.fleetGalleryMediaWrap}
                                                     role="button"
                                                     tabIndex={0}
                                                     aria-label={`Inspect ${brandName} ${vehicle.model.name} (${vehicle.licensePlate})`}
                                                     onClick={() => openVehicleDrawer(vehicle)}
                                                     onKeyDown={(e) => {
                                                         if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                                                             e.preventDefault();
                                                             openVehicleDrawer(vehicle);
                                                         }
                                                     }}
                                                 >
                                                     <VehicleThumbnail
                                                         imageUrl={primaryImage?.storagePath ?? null}
                                                         alt={primaryImage?.altText ?? `${brandName} ${vehicle.model.name}`}
                                                         variant="card"
                                                         overlay={
                                                             <div className={styles.fleetGalleryBadges}>
                                                                 <button
                                                                     type="button"
                                                                     className={`${styles.fleetStatusPill} ${statusPillClass(vehicle.status)}`}
                                                                     disabled={actionLoading}
                                                                     aria-pressed={vehicle.status === 'active'}
                                                                     title={
                                                                         vehicle.status === 'maintenance'
                                                                             ? 'In Maintenance — click to open maintenance controls'
                                                                             : vehicle.status === 'active'
                                                                                 ? 'Active — click to hide from customers'
                                                                                 : 'Hidden — click to activate'
                                                                     }
                                                                     onClick={(e) => {
                                                                         e.stopPropagation();
                                                                         void toggleVehicleStatus(vehicle);
                                                                     }}
                                                                 >
                                                                     <span className={styles.fleetStatusDot} />
                                                                     {vehicle.status}
                                                                 </button>
                                                                 {ops?.hasActiveRental && (
                                                                     <span className={styles.fleetOpsBadgeRental}>
                                                                         On Active Rental
                                                                     </span>
                                                                 )}
                                                                 {ops?.hasActiveManualMaintenance && !ops.hasActiveRental && (
                                                                     <span className={styles.fleetOpsBadgeBlocked}>
                                                                         Blocked
                                                                     </span>
                                                                 )}

                                                                 <span className={styles.fleetGalleryYearBadge}>
                                                                     {vehicle.manufactureYear}
                                                                 </span>
                                                             </div>
                                                         }
                                                     />
                                                 </div>

                                                 <div className={styles.fleetGalleryBody}>
                                                     <div className={styles.fleetGalleryIdentityHeader}>
                                                         <VehicleBrandLogo
                                                             brandName={brandName}
                                                             logoUrl={brandLogoUrl}
                                                             size="md"
                                                             labelMode="badge-only"
                                                         />
                                                         <div className={styles.fleetGalleryHeader}>
                                                             <span className={styles.fleetGallerySubtitle}>
                                                                 {brandName} · {categoryName} · {vehicle.manufactureYear}
                                                             </span>
                                                             <button
                                                                 type="button"
                                                                 className={`${styles.fleetGalleryTitle} ${styles.fleetTitleBtn}`}
                                                                 onClick={() => openVehicleDrawer(vehicle)}
                                                                 title="View vehicle details"
                                                             >
                                                                 {brandName} {vehicle.model.name}
                                                             </button>
                                                         </div>
                                                     </div>

                                                    <div className={styles.fleetGalleryPlateRow}>
                                                        <span className={styles.fleetPlateBadge}>
                                                            {vehicle.licensePlate}
                                                        </span>
                                                        <span className={styles.fleetVinCode} title={vehicle.vin}>
                                                            {vehicle.vin}
                                                        </span>
                                                    </div>

                                                    <div className={styles.fleetGallerySpecsRow}>
                                                        <span className={styles.fleetSpecChip}>
                                                            {vehicle.transmission === 'automatic' ? 'Auto' : vehicle.transmission}
                                                        </span>
                                                        <span className={styles.fleetSpecChip}>
                                                            {vehicle.fuelType}
                                                        </span>
                                                        {vehicle.powerHp ? (
                                                            <span className={styles.fleetSpecChip}>
                                                                {vehicle.powerHp} hp
                                                            </span>
                                                        ) : null}
                                                        <span className={styles.fleetSpecChip}>
                                                            {vehicle.seats} seats
                                                        </span>
                                                    </div>

                                                    <div className={styles.fleetGalleryFooter}>
                                                        <div className={styles.fleetGalleryPrice}>
                                                            <strong>€{formatAmount(vehicle.dailyPrice)}</strong>
                                                            <span>per day</span>
                                                        </div>

                                                        <button
                                                            type="button"
                                                            className={styles.fleetGalleryBtn}
                                                            onClick={() => openVehicleDrawer(vehicle)}
                                                        >
                                                            <Eye size={13} />
                                                            Manage Details →
                                                        </button>
                                                    </div>
                                                </div>
                                            </article>
                                        );
                                    })}
                                </div>
                            )}
                            <AppPagination
                                page={pagedFleet.page}
                                totalPages={pagedFleet.totalPages}
                                totalItems={pagedFleet.totalItems}
                                startIndex={pagedFleet.startIndex}
                                endIndex={pagedFleet.endIndex}
                                itemLabel="vehicles"
                                ariaLabel="Fleet vehicles pagination"
                                onPageChange={setFleetPage}
                            />
                        </>
                    )}</section>

                {/* ================================================= */}
                {/* PHOTOS DES VÉHICULES                             */}
                {/* ================================================= */}

                <section
                    className={`${tabClass('media')} ${styles.mediaTab}`}
                >

                    <div className={styles.mediaHeader}>
                        <div className={styles.sectionHeader}>
                            <h2>
                                Media
                            </h2>
                        </div>
                    </div>

                    <p className={styles.photoHint}>
                        Manage high-definition cover photographs and supplementary editorial galleries.
                        Supported formats: JPEG, PNG and WebP (8 MB maximum).
                    </p>

                    {/* DAM Statistics Banner */}
                    <div className={styles.mediaStatsBanner}>
                        <div className={styles.mediaStatCard}>
                            <span className={styles.mediaStatLabel}>Total Media Assets</span>
                            <span className={styles.mediaStatValue}>{mediaDamStats.totalPhotos} Photos</span>
                        </div>
                        <div className={styles.mediaStatCard}>
                            <span className={styles.mediaStatLabel}>Covered Fleet</span>
                            <span className={styles.mediaStatValue}>
                                {mediaDamStats.coveredVehicles} / {mediaDamStats.totalVehicles}
                            </span>
                        </div>
                        <div className={styles.mediaStatCard}>
                            <span className={styles.mediaStatLabel}>Missing Cover</span>
                            <span className={styles.mediaStatValue}>
                                {mediaDamStats.missingVehicles} Vehicles
                            </span>
                        </div>
                        <div className={styles.mediaStatCard}>
                            <span className={styles.mediaStatLabel}>Coverage Rate</span>
                            <span className={styles.mediaStatValue} style={{ color: 'var(--gold-text)' }}>
                                {mediaDamStats.coverageRate}%
                            </span>
                        </div>
                    </div>

                    {data.vehicles.length === 0 ? (
                        <div className={styles.fleetEmpty}>
                            <p>
                                No vehicles to illustrate yet.
                            </p>
                        </div>
                    ) : (
                        <div className={styles.mediaStudio}>

                            {/* ---------------------------------- */}
                            {/* COLLECTION DE VÉHICULES            */}
                            {/* ---------------------------------- */}

                            <aside
                                className={styles.mediaCollection}
                                aria-label="Vehicle collection"
                            >
                                <div
                                    className={
                                        styles.mediaCollectionHead
                                    }
                                >
                                    <div
                                        className={
                                            styles.mediaSearchRow
                                        }
                                    >
                                        <div className={styles.field}>
                                            <label htmlFor="media-search">
                                                Search
                                            </label>

                                            <input
                                                id="media-search"
                                                type="search"
                                                placeholder="Brand, model, plate or VIN..."
                                                value={mediaSearch}
                                                onChange={(event) =>
                                                    setMediaSearch(
                                                        event.target.value,
                                                    )
                                                }
                                            />
                                        </div>

                                        <div className={styles.field}>
                                            <label htmlFor="media-scope">
                                                Media
                                            </label>

                                            <AdminSelect
                                                id="media-scope"
                                                ariaLabel="Filter media scope"
                                                value={mediaScope}
                                                onChange={(val) => setMediaScope(val as 'all' | 'with' | 'without')}
                                                options={[
                                                    { value: 'all', label: 'All vehicles' },
                                                    { value: 'with', label: 'With photo' },
                                                    { value: 'without', label: 'Without photo' },
                                                ]}
                                            />
                                        </div>
                                    </div>

                                    <div
                                        className={
                                            styles.mediaCollectionMeta
                                        }
                                    >
                                        <span>
                                            Showing{' '}
                                            {filteredMedia.length} of{' '}
                                            {data.vehicles.length}{' '}
                                            vehicles
                                        </span>

                                        {hasMediaFilters && (
                                            <button
                                                type="button"
                                                onClick={resetMediaFilters}
                                            >
                                                Clear filters
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {filteredMedia.length === 0 ? (
                                    <div
                                        className={styles.mediaListEmpty}
                                    >
                                        <p>
                                            No vehicles match your
                                            search.
                                        </p>

                                        <button
                                            type="button"
                                            onClick={resetMediaFilters}
                                        >
                                            Clear filters
                                        </button>
                                    </div>
                                ) : (
                                    <div className={styles.mediaListWrap}>
                                        <ul className={styles.mediaList}>
                                            {filteredMedia.map(
                                                (vehicle) => {
                                                    const brand =
                                                        brandsById.get(
                                                            vehicle.model
                                                                .brandId,
                                                        );

                                                    const brandName =
                                                        brand?.name ??
                                                        'Luxury';

                                                    const photo =
                                                        primaryImageOf(
                                                            vehicle,
                                                        );

                                                    const imageCount =
                                                        imageCountOf(
                                                            vehicle,
                                                        );

                                                    const isSelected =
                                                        selectedMediaVehicle?.id ===
                                                        vehicle.id;

                                                    return (
                                                        <li
                                                            key={
                                                                vehicle.id
                                                            }
                                                        >
                                                            <button
                                                                type="button"
                                                                className={
                                                                    isSelected
                                                                        ? styles.mediaItemActive
                                                                        : styles.mediaItem
                                                                }
                                                                aria-current={
                                                                    isSelected
                                                                        ? 'true'
                                                                        : undefined
                                                                }
                                                                onClick={() => {
                                                                    setGalleryFile(null);
                                                                    setSelectedMediaVehicleId(
                                                                        vehicle.id,
                                                                    );
                                                                }}
                                                            >
                                                                <span
                                                                    className={
                                                                        styles.mediaItemThumb
                                                                    }
                                                                >
                                                                    <VehicleThumbnail
                                                                        imageUrl={photo?.storagePath ?? null}
                                                                        alt={`${brandName} ${vehicle.model.name}`}
                                                                        variant="compact"
                                                                        size="sm"
                                                                        showUnavailableText={false}
                                                                    />
                                                                </span>

                                                                <span
                                                                    className={
                                                                        styles.mediaItemBody
                                                                    }
                                                                >
                                                                    <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                                                        <VehicleBrandLogo
                                                                            brandName={brandName}
                                                                            logoUrl={brand?.logoUrl ?? null}
                                                                            size="xs"
                                                                            labelMode="badge-only"
                                                                        />
                                                                        <span>
                                                                            {brandName} {vehicle.model.name}
                                                                        </span>
                                                                    </strong>

                                                                    <small>
                                                                        {
                                                                            vehicle.manufactureYear
                                                                        }
                                                                        {' · '}
                                                                        {
                                                                            vehicle.licensePlate
                                                                        }
                                                                    </small>
                                                                </span>

                                                                <span
                                                                    className={
                                                                        styles.mediaItemIndicator
                                                                    }
                                                                    title={pluralize(imageCount, 'photo')}
                                                                >
                                                                    {imageCount > 0 ? (
                                                                        <span className={styles.mediaCoveredBadge}>
                                                                            <Check size={10} /> Covered
                                                                        </span>
                                                                    ) : (
                                                                        <span className={styles.mediaMissingBadge}>
                                                                            <AlertCircle size={10} /> No Cover
                                                                        </span>
                                                                    )}

                                                                    <span
                                                                        className={
                                                                            styles.mediaItemCount
                                                                        }
                                                                    >
                                                                        {
                                                                            imageCount
                                                                        }
                                                                    </span>
                                                                </span>
                                                            </button>
                                                        </li>
                                                    );
                                                },
                                            )}
                                        </ul>
                                    </div>
                                )}
                            </aside>

                            {/* ---------------------------------- */}
                            {/* ATELIER MÉDIA DU VÉHICULE          */}
                            {/* ---------------------------------- */}

                            <div className={styles.mediaWorkspace}>
                                {selectedMediaVehicle === null ? (
                                    <div className={styles.fleetEmpty}>
                                        <p>
                                            Select a vehicle to
                                            manage its media.
                                        </p>
                                    </div>
                                ) : (
                                    <>
                                        <header
                                            className={styles.workspaceHead}
                                        >
                                            <div
                                                className={
                                                    styles.workspaceIdentity
                                                }
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                    <VehicleBrandLogo
                                                        brandName={selectedMediaBrandName}
                                                        logoUrl={selectedMediaBrand?.logoUrl ?? null}
                                                        size="lg"
                                                        labelMode="badge-only"
                                                    />
                                                    <div>
                                                        <p
                                                            className={
                                                                styles.workspaceEyebrow
                                                            }
                                                        >
                                                            {selectedMediaBrandName}
                                                        </p>

                                                        <h3
                                                            className={
                                                                styles.workspaceTitle
                                                            }
                                                        >
                                                            {selectedMediaModelName}
                                                            <span
                                                                className={
                                                                    styles.workspaceYear
                                                                }
                                                            >
                                                                {selectedMediaYear}
                                                            </span>
                                                        </h3>
                                                    </div>
                                                </div>

                                                <p
                                                    className={
                                                        styles.workspaceMeta
                                                    }
                                                >
                                                    <span
                                                        className={
                                                            styles.workspacePlate
                                                        }
                                                    >
                                                        {
                                                            selectedMediaVehicle.licensePlate
                                                        }
                                                    </span>

                                                    {selectedMediaColor && (
                                                        <span>
                                                            {
                                                                selectedMediaColor
                                                            }
                                                        </span>
                                                    )}
                                                </p>

                                                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                                                    <Link
                                                        href={`/vehicles/${selectedMediaVehicle.id}`}
                                                        target="_blank"
                                                        className={styles.catalogActionLink}
                                                    >
                                                        <ExternalLink size={12} /> Public Page ↗
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        className={styles.catalogActionLink}
                                                        onClick={() => handleOpenEditVehicle(selectedMediaVehicle)}
                                                    >
                                                        <Edit3 size={12} /> Edit Details →
                                                    </button>
                                                </div>
                                            </div>

                                            <span
                                                className={
                                                    selectedMediaCover
                                                        ? styles.workspaceStatusOn
                                                        : styles.workspaceStatusOff
                                                }
                                            >
                                                {selectedMediaCover
                                                    ? 'Cover photo assigned'
                                                    : 'No cover photo'}
                                            </span>
                                        </header>

                                        {/* Cover Stage with Lightbox trigger */}
                                        <div className={styles.previewStageWrap}>
                                            {selectedMediaCover && (
                                                <>
                                                    <span className={styles.previewCoverTag}>PRIMARY COVER PHOTO</span>
                                                    <button
                                                        type="button"
                                                        className={styles.previewExpandBtn}
                                                        onClick={() => {
                                                            const idx = selectedMediaImages.findIndex((img) => img.id === selectedMediaCover.id);
                                                            setLightboxIndex(idx >= 0 ? idx : 0);
                                                        }}
                                                    >
                                                        <Maximize2 size={13} /> Fullscreen Lightbox
                                                    </button>
                                                </>
                                            )}
                                             <figure
                                                 className={styles.previewStage}
                                             >
                                                 <VehicleThumbnail
                                                     imageUrl={selectedMediaCover?.storagePath ?? null}
                                                     alt={
                                                         selectedMediaCover?.altText ??
                                                         `${selectedMediaBrandName} ${selectedMediaModelName}`
                                                     }
                                                     variant="hero"
                                                     priority
                                                     className={styles.previewImage}
                                                 />
                                             </figure>
                                        </div>

                                        <div
                                            className={styles.workspaceChips}
                                        >
                                            <span
                                                className={styles.mediaChip}
                                            >
                                                {pluralize(
                                                    selectedMediaImages.length,
                                                    'photo',
                                                )}
                                            </span>
                                        </div>

                                        {selectedMediaGallery.length > 0 && (
                                            <section
                                                className={
                                                    styles.gallerySection
                                                }
                                                aria-label="Gallery"
                                            >
                                                <div
                                                    className={
                                                        styles.galleryHead
                                                    }
                                                >
                                                    <p className={styles.galleryLabel}>
                                                        {pluralize(selectedMediaGallery.length, 'additional photo')}
                                                    </p>
                                                </div>

                                                <div
                                                    className={
                                                        styles.galleryGrid
                                                    }
                                                >
                                                    {selectedMediaGallery.map(
                                                        (item) => (
                                                            <figure
                                                                key={item.id}
                                                                className={
                                                                    styles.galleryItem
                                                                }
                                                            >
                                                                {!brokenImageSrcs[item.storagePath] ? (
                                                                    <Image
                                                                        src={
                                                                            item.storagePath
                                                                        }
                                                                        alt={
                                                                            item.altText ??
                                                                            'Vehicle media'
                                                                        }
                                                                        width={320}
                                                                        height={240}
                                                                        unoptimized
                                                                        loading="lazy"
                                                                        style={{ cursor: 'pointer', width: '100%', height: 'auto' }}
                                                                        onError={() => markBrokenImage(item.storagePath)}
                                                                        onClick={() => {
                                                                            const idx = selectedMediaImages.findIndex((img) => img.id === item.id);
                                                                            setLightboxIndex(idx >= 0 ? idx : 0);
                                                                        }}
                                                                        title="Click to view full-size in Lightbox"
                                                                    />
                                                                ) : (
                                                                    <div className={styles.previewEmpty} style={{ aspectRatio: '4 / 3', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>
                                                                        Photo unavailable
                                                                    </div>
                                                                )}
                                                                <figcaption className={styles.galleryActions}>
                                                                    <button
                                                                        type="button"
                                                                        className={styles.photoButton}
                                                                        disabled={
                                                                            uploadingKey !== '' ||
                                                                            deletingKey !== '' ||
                                                                            activePhotoAction !== null
                                                                        }
                                                                        onClick={() => void setPrimaryPhoto(item, selectedMediaPlate)}
                                                                    >
                                                                        {activePhotoAction?.kind === 'primary' &&
                                                                        activePhotoAction.photoId === item.id
                                                                            ? 'Setting…'
                                                                            : 'Set as main'}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className={styles.photoButtonDanger}
                                                                        disabled={
                                                                            uploadingKey !== '' ||
                                                                            deletingKey !== '' ||
                                                                            activePhotoAction !== null
                                                                        }
                                                                        onClick={() => void deletePhoto(item, selectedMediaPlate)}
                                                                    >
                                                                        {activePhotoAction?.kind === 'delete' &&
                                                                        activePhotoAction.photoId === item.id
                                                                            ? 'Removing…'
                                                                            : 'Remove'}
                                                                    </button>
                                                                </figcaption>
                                                            </figure>
                                                        ),
                                                    )}
                                                </div>
                                            </section>
                                        )}

                                        {/* Unified Luxury Upload Dropzone */}
                                        <section
                                            className={styles.uploadPanel}
                                            aria-label="Upload Vehicle Media"
                                        >
                                            <div className={styles.uploadHead}>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: 10 }}>
                                                    <div>
                                                        <p className={styles.uploadLabel}>Automotive Asset Upload</p>
                                                        <p className={styles.uploadNote}>Drag & drop or select image · JPEG, PNG or WebP · Max 8 MB</p>
                                                    </div>
                                                    <div className={styles.fleetViewSwitcher}>
                                                        <button
                                                            type="button"
                                                            className={`${styles.fleetViewBtn} ${dropzoneTarget === 'gallery' ? styles.fleetViewBtnActive : ''}`}
                                                            onClick={() => setDropzoneTarget('gallery')}
                                                        >
                                                            Add to Gallery
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className={`${styles.fleetViewBtn} ${dropzoneTarget === 'cover' ? styles.fleetViewBtnActive : ''}`}
                                                            onClick={() => setDropzoneTarget('cover')}
                                                        >
                                                            Replace Cover
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>

                                            <label
                                                htmlFor="luxury-file-input"
                                                className={`${styles.luxuryDropzone} ${isDraggingOver ? styles.luxuryDropzoneActive : ''}`}
                                                onDragOver={(e) => {
                                                    e.preventDefault();
                                                    setIsDraggingOver(true);
                                                }}
                                                onDragLeave={() => setIsDraggingOver(false)}
                                                onDrop={(e) => {
                                                    e.preventDefault();
                                                    setIsDraggingOver(false);
                                                    const file = e.dataTransfer.files?.[0] ?? null;
                                                    handleSelectDropzoneFile(file, dropzoneTarget, selectedMediaPlate);
                                                }}
                                            >
                                                <UploadCloud size={28} className={styles.luxuryDropzoneIcon} />
                                                <p className={styles.luxuryDropzonePrompt}>
                                                    Drop photograph here or click to browse
                                                </p>
                                                <p className={styles.luxuryDropzoneSub}>
                                                    Target: <strong>{dropzoneTarget === 'gallery' ? 'Gallery Addition' : 'Primary Cover Photo'}</strong>
                                                </p>

                                                <input
                                                    id="luxury-file-input"
                                                    className={styles.photoInput}
                                                    type="file"
                                                    accept="image/png,image/jpeg,image/webp"
                                                    style={{ display: 'none' }}
                                                    onChange={(event) => {
                                                        const file = event.target.files?.[0] ?? null;
                                                        handleSelectDropzoneFile(file, dropzoneTarget, selectedMediaPlate);
                                                        event.currentTarget.value = '';
                                                    }}
                                                />
                                            </label>

                                            {/* Preview card of selected file */}
                                            {((dropzoneTarget === 'gallery' && galleryFile) || (dropzoneTarget === 'cover' && selectedMediaFile)) && (
                                                <div className={styles.dropzonePreviewBox}>
                                                    {dropzonePreview?.url &&
                                                        dropzonePreview.file === (dropzoneTarget === 'gallery' ? galleryFile : selectedMediaFile) && (
                                                            <Image
                                                                src={dropzonePreview.url}
                                                                alt="Selected upload preview"
                                                                width={56}
                                                                height={42}
                                                                unoptimized
                                                                className={styles.dropzoneThumbPreview}
                                                            />
                                                        )}
                                                    <div className={styles.dropzonePreviewMeta}>
                                                        <span className={styles.dropzonePreviewName}>
                                                            {dropzoneTarget === 'gallery' ? galleryFile?.name : selectedMediaFile?.name}
                                                        </span>
                                                        <span className={styles.dropzonePreviewSize}>
                                                            {dropzoneTarget === 'gallery'
                                                                ? `${((galleryFile?.size ?? 0) / 1024).toFixed(1)} KB`
                                                                : `${((selectedMediaFile?.size ?? 0) / 1024).toFixed(1)} KB`}
                                                        </span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className={styles.dropzoneClearBtn}
                                                        onClick={() => handleSelectDropzoneFile(null, dropzoneTarget, selectedMediaPlate)}
                                                        title="Cancel file"
                                                        aria-label="Cancel selected file"
                                                    >
                                                        <X size={15} />
                                                    </button>
                                                </div>
                                            )}

                                            <div className={styles.uploadActions} style={{ marginTop: 12 }}>
                                                {dropzoneTarget === 'gallery' ? (
                                                    <button
                                                        type="button"
                                                        className={styles.photoButton}
                                                        disabled={!galleryFile || uploadingKey !== '' || deletingKey !== ''}
                                                        onClick={() => void uploadGalleryPhoto(selectedMediaPlate)}
                                                    >
                                                        {uploadingKey === `${selectedMediaPlate}:gallery` ? 'Uploading photograph…' : 'Upload to Gallery'}
                                                    </button>
                                                ) : (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className={styles.photoButton}
                                                            disabled={!selectedMediaFile || selectedMediaUploading || selectedMediaDeleting}
                                                            onClick={() => void uploadVehicleMedia(selectedMediaPlate)}
                                                        >
                                                            {selectedMediaUploading ? 'Uploading cover…' : 'Upload Cover Photo'}
                                                        </button>
                                                        {selectedMediaCover && (
                                                            <button
                                                                type="button"
                                                                className={styles.photoButtonDanger}
                                                                disabled={
                                                                    selectedMediaUploading ||
                                                                    selectedMediaDeleting ||
                                                                    uploadingKey !== '' ||
                                                                    deletingKey !== '' ||
                                                                    activePhotoAction !== null
                                                                }
                                                                onClick={() => void deletePhoto(selectedMediaCover, selectedMediaPlate)}
                                                            >
                                                                {selectedMediaDeleting ? 'Removing…' : 'Remove Cover Photo'}
                                                            </button>
                                                        )}
                                                    </>
                                                )}
                                            </div>

                                            {(selectedMediaUploading || selectedMediaDeleting) && (
                                                <div className={styles.progress} role="status" aria-live="polite">
                                                    <span className={styles.progressBar} aria-hidden="true" />
                                                    <span className={styles.progressText}>
                                                        {selectedMediaUploading ? 'Uploading photograph…' : 'Removing photograph…'}
                                                    </span>
                                                </div>
                                            )}
                                        </section>
                                    </>
                                )}
                            </div>
                        </div>
                    )}

                </section>

                {/* ================================================= */}
                {/* FULL-SIZE INTERACTIVE LIGHTBOX MODAL              */}
                {/* ================================================= */}
                {lightboxIndex !== null && selectedMediaImages[lightboxIndex] && (
                    <div
                        className={styles.lightboxBackdrop}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Full-size photo viewer"
                        onClick={() => setLightboxIndex(null)}
                    >
                        <div className={styles.lightboxHeader} onClick={(e) => e.stopPropagation()}>
                            <div className={styles.lightboxTitleGroup}>
                                <span className={styles.lightboxCounter}>
                                    Photo {lightboxIndex + 1} of {selectedMediaImages.length}
                                </span>
                                <h3 className={styles.lightboxVehicleTitle}>
                                    {selectedMediaBrandName} {selectedMediaModelName} ({selectedMediaVehicle?.licensePlate})
                                </h3>
                            </div>
                            <button
                                type="button"
                                className={styles.lightboxCloseBtn}
                                onClick={() => setLightboxIndex(null)}
                                aria-label="Close lightbox"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className={styles.lightboxStage} onClick={(e) => e.stopPropagation()}>
                            <button
                                type="button"
                                className={styles.lightboxNavBtn}
                                disabled={selectedMediaImages.length <= 1}
                                onClick={() => setLightboxIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : selectedMediaImages.length - 1))}
                                aria-label="Previous photo"
                            >
                                <ArrowLeft size={20} />
                            </button>

                            <div className={styles.lightboxImageFrame}>
                                {!brokenImageSrcs[selectedMediaImages[lightboxIndex].storagePath] ? (
                                    <Image
                                        src={selectedMediaImages[lightboxIndex].storagePath}
                                        alt={selectedMediaImages[lightboxIndex].altText ?? 'Vehicle photo'}
                                        width={1000}
                                        height={680}
                                        unoptimized
                                        style={{ width: 'auto', height: 'auto' }}
                                        className={styles.lightboxImg}
                                        onError={() => markBrokenImage(selectedMediaImages[lightboxIndex].storagePath)}
                                    />
                                ) : (
                                    <div className={styles.lightboxFallback}>
                                        Photo unavailable
                                    </div>
                                )}
                            </div>

                            <button
                                type="button"
                                className={styles.lightboxNavBtn}
                                disabled={selectedMediaImages.length <= 1}
                                onClick={() => setLightboxIndex((prev) => (prev !== null && prev < selectedMediaImages.length - 1 ? prev + 1 : 0))}
                                aria-label="Next photo"
                            >
                                <ArrowRight size={20} />
                            </button>
                        </div>

                        <div className={styles.lightboxFooter} onClick={(e) => e.stopPropagation()}>
                            <div className={styles.lightboxFilmstrip}>
                                {selectedMediaImages.map((img, idx) => (
                                    brokenImageSrcs[img.storagePath] ? null : (
                                        <Image
                                            key={img.id}
                                            src={img.storagePath}
                                            alt=""
                                            width={56}
                                            height={38}
                                            unoptimized
                                            className={`${styles.lightboxThumb} ${idx === lightboxIndex ? styles.lightboxThumbActive : ''}`}
                                            onError={() => markBrokenImage(img.storagePath)}
                                            onClick={() => setLightboxIndex(idx)}
                                        />
                                    )
                                ))}
                            </div>

                            <div className={styles.lightboxActions}>
                                {!selectedMediaImages[lightboxIndex].isPrimary && (
                                    <button
                                        type="button"
                                        className={styles.photoButton}
                                        disabled={
                                            uploadingKey !== '' ||
                                            deletingKey !== '' ||
                                            activePhotoAction !== null
                                        }
                                        onClick={() => {
                                            void setPrimaryPhoto(selectedMediaImages[lightboxIndex], selectedMediaPlate);
                                        }}
                                    >
                                        <Sparkles size={13} />{' '}
                                        {activePhotoAction?.kind === 'primary' &&
                                        activePhotoAction.photoId === selectedMediaImages[lightboxIndex].id
                                            ? 'Setting…'
                                            : 'Set as Main Cover'}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className={styles.photoButtonDanger}
                                    disabled={
                                        uploadingKey !== '' ||
                                        deletingKey !== '' ||
                                        activePhotoAction !== null
                                    }
                                    onClick={() => {
                                        const target = selectedMediaImages[lightboxIndex];
                                        setLightboxIndex(null);
                                        void deletePhoto(target, selectedMediaPlate);
                                    }}
                                >
                                    <Trash2 size={13} />{' '}
                                    {activePhotoAction?.kind === 'delete' &&
                                    activePhotoAction.photoId === selectedMediaImages[lightboxIndex].id
                                        ? 'Removing…'
                                        : 'Remove'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ================================================= */}
                {/* PUBLIC CATALOG MANAGEMENT                         */}
                {/* ================================================= */}

                <section className={tabClass('catalog')}>
                    {activeTab === 'catalog' && (
                        <PublicCatalogView
                            vehicles={data.vehicles}
                            brandsById={brandsById}
                            categoriesById={categoriesById}
                            categories={data.categories}
                            loading={loading}
                            actionLoading={actionLoading}
                            fleetOpsByVehicleId={fleetOpsByVehicleId}
                            manageVehicleId={catalogManageVehicleId}
                            maintenanceSummary={maintenanceSummary}
                            maintenanceLoading={maintenanceLoading}
                            maintenanceError={maintenanceSummaryError}
                            onSelectManageVehicle={setCatalogManageVehicleId}
                            onSavePricing={saveCatalogPricing}
                            onTogglePublish={toggleVehicleStatus}
                            onEditVehicle={handleOpenEditVehicle}
                            onOpenMediaStudio={handleOpenMediaVehicle}
                        />
                    )}
                </section>

                {/* ================================================= */}
                {/* FORMS & TAXONOMY                                */}
                {/* ================================================= */}

                <section className={tabClass('forms')}>

                    <div className={styles.sectionHeader}>
                        <h2>
                            Forms &amp; <em>Taxonomy</em>
                        </h2>
                    </div>

                    {/* Mode Switcher */}
                    <div className={styles.formsModeSwitcher} role="tablist" aria-label="Forms Mode">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={formsMode === 'create'}
                            className={`${styles.formsModeBtn} ${formsMode === 'create' ? styles.formsModeBtnActive : ''}`}
                            onClick={() => {
                                setFormsMode('create');
                                if (typeof window !== 'undefined' && window.location.hash) {
                                    window.history.replaceState(null, '', window.location.pathname + window.location.search);
                                }
                            }}
                        >
                            <Plus size={15} /> Create New Vehicle
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={formsMode === 'edit'}
                            className={`${styles.formsModeBtn} ${formsMode === 'edit' ? styles.formsModeBtnActive : ''}`}
                            onClick={() => {
                                setFormsMode('edit');
                                if (typeof window !== 'undefined' && window.location.hash) {
                                    window.history.replaceState(null, '', window.location.pathname + window.location.search);
                                }
                            }}
                        >
                            <Edit3 size={15} /> Edit Vehicle
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={formsMode === 'taxonomy'}
                            className={`${styles.formsModeBtn} ${formsMode === 'taxonomy' ? styles.formsModeBtnActive : ''}`}
                            onClick={() => {
                                setFormsMode('taxonomy');
                                if (typeof window !== 'undefined' && window.location.hash) {
                                    window.history.replaceState(null, '', window.location.pathname + window.location.search);
                                }
                            }}
                        >
                            <Layers size={15} /> Taxonomy
                        </button>
                    </div>

                    {/* MODE 3: TAXONOMIE */}
                    {formsMode === 'taxonomy' && (
                        <div className={styles.taxonomyWrapper}>
                            {/* Segmented Sub-Navigation */}
                            <div className={styles.taxonomySubTabs} role="tablist" aria-label="Taxonomy Type">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={taxonomySubTab === 'brands'}
                                    className={`${styles.taxonomySubTabBtn} ${taxonomySubTab === 'brands' ? styles.taxonomySubTabBtnActive : ''}`}
                                    onClick={() => setTaxonomySubTab('brands')}
                                >
                                    <Layers size={14} /> Brands
                                    <span className={styles.taxonomySubTabCount}>{data.brands.length}</span>
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={taxonomySubTab === 'categories'}
                                    className={`${styles.taxonomySubTabBtn} ${taxonomySubTab === 'categories' ? styles.taxonomySubTabBtnActive : ''}`}
                                    onClick={() => setTaxonomySubTab('categories')}
                                >
                                    <Filter size={14} /> Categories
                                    <span className={styles.taxonomySubTabCount}>{data.categories.length}</span>
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={taxonomySubTab === 'models'}
                                    className={`${styles.taxonomySubTabBtn} ${taxonomySubTab === 'models' ? styles.taxonomySubTabBtnActive : ''}`}
                                    onClick={() => setTaxonomySubTab('models')}
                                >
                                    <Car size={14} /> Models
                                    <span className={styles.taxonomySubTabCount}>{data.models.length}</span>
                                </button>
                            </div>

                            {/* BRANDS WORKSPACE */}
                            <div
                                className={styles.taxonomyGridWorkspace}
                                style={{ display: taxonomySubTab === 'brands' ? 'grid' : 'none' }}
                            >
                                <div className={styles.taxonomyCreateCard}>
                                    <div className={styles.formsSectionHeader}>
                                        <div className={styles.formsSectionTitleGroup}>
                                            <h3 className={styles.formsSectionTitle}>Add Luxury Automaker</h3>
                                        </div>
                                    </div>
                                    <form onSubmit={submitBrand} className={styles.taxonomyForm}>
                                        <div className={styles.field}>
                                            <label htmlFor="brand-name">Brand Name <span className={styles.formsRequiredMark}>*</span></label>
                                            <input
                                                id="brand-name"
                                                type="text"
                                                placeholder="e.g. Bugatti"
                                                value={brandName}
                                                minLength={2}
                                                maxLength={100}
                                                required
                                                onChange={(e) => setBrandName(e.target.value)}
                                            />
                                        </div>
                                        <button type="submit" className={styles.taxonomySubmitBtn} disabled={actionLoading}>
                                            <Plus size={15} /> {actionLoading ? 'Adding Brand…' : 'Add Brand'}
                                        </button>
                                    </form>
                                </div>

                                <div className={styles.catalogCard}>
                                    <CatalogManager
                                        title="Automotive Brands"
                                        emptyMessage="No brand registered yet."
                                        searchPlaceholder="Search brands..."
                                        rows={brandRows}
                                        deletingKey={deletingKey}
                                        onDelete={(row) =>
                                            void deleteResource(
                                                'brand',
                                                row.name,
                                                { id: row.id },
                                                {
                                                    force: row.cascade,
                                                    cascadeSummary: row.cascadeSummary,
                                                },
                                            )
                                        }
                                        onUploadLogo={handleBrandLogoUpload}
                                        onDeleteLogo={handleBrandLogoDelete}
                                        uploadingLogoId={uploadingLogoId}
                                    />
                                </div>
                            </div>

                            {/* CATEGORIES WORKSPACE */}
                            <div
                                className={styles.taxonomyGridWorkspace}
                                style={{ display: taxonomySubTab === 'categories' ? 'grid' : 'none' }}
                            >
                                <div className={styles.taxonomyCreateCard}>
                                    <div className={styles.formsSectionHeader}>
                                        <div className={styles.formsSectionTitleGroup}>
                                            <h3 className={styles.formsSectionTitle}>Add Fleet Category</h3>
                                        </div>
                                    </div>
                                    <form onSubmit={submitCategory} className={styles.taxonomyForm}>
                                        <div className={styles.field}>
                                            <label htmlFor="category-name">Category Name <span className={styles.formsRequiredMark}>*</span></label>
                                            <input
                                                id="category-name"
                                                type="text"
                                                placeholder="e.g. Hypercar"
                                                value={categoryName}
                                                required
                                                onChange={(e) => setCategoryName(e.target.value)}
                                            />
                                        </div>
                                        <div className={styles.field}>
                                            <label htmlFor="category-description">Description (Optional)</label>
                                            <textarea
                                                id="category-description"
                                                placeholder="Category description & classification notes..."
                                                value={categoryDescription}
                                                maxLength={500}
                                                style={{ minHeight: 80 }}
                                                onChange={(e) => setCategoryDescription(e.target.value)}
                                            />
                                        </div>
                                        <button type="submit" className={styles.taxonomySubmitBtn} disabled={actionLoading}>
                                            <Plus size={15} /> {actionLoading ? 'Adding Category…' : 'Add Category'}
                                        </button>
                                    </form>
                                </div>

                                <div className={styles.catalogCard}>
                                    <CatalogManager
                                        title="Vehicle Categories"
                                        emptyMessage="No category registered yet."
                                        searchPlaceholder="Search categories..."
                                        rows={categoryRows}
                                        deletingKey={deletingKey}
                                        onDelete={(row) =>
                                            void deleteResource(
                                                'category',
                                                row.name,
                                                { id: row.id },
                                                {
                                                    force: row.cascade,
                                                    cascadeSummary: row.cascadeSummary,
                                                },
                                            )
                                        }
                                    />
                                </div>
                            </div>

                            {/* MODELS WORKSPACE */}
                            <div
                                className={styles.taxonomyGridWorkspace}
                                style={{ display: taxonomySubTab === 'models' ? 'grid' : 'none' }}
                            >
                                <div className={styles.taxonomyCreateCard}>
                                    <div className={styles.formsSectionHeader}>
                                        <div className={styles.formsSectionTitleGroup}>
                                            <h3 className={styles.formsSectionTitle}>Add Vehicle Model</h3>
                                        </div>
                                    </div>
                                    <form onSubmit={submitModel} className={styles.taxonomyForm}>
                                        <div className={styles.field}>
                                            <label htmlFor="model-brand">Brand <span className={styles.formsRequiredMark}>*</span></label>
                                            <AdminSelect
                                                id="model-brand"
                                                ariaLabel="Brand"
                                                value={modelBrandName}
                                                onChange={setModelBrandName}
                                                placeholder="Select brand"
                                                options={[
                                                    { value: '', label: 'Select brand' },
                                                    ...data.brands.map((b) => ({ value: b.name, label: b.name })),
                                                ]}
                                            />
                                        </div>
                                        <div className={styles.field}>
                                            <label htmlFor="model-category">Category <span className={styles.formsRequiredMark}>*</span></label>
                                            <AdminSelect
                                                id="model-category"
                                                ariaLabel="Category"
                                                value={modelCategoryName}
                                                onChange={setModelCategoryName}
                                                placeholder="Select category"
                                                options={[
                                                    { value: '', label: 'Select category' },
                                                    ...data.categories.map((c) => ({ value: c.name, label: c.name })),
                                                ]}
                                            />
                                        </div>
                                        <div className={styles.field}>
                                            <label htmlFor="model-name">Model Name <span className={styles.formsRequiredMark}>*</span></label>
                                            <input
                                                id="model-name"
                                                type="text"
                                                placeholder="e.g. Chiron Pur Sport"
                                                value={modelName}
                                                required
                                                onChange={(e) => setModelName(e.target.value)}
                                            />
                                        </div>
                                        <button type="submit" className={styles.taxonomySubmitBtn} disabled={actionLoading}>
                                            <Plus size={15} /> {actionLoading ? 'Adding Model…' : 'Add Model'}
                                        </button>
                                    </form>
                                </div>

                                <div className={styles.catalogCard}>
                                    <CatalogManager
                                        title="Vehicle Models"
                                        emptyMessage="No model registered yet."
                                        searchPlaceholder="Search models..."
                                        rows={modelRows}
                                        deletingKey={deletingKey}
                                        onDelete={(row) =>
                                            void deleteResource(
                                                'model',
                                                row.name,
                                                { id: row.id },
                                                {
                                                    force: row.cascade,
                                                    cascadeSummary: row.cascadeSummary,
                                                },
                                            )
                                        }
                                    />
                                </div>
                            </div>
                        </div>
                    )}

            {/* MODE 1: CREATE NEW VEHICLE */}
            {formsMode === 'create' && (
                <form className={styles.vehicleForm} onSubmit={submitVehicle}>
                    {/* Section Navigation Ribbon */}
                    <div className={styles.formSectionNav}>
                        <a href="#create-sec-1" className={styles.formSectionNavItem}>
                            <Car size={13} /> Identity
                        </a>
                        <a href="#create-sec-2" className={styles.formSectionNavItem}>
                            <Gauge size={13} /> Specifications
                        </a>
                        <a href="#create-sec-3" className={styles.formSectionNavItem}>
                            <ShieldCheck size={13} /> Pricing
                        </a>
                        <a href="#create-sec-4" className={styles.formSectionNavItem}>
                            <Sparkles size={13} /> Editorial &amp; Editions
                        </a>
                    </div>

                    {/* Section 1: Vehicle Identity & Registration */}
                    <div id="create-sec-1" className={styles.formsSectionCard}>
                        <div className={styles.formsSectionHeader}>
                            <div className={styles.formsSectionTitleGroup}>
                                <h3 className={styles.formsSectionTitle}>Vehicle Identity & Registration</h3>
                            </div>
                        </div>

                        <div className={styles.formsGridTwo}>
                            <div className={styles.field}>
                                <label htmlFor="vehicle-model">
                                    Vehicle Model <span className={styles.formsRequiredMark}>*</span>
                                </label>
                                <AdminSelect
                                    id="vehicle-model"
                                    ariaLabel="Vehicle Model"
                                    value={vehicleModelId}
                                    onChange={setVehicleModelId}
                                    placeholder="Select model"
                                    options={[
                                        { value: '', label: 'Select model' },
                                        ...data.models.map((model) => {
                                            const brand = brandsById.get(model.brandId);
                                            return {
                                                value: model.id,
                                                label: `${brand?.name ?? ''} ${model.name}`.trim(),
                                            };
                                        }),
                                    ]}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="manufacture-year">
                                    Manufacture Year <span className={styles.formsRequiredMark}>*</span>
                                </label>
                                <input
                                    id="manufacture-year"
                                    type="number"
                                    min="1990"
                                    max="2100"
                                    required
                                    placeholder="e.g. 2026"
                                    value={manufactureYear}
                                    onChange={(e) => setManufactureYear(e.target.value)}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="license-plate">
                                    License Plate <span className={styles.formsRequiredMark}>*</span>
                                </label>
                                <input
                                    id="license-plate"
                                    type="text"
                                    required
                                    placeholder="e.g. MC-LUX-01"
                                    value={licensePlate}
                                    onChange={(e) => setLicensePlate(e.target.value)}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="vin">
                                    VIN (17 characters) <span className={styles.formsRequiredMark}>*</span>
                                </label>
                                <input
                                    id="vin"
                                    type="text"
                                    required
                                    maxLength={17}
                                    placeholder="17-character VIN"
                                    value={vin}
                                    onChange={(e) => setVin(e.target.value)}
                                />
                                {vin.trim().length > 0 &&
                                    !VIN_PATTERN.test(vin.trim().toUpperCase()) && (
                                        <span className={styles.vinHintError}>
                                            VIN must be 17 valid characters (A–Z, 0–9, excluding I, O, Q).
                                        </span>
                                    )}
                            </div>
                        </div>
                    </div>

                    {/* Section 2: Technical Specifications & Performance */}
                    <div id="create-sec-2" className={styles.formsSectionCard}>
                        <div className={styles.formsSectionHeader}>
                            <div className={styles.formsSectionTitleGroup}>
                                <h3 className={styles.formsSectionTitle}>Technical Specifications & Performance</h3>
                            </div>
                        </div>

                        {/* Core Primary Specifications Grid */}
                        <div className={styles.formsGridThree}>
                            <div className={styles.field}>
                                <label htmlFor="transmission">Transmission</label>
                                <AdminSelect
                                    id="transmission"
                                    ariaLabel="Transmission"
                                    value={transmission}
                                    onChange={setTransmission}
                                    options={[
                                        { value: 'automatic', label: 'Automatic' },
                                        { value: 'manual', label: 'Manual' },
                                        { value: 'semi_automatic', label: 'Semi-Automatic' },
                                    ]}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="fuel-type">Fuel Type</label>
                                <AdminSelect
                                    id="fuel-type"
                                    ariaLabel="Fuel Type"
                                    value={fuelType}
                                    onChange={setFuelType}
                                    options={[
                                        { value: 'petrol', label: 'Petrol' },
                                        { value: 'diesel', label: 'Diesel' },
                                        { value: 'hybrid', label: 'Hybrid' },
                                        { value: 'plug_in_hybrid', label: 'Plug-in Hybrid' },
                                        { value: 'electric', label: 'Electric' },
                                    ]}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="seats">
                                    Seats <span className={styles.formsRequiredMark}>*</span>
                                </label>
                                <input
                                    id="seats"
                                    type="number"
                                    min="1"
                                    max="9"
                                    required
                                    value={seats}
                                    onChange={(e) => setSeats(e.target.value)}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="mileage">
                                    Mileage (km) <span className={styles.formsRequiredMark}>*</span>
                                </label>
                                <input
                                    id="mileage"
                                    type="number"
                                    min="0"
                                    required
                                    value={mileageKm}
                                    onChange={(e) => setMileageKm(e.target.value)}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="color">Exterior Color</label>
                                <input
                                    id="color"
                                    type="text"
                                    placeholder="e.g. Grigio Telesto"
                                    value={color}
                                    onChange={(e) => setColor(e.target.value)}
                                />
                            </div>
                        </div>

                        {/* Progressive Disclosure: Advanced Powertrain & Performance */}
                        <div>
                            <button
                                type="button"
                                className={styles.formsExpandToggle}
                                onClick={() => setShowAdvancedSpecs(!showAdvancedSpecs)}
                            >
                                {showAdvancedSpecs ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                {showAdvancedSpecs
                                    ? 'Hide Advanced Powertrain & Performance'
                                    : 'Show Advanced Powertrain & Performance (HP, Torque, Speed, Engine)'}
                            </button>

                            {showAdvancedSpecs && (
                                <div className={styles.formsExpandBox}>
                                    <div className={styles.formsGridThree}>
                                        <div className={styles.field}>
                                            <label htmlFor="power-hp">Horsepower (HP)</label>
                                            <input
                                                id="power-hp"
                                                type="number"
                                                min="1"
                                                placeholder="e.g. 720"
                                                value={powerHp}
                                                onChange={(e) => setPowerHp(e.target.value)}
                                            />
                                        </div>

                                        <div className={styles.field}>
                                            <label htmlFor="engine">Engine Description</label>
                                            <input
                                                id="engine"
                                                type="text"
                                                maxLength={120}
                                                placeholder="e.g. 4.0L Twin-Turbo V8"
                                                value={engine}
                                                onChange={(e) => setEngine(e.target.value)}
                                            />
                                        </div>

                                        <div className={styles.field}>
                                            <label htmlFor="torque">Torque (Nm)</label>
                                            <input
                                                id="torque"
                                                type="number"
                                                min="1"
                                                placeholder="e.g. 770"
                                                value={torqueNm}
                                                onChange={(e) => setTorqueNm(e.target.value)}
                                            />
                                        </div>

                                        <div className={styles.field}>
                                            <label htmlFor="acceleration">0–100 km/h (s)</label>
                                            <input
                                                id="acceleration"
                                                type="number"
                                                min="0.1"
                                                step="0.1"
                                                placeholder="e.g. 2.9"
                                                value={acceleration0To100}
                                                onChange={(e) => setAcceleration(e.target.value)}
                                            />
                                        </div>

                                        <div className={styles.field}>
                                            <label htmlFor="top-speed">Top Speed (km/h)</label>
                                            <input
                                                id="top-speed"
                                                type="number"
                                                min="1"
                                                placeholder="e.g. 340"
                                                value={topSpeedKmh}
                                                onChange={(e) => setTopSpeed(e.target.value)}
                                            />
                                        </div>

                                        <div className={styles.field}>
                                            <label htmlFor="consumption">Consumption (L/100 km)</label>
                                            <input
                                                id="consumption"
                                                type="number"
                                                min="0.1"
                                                step="0.1"
                                                placeholder="e.g. 11.2"
                                                value={consumptionL100km}
                                                onChange={(e) => setConsumption(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Section 3: Pricing, Deposit & Insured Valuation */}
                    <div id="create-sec-3" className={styles.formsSectionCard}>
                        <div className={styles.formsSectionHeader}>
                            <div className={styles.formsSectionTitleGroup}>
                                <h3 className={styles.formsSectionTitle}>Pricing, Deposit & Valuation</h3>
                            </div>
                        </div>

                        <div className={styles.formsGridThree}>
                            <div className={styles.field}>
                                <label htmlFor="daily-price">
                                    Daily Rate (€) <span className={styles.formsRequiredMark}>*</span>
                                </label>
                                <input
                                    id="daily-price"
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    required
                                    placeholder="e.g. 1800"
                                    value={dailyPrice}
                                    onChange={(e) => setDailyPrice(e.target.value)}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="security-deposit">
                                    Security Deposit (€) <span className={styles.formsRequiredMark}>*</span>
                                </label>
                                <input
                                    id="security-deposit"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    required
                                    placeholder="e.g. 8000"
                                    value={securityDeposit}
                                    onChange={(e) => setSecurityDeposit(e.target.value)}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="vehicle-value">
                                    Insured Value (€) <span className={styles.formsRequiredMark}>*</span>
                                </label>
                                <input
                                    id="vehicle-value"
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    required
                                    placeholder="e.g. 320000"
                                    value={vehicleValue}
                                    onChange={(e) => setVehicleValue(e.target.value)}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Section 4: Operations, Editions & Editorial */}
                    <div id="create-sec-4" className={styles.formsSectionCard}>
                        <div className={styles.formsSectionHeader}>
                            <div className={styles.formsSectionTitleGroup}>
                                <h3 className={styles.formsSectionTitle}>Operations, Editions & Editorial</h3>
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                            <div className={`${styles.field} ${styles.fullWidth}`}>
                                <label htmlFor="description">Showroom Description & Client Notes</label>
                                <textarea
                                    id="description"
                                    placeholder="Detailed description highlighting automotive pedigree, bespoke options, and driving experience..."
                                    value={description}
                                    style={{ minHeight: 76 }}
                                    onChange={(e) => setDescription(e.target.value)}
                                />
                            </div>

                            <div className={styles.formsGridTwo}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, justifyContent: 'center' }}>
                                    <AdminCheckbox
                                        id="vehicle-special-edition"
                                        checked={isSpecial}
                                        onChange={(checked) => {
                                            setIsSpecial(checked);
                                            if (checked) {
                                                setIsLimited(false);
                                                setEditionSize('');
                                            }
                                        }}
                                        label="Special Bespoke Edition"
                                    />

                                    <AdminCheckbox
                                        id="vehicle-limited-edition"
                                        checked={isLimited}
                                        onChange={(checked) => {
                                            setIsLimited(checked);
                                            if (checked) {
                                                setIsSpecial(false);
                                            }
                                        }}
                                        label="Numbered Limited Edition"
                                    />
                                </div>

                                <div className={styles.field}>
                                    <label htmlFor="edition-size">Edition Size (units)</label>
                                    <input
                                        id="edition-size"
                                        type="number"
                                        min="1"
                                        placeholder="e.g. 500"
                                        value={editionSize}
                                        disabled={!isLimited}
                                        onChange={(e) => setEditionSize(e.target.value)}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Integrated Form Submission Area */}
                    <div className={styles.formsActionFooter}>
                        <div className={styles.formsActionButtons}>
                            <button
                                type="button"
                                className={styles.formsSecondaryBtn}
                                onClick={() => setActiveTab('fleet')}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className={styles.formsPrimaryBtn}
                                disabled={actionLoading}
                            >
                                <Plus size={16} />
                                {actionLoading ? 'Creating Vehicle…' : 'Add to Collection'}
                            </button>
                        </div>
                    </div>
                </form>
            )}

                    {/* MODE 2: EDIT EXISTING VEHICLE */}
                    {formsMode === 'edit' && (
                        <div className={styles.editVehicleWrapper}>
                            {/* Compact Vehicle Selector & Hero */}
                            {selectedEditVehicle ? (
                                <div className={styles.editVehicleHero}>
                                    <div className={styles.editVehicleHeroLeft}>
                                        {(() => {
                                            const primary = primaryImageOf(selectedEditVehicle);
                                            const editBrand = brandsById.get(selectedEditVehicle.model.brandId);
                                            const editBrandName = editBrand?.name ?? 'Luxury';
                                            return (
                                                <>
                                                    <VehicleThumbnail
                                                        imageUrl={primary?.storagePath ?? null}
                                                        alt={`${editBrandName} ${selectedEditVehicle.model.name}`}
                                                        variant="compact"
                                                        size="lg"
                                                    />
                                                    <div className={styles.editVehicleHeroMeta}>
                                                        <strong className={styles.editVehicleHeroTitle} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                            <VehicleBrandLogo
                                                                brandName={editBrandName}
                                                                logoUrl={editBrand?.logoUrl ?? null}
                                                                size="sm"
                                                                labelMode="badge-only"
                                                            />
                                                            <span>
                                                                {editBrandName} {selectedEditVehicle.model.name} ({selectedEditVehicle.manufactureYear})
                                                            </span>
                                                        </strong>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3 }}>
                                                            <span className={styles.fleetPlateBadge}>
                                                                {selectedEditVehicle.licensePlate}
                                                            </span>
                                                            <code style={{ fontSize: 11, color: 'var(--muted)' }}>
                                                                {selectedEditVehicle.vin}
                                                            </code>
                                                            {selectedEditVehicle.status === 'active' ? (
                                                                <span className={styles.catalogStatusPublished} style={{ fontSize: 11, padding: '2px 8px' }}>
                                                                    <span className={styles.fleetStatusDot} /> Published
                                                                </span>
                                                            ) : selectedEditVehicle.status === 'maintenance' ? (
                                                                <span className={`${styles.fleetStatusPill} ${styles.fleetStatusPillMaintenance}`} style={{ fontSize: 10.5, padding: '2px 8px', cursor: 'default' }}>
                                                                    <span className={styles.fleetStatusDot} /> Maintenance
                                                                </span>
                                                            ) : (
                                                                <span className={styles.catalogStatusUnpublished} style={{ fontSize: 11, padding: '2px 8px' }}>
                                                                    <span className={styles.fleetStatusDot} style={{ background: 'var(--muted)' }} /> Unpublished
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </>
                                            );
                                        })()}
                                    </div>

                                    <div className={styles.editPickerCompact}>
                                        <AdminSelect
                                            id="edit-vehicle-picker"
                                            ariaLabel="Switch vehicle to edit"
                                            value={editVehicleId}
                                            onChange={(val) => selectVehicleForEdit(val)}
                                            placeholder="Switch vehicle..."
                                            options={[
                                                { value: '', label: 'Switch vehicle...' },
                                                ...data.vehicles.map((v) => {
                                                    const brand = brandsById.get(v.model.brandId);
                                                    const brandName = brand?.name ?? 'Luxury';
                                                    return {
                                                        value: v.id,
                                                        label: `${v.licensePlate} — ${brandName} ${v.model.name} (${v.manufactureYear})`,
                                                        imageUrl: primaryImageOf(v)?.storagePath ?? null,
                                                        brandLogoUrl: brand?.logoUrl ?? null,
                                                        brandName,
                                                    };
                                                }),
                                            ]}
                                        />
                                    </div>
                                </div>
                            ) : (
                                <div className={styles.formsSectionCard} style={{ marginBottom: 20 }}>
                                    <div className={styles.formsSectionHeader}>
                                        <div className={styles.formsSectionTitleGroup}>
                                            <span className={styles.formsSectionEyebrow}>
                                                <Sliders size={14} /> Fleet Selection
                                            </span>
                                            <h3 className={styles.formsSectionTitle}>Select Vehicle to Update</h3>
                                        </div>
                                        <p className={styles.formsSectionHint}>Choose from all {data.vehicles.length} fleet vehicles</p>
                                    </div>

                                    <div className={styles.field}>
                                        <label htmlFor="edit-vehicle-picker">Vehicle</label>
                                        <AdminSelect
                                            id="edit-vehicle-picker"
                                            ariaLabel="Select vehicle to update"
                                            value={editVehicleId}
                                            onChange={(val) => selectVehicleForEdit(val)}
                                            placeholder="Select a vehicle from the fleet..."
                                            options={[
                                                { value: '', label: 'Select a vehicle from the fleet...' },
                                                ...data.vehicles.map((v) => {
                                                    const brand = brandsById.get(v.model.brandId);
                                                    const brandName = brand?.name ?? 'Luxury';
                                                    return {
                                                        value: v.id,
                                                        label: `${v.licensePlate} — ${brandName} ${v.model.name} (${v.manufactureYear})`,
                                                        imageUrl: primaryImageOf(v)?.storagePath ?? null,
                                                        brandLogoUrl: brand?.logoUrl ?? null,
                                                        brandName,
                                                    };
                                                }),
                                            ]}
                                        />
                                    </div>
                                </div>
                            )}

                            {selectedEditVehicle && (
                                <form className={styles.editForm} onSubmit={updateVehicle}>
                                    {/* Section Navigation Ribbon */}
                                    <div className={styles.formSectionNav}>
                                        <a href="#edit-sec-1" className={styles.formSectionNavItem}>
                                            <Car size={13} /> Identity
                                        </a>
                                        <a href="#edit-sec-2" className={styles.formSectionNavItem}>
                                            <Gauge size={13} /> Maintenance
                                        </a>
                                        <a href="#edit-sec-3" className={styles.formSectionNavItem}>
                                            <ShieldCheck size={13} /> Pricing
                                        </a>
                                        <a href="#edit-sec-4" className={styles.formSectionNavItem}>
                                            <Zap size={13} /> Operations
                                        </a>
                                        <a href="#edit-sec-5" className={styles.formSectionNavItem}>
                                            <Camera size={13} /> Media
                                        </a>
                                    </div>

                                    {/* Section 1: Read-Only Vehicle Identity */}
                                    <div id="edit-sec-1" className={styles.formsSectionCard}>
                                        <div className={styles.formsSectionHeader}>
                                            <div className={styles.formsSectionTitleGroup}>
                                                <h3 className={styles.formsSectionTitle}>Vehicle Identity</h3>
                                            </div>
                                            <span className={styles.fleetPlateBadge}>
                                                {selectedEditVehicle.licensePlate}
                                            </span>
                                        </div>

                                        <div className={styles.formsGridTwo}>
                                            <div className={styles.field}>
                                                <label>Brand & Model</label>
                                                <input
                                                    type="text"
                                                    disabled
                                                    value={`${brandsById.get(selectedEditVehicle.model.brandId)?.name ?? ''} ${selectedEditVehicle.model.name}`}
                                                />
                                            </div>

                                            <div className={styles.field}>
                                                <label>Manufacture Year</label>
                                                <input
                                                    type="text"
                                                    disabled
                                                    value={selectedEditVehicle.manufactureYear}
                                                />
                                            </div>

                                            <div className={styles.field}>
                                                <label>License Plate</label>
                                                <input
                                                    type="text"
                                                    disabled
                                                    value={selectedEditVehicle.licensePlate}
                                                />
                                            </div>

                                            <div className={styles.field}>
                                                <label>VIN (Chassis Number)</label>
                                                <input
                                                    type="text"
                                                    disabled
                                                    value={selectedEditVehicle.vin}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Section 2: Technical Specifications & Dynamics */}
                                    <div id="edit-sec-2" className={styles.formsSectionCard}>
                                        <div className={styles.formsSectionHeader}>
                                            <div className={styles.formsSectionTitleGroup}>
                                                <h3 className={styles.formsSectionTitle}>Maintenance & Odometer</h3>
                                            </div>
                                        </div>

                                        <div className={styles.formsGridTwo}>
                                            <div className={styles.field}>
                                                <label htmlFor="edit-mileage">
                                                    Current Mileage (km) <span className={styles.formsRequiredMark}>*</span>
                                                </label>
                                                <input
                                                    id="edit-mileage"
                                                    type="number"
                                                    min={selectedEditVehicle.mileageKm}
                                                    required
                                                    value={editMileage}
                                                    onChange={(e) => setEditMileage(e.target.value)}
                                                />
                                            </div>

                                            <div className={styles.field}>
                                                <label htmlFor="edit-color">Exterior Color</label>
                                                <input
                                                    id="edit-color"
                                                    type="text"
                                                    value={editColor}
                                                    onChange={(e) => setEditColor(e.target.value)}
                                                />
                                            </div>
                                        </div>

                                        <div style={{ marginTop: 12 }}>
                                            <a
                                                href="#edit-maintenance-controls"
                                                className={styles.vehicleDrawerMediaShortcut}
                                            >
                                                <Sliders size={14} />
                                                Go to Maintenance Controls & History (Put in Maintenance / Finish) ↓
                                            </a>
                                        </div>
                                    </div>

                                    {/* Section 3: Pricing, Deposit & Insured Valuation */}
                                    <div id="edit-sec-3" className={styles.formsSectionCard}>
                                        <div className={styles.formsSectionHeader}>
                                            <div className={styles.formsSectionTitleGroup}>
                                                <h3 className={styles.formsSectionTitle}>Commercial Rates & Valuation</h3>
                                            </div>
                                        </div>

                                        <div className={styles.formsGridThree}>
                                            <div className={styles.field}>
                                                <label htmlFor="edit-daily-price">
                                                    Daily Rental Rate (€) <span className={styles.formsRequiredMark}>*</span>
                                                </label>
                                                <input
                                                    id="edit-daily-price"
                                                    type="number"
                                                    min="0.01"
                                                    step="0.01"
                                                    required
                                                    value={editDailyPrice}
                                                    onChange={(e) => setEditDailyPrice(e.target.value)}
                                                />
                                            </div>

                                            <div className={styles.field}>
                                                <label htmlFor="edit-deposit">
                                                    Security Deposit (€) <span className={styles.formsRequiredMark}>*</span>
                                                </label>
                                                <input
                                                    id="edit-deposit"
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    required
                                                    value={editDeposit}
                                                    onChange={(e) => setEditDeposit(e.target.value)}
                                                />
                                            </div>

                                            <div className={styles.field}>
                                                <label htmlFor="edit-value">
                                                    Insured Valuation (€) <span className={styles.formsRequiredMark}>*</span>
                                                </label>
                                                <input
                                                    id="edit-value"
                                                    type="number"
                                                    min="0.01"
                                                    step="0.01"
                                                    required
                                                    value={editValue}
                                                    onChange={(e) => setEditValue(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Section 4: Operational Status & Description */}
                                    <div id="edit-sec-4" className={styles.formsSectionCard}>
                                        <div className={styles.formsSectionHeader}>
                                            <div className={styles.formsSectionTitleGroup}>
                                                <h3 className={styles.formsSectionTitle}>Operational Status & Description</h3>
                                            </div>
                                        </div>

                                        <div className={styles.formsGridTwo}>
                                            <div className={styles.field}>
                                                <label htmlFor="edit-status">Status</label>
                                                <AdminSelect
                                                    id="edit-status"
                                                    ariaLabel="Vehicle Operational Status"
                                                    value={editStatus}
                                                    disabled={selectedEditVehicle.status === 'maintenance'}
                                                    onChange={setEditStatus}
                                                    options={[
                                                        { value: 'active', label: 'Active — Visible and rentable by customers' },
                                                        { value: 'inactive', label: 'Inactive — Hidden from public showroom' },
                                                        { value: 'maintenance', label: 'Maintenance — Managed via Maintenance Controls below', disabled: true },
                                                        { value: 'retired', label: 'Retired — Decommissioned from fleet' },
                                                    ]}
                                                />
                                                <span className={styles.maintenanceHistoryMeta} style={{ marginTop: 4 }}>
                                                    {selectedEditVehicle.status === 'maintenance'
                                                        ? 'Vehicle is in maintenance. Confirm repairs and safety checks below to finish maintenance.'
                                                        : 'To place this vehicle in maintenance with a reason and booking protection, use the Maintenance Controls below.'}
                                                </span>
                                            </div>

                                            <div className={styles.field}>
                                                <label htmlFor="edit-description">Description & Notes</label>
                                                <textarea
                                                    id="edit-description"
                                                    value={editDescription}
                                                    style={{ minHeight: 68 }}
                                                    onChange={(e) => setEditDescription(e.target.value)}
                                                />
                                            </div>
                                        </div>

                                        <div
                                            id="edit-maintenance-controls"
                                            className={styles.vehicleDrawerSection}
                                            style={{ marginTop: 18 }}
                                        >
                                            <h4 className={styles.vehicleDrawerSectionTitle}>
                                                <Sliders size={15} />
                                                Maintenance Controls & History
                                            </h4>
                                            {renderMaintenanceControls(selectedEditVehicle)}
                                        </div>
                                    </div>

                                    {/* Section 5: Media & Asset Associations */}
                                    <div id="edit-sec-5" className={styles.formsSectionCard}>
                                        <div className={styles.formsSectionHeader}>
                                            <div className={styles.formsSectionTitleGroup}>
                                                <h3 className={styles.formsSectionTitle}>Associated Media</h3>
                                            </div>
                                            <span className={styles.mediaCountBadge}>
                                                {pluralize(imageCountOf(selectedEditVehicle), 'photo')}
                                            </span>
                                        </div>

                                        <div className={styles.formsMediaLinkBox}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                                                {(() => {
                                                    const primary = primaryImageOf(selectedEditVehicle);
                                                    const editBrand = brandsById.get(selectedEditVehicle.model.brandId);
                                                    return (
                                                        <>
                                                            <VehicleThumbnail
                                                                imageUrl={primary?.storagePath ?? null}
                                                                alt={`${editBrand?.name ?? ''} ${selectedEditVehicle.model.name}`}
                                                                variant="compact"
                                                                size="md"
                                                            />
                                                            <VehicleBrandLogo
                                                                brandName={editBrand?.name ?? ''}
                                                                logoUrl={editBrand?.logoUrl ?? null}
                                                                size="sm"
                                                                labelMode="badge-only"
                                                            />
                                                        </>
                                                    );
                                                })()}
                                                <div>
                                                    <strong>
                                                        {pluralize(imageCountOf(selectedEditVehicle), 'photo')} attached
                                                    </strong>
                                                    <p style={{ margin: '2px 0 0 0', fontSize: 12, color: 'var(--muted)' }}>
                                                        Manage cover photo and gallery in the Media tab.
                                                    </p>
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                className={styles.formsSecondaryBtn}
                                                onClick={() => handleOpenMediaVehicle(selectedEditVehicle)}
                                            >
                                                <Camera size={14} /> Open in Media →
                                            </button>
                                        </div>
                                    </div>

                                    {/* Integrated Action Footer */}
                                    <div className={styles.formsActionFooter}>
                                        <div className={styles.formsActionStatus}>
                                            <span className={styles.formsDirtyDot} />
                                            <span>Modifying vehicle <strong>{selectedEditVehicle.licensePlate}</strong></span>
                                        </div>
                                        <div className={styles.formsActionButtons}>
                                            <button
                                                type="button"
                                                className={styles.formsSecondaryBtn}
                                                onClick={() => setEditVehicleId('')}
                                            >
                                                Cancel Selection
                                            </button>
                                            <button
                                                type="submit"
                                                className={styles.formsPrimaryBtn}
                                                disabled={actionLoading}
                                            >
                                                <Save size={16} />
                                                {actionLoading ? 'Saving Changes…' : 'Save Vehicle Changes'}
                                            </button>
                                        </div>
                                    </div>
                                </form>
                            )}
                        </div>
                    )}
                </section>

            </div>

                    {/* ================================================= */}
            {/* TIROIR DE DÉTAILS DU VÉHICULE (SLIDE-OVER DRAWER) */}
            {/* ================================================= */}
            {inspectingVehicle && (
                <>
                    <div
                        className={styles.vehicleDrawerBackdrop}
                        onClick={closeVehicleDrawer}
                        aria-hidden="true"
                    />

                    <aside
                        className={styles.vehicleDrawer}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="drawer-vehicle-title"
                    >
                        {(() => {
                            const brand = brandsById.get(inspectingVehicle.model.brandId);
                            const category = categoriesById.get(inspectingVehicle.model.categoryId);
                            const brandName = brand?.name ?? 'Luxury';
                            const categoryName = category?.name ?? 'Supercar';
                            const photos = (inspectingVehicle.images ?? []).filter((p) => p.mediaType === 'image');
                            const activePhoto = photos[drawerActivePhotoIndex] ?? primaryImageOf(inspectingVehicle);

                            return (
                                <>
                                    <header className={styles.vehicleDrawerHeader}>
                                        <div className={styles.vehicleDrawerTitleGroup}>
                                            <span className={styles.vehicleDrawerEyebrow}>
                                                {categoryName} • {inspectingVehicle.manufactureYear}
                                            </span>
                                            <h2 id="drawer-vehicle-title" className={styles.vehicleDrawerTitle} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                                <VehicleBrandLogo
                                                    brandName={brandName}
                                                    logoUrl={brand?.logoUrl ?? null}
                                                    size="md"
                                                    labelMode="badge-only"
                                                />
                                                <span>{brandName} {inspectingVehicle.model.name}</span>
                                            </h2>
                                            <div className={styles.vehicleDrawerHeaderBadges}>
                                                <span className={styles.fleetPlateBadge}>
                                                    {inspectingVehicle.licensePlate}
                                                </span>
                                                <button
                                                    type="button"
                                                    className={`${styles.fleetStatusPill} ${statusPillClass(inspectingVehicle.status)}`}
                                                    disabled={actionLoading || inspectingVehicle.status === 'maintenance'}
                                                    title={
                                                        inspectingVehicle.status === 'maintenance'
                                                            ? 'Finish maintenance below to restore availability'
                                                            : 'Click to toggle active state'
                                                    }
                                                    onClick={() => void toggleVehicleStatus(inspectingVehicle)}
                                                >
                                                    <span className={styles.fleetStatusDot} />
                                                    {inspectingVehicle.status}
                                                </button>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            className={styles.vehicleDrawerClose}
                                            onClick={closeVehicleDrawer}
                                            aria-label="Close vehicle details"
                                        >
                                            <X size={18} />
                                        </button>
                                    </header>

                                    <div className={styles.vehicleDrawerBody}>
                                        {/* Galerie / Aperçu Photographique */}
                                        <div className={styles.vehicleDrawerHero}>
                                            <VehicleThumbnail
                                                imageUrl={activePhoto?.storagePath ?? null}
                                                alt={activePhoto?.altText ?? `${brandName} ${inspectingVehicle.model.name}`}
                                                variant="drawer"
                                                priority
                                                className={styles.vehicleDrawerHeroImg}
                                            />

                                            {photos.length > 1 && (
                                                <div className={styles.vehicleDrawerThumbStrip}>
                                                    {photos.map((p, idx) => (
                                                        brokenImageSrcs[p.storagePath] ? null : (
                                                            <Image
                                                                key={p.id}
                                                                src={p.storagePath}
                                                                alt={p.altText ?? ''}
                                                                width={72}
                                                                height={48}
                                                                unoptimized
                                                                className={`${styles.vehicleDrawerThumb} ${
                                                                    idx === drawerActivePhotoIndex ? styles.vehicleDrawerThumbActive : ''
                                                                }`}
                                                                onError={() => markBrokenImage(p.storagePath)}
                                                                onClick={() => setDrawerActivePhotoIndex(idx)}
                                                            />
                                                        )
                                                    ))}
                                                </div>
                                            )}

                                            <button
                                                type="button"
                                                className={styles.vehicleDrawerMediaShortcut}
                                                onClick={() => handleOpenMediaVehicle(inspectingVehicle)}
                                            >
                                                <Camera size={14} />
                                                Manage photographs in Studio ({photos.length} photos) →
                                            </button>
                                        </div>

                                        {/* Section Identité & Enregistrement */}
                                        <section className={styles.vehicleDrawerSection}>
                                            <h3 className={styles.vehicleDrawerSectionTitle}>
                                                <Car size={15} />
                                                Vehicle Identity & Registration
                                            </h3>

                                            <div className={styles.vehicleDrawerGrid}>
                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Registration Plate</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        {inspectingVehicle.licensePlate}
                                                    </span>
                                                </div>

                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Model Year</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        {inspectingVehicle.manufactureYear}
                                                    </span>
                                                </div>

                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Category</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        {categoryName}
                                                    </span>
                                                </div>

                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Brand</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        {brandName}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className={styles.vehicleDrawerItem}>
                                                <span className={styles.vehicleDrawerLabel}>VIN (Chassis Number)</span>
                                                <div className={styles.vehicleDrawerVinBox}>
                                                    <code>{inspectingVehicle.vin}</code>
                                                    <button
                                                        type="button"
                                                        className={styles.vehicleDrawerCopyBtn}
                                                        onClick={() => handleCopyVin(inspectingVehicle.vin)}
                                                        title="Copy full VIN"
                                                    >
                                                        {copiedVin ? <Check size={14} /> : <Copy size={14} />}
                                                    </button>
                                                </div>
                                            </div>
                                        </section>

                                        {/* Section Spécifications Techniques */}
                                        <section className={styles.vehicleDrawerSection}>
                                            <h3 className={styles.vehicleDrawerSectionTitle}>
                                                <Gauge size={15} />
                                                Technical Specifications
                                            </h3>

                                            <div className={styles.vehicleDrawerGrid}>
                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Transmission</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        {inspectingVehicle.transmission}
                                                    </span>
                                                </div>

                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Fuel Type</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        {inspectingVehicle.fuelType}
                                                    </span>
                                                </div>

                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Horsepower</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        {inspectingVehicle.powerHp ? `${inspectingVehicle.powerHp} hp` : '—'}
                                                    </span>
                                                </div>

                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Seating Capacity</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        {inspectingVehicle.seats} seats
                                                    </span>
                                                </div>

                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Exterior Color</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        {inspectingVehicle.color || '—'}
                                                    </span>
                                                </div>

                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Odometer Mileage</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        {formatAdminNumber(inspectingVehicle.mileageKm)} km
                                                    </span>
                                                </div>
                                            </div>

                                            {inspectingVehicle.description && (
                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Description & Notes</span>
                                                    <p className={styles.vehicleDrawerValue} style={{ fontWeight: 400, marginTop: 4 }}>
                                                        {inspectingVehicle.description}
                                                    </p>
                                                </div>
                                            )}
                                        </section>

                                        {/* Section Tarification & Valeur */}
                                        <section className={styles.vehicleDrawerSection}>
                                            <h3 className={styles.vehicleDrawerSectionTitle}>
                                                <ShieldCheck size={15} />
                                                Pricing & Security
                                            </h3>

                                            <div className={styles.vehicleDrawerGrid}>
                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Daily Rental Rate</span>
                                                    <span className={styles.vehicleDrawerValue} style={{ color: 'var(--gold-text)', fontSize: '16px' }}>
                                                        €{formatAmount(inspectingVehicle.dailyPrice)}
                                                    </span>
                                                </div>

                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Security Deposit</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        €{formatAmount(inspectingVehicle.securityDeposit)}
                                                    </span>
                                                </div>

                                                <div className={styles.vehicleDrawerItem}>
                                                    <span className={styles.vehicleDrawerLabel}>Insured Vehicle Value</span>
                                                    <span className={styles.vehicleDrawerValue}>
                                                        €{formatAmount(inspectingVehicle.vehicleValue)}
                                                    </span>
                                                </div>
                                            </div>
                                        </section>

                                        {/* Section Maintenance Manuelle & Historique */}
                                        <section className={styles.vehicleDrawerSection}>
                                            <h3 className={styles.vehicleDrawerSectionTitle}>
                                                <Sliders size={15} />
                                                Maintenance Management
                                            </h3>
                                            {renderMaintenanceControls(inspectingVehicle)}
                                        </section>

                                        {/* Section Actions de Gestion */}
                                        <div className={styles.vehicleDrawerActions}>
                                            <div className="luxQuickLinksRow" style={{ marginTop: 0, marginBottom: '4px' }}>
                                                <Link
                                                    href={adminAvailabilityUrl({ vehicleId: inspectingVehicle.id })}
                                                    className="luxQuickLinkChip"
                                                >
                                                    Availability Calendar →
                                                </Link>
                                                <Link
                                                    href={adminMaintenanceUrl({ vehicleId: inspectingVehicle.id })}
                                                    className="luxQuickLinkChip"
                                                >
                                                    Maintenance Dossier →
                                                </Link>
                                                <Link
                                                    href={adminReservationUrl({ vehicleId: inspectingVehicle.id })}
                                                    className="luxQuickLinkChip"
                                                >
                                                    Reservations →
                                                </Link>
                                                <Link
                                                    href={adminRentalUrl({ vehicleId: inspectingVehicle.id })}
                                                    className="luxQuickLinkChip"
                                                >
                                                    Active Rentals →
                                                </Link>
                                            </div>

                                            <button
                                                type="button"
                                                className={styles.vehicleDrawerPrimaryBtn}
                                                onClick={() => handleOpenEditVehicle(inspectingVehicle)}
                                            >
                                                <Edit3 size={15} />
                                                Edit Vehicle →
                                            </button>

                                            <button
                                                type="button"
                                                className={styles.vehicleDrawerSecondaryBtn}
                                                onClick={() => handleOpenMediaVehicle(inspectingVehicle)}
                                            >
                                                <Camera size={15} />
                                                Manage Photos →
                                            </button>

                                            {inspectingVehicle.status !== 'maintenance' && (
                                                <button
                                                    type="button"
                                                    className={styles.vehicleDrawerSecondaryBtn}
                                                    disabled={actionLoading}
                                                    onClick={() => void toggleVehicleStatus(inspectingVehicle)}
                                                >
                                                    <Zap size={15} />
                                                    {inspectingVehicle.status === 'active'
                                                        ? 'Set to Inactive (Hide from Customers)'
                                                        : 'Activate Vehicle (Show to Customers)'}
                                                </button>
                                            )}

                                            <Link
                                                href={`/vehicles/${inspectingVehicle.id}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className={styles.vehicleDrawerSecondaryBtn}
                                            >
                                                <ExternalLink size={15} />
                                                {inspectingVehicle.status === 'active'
                                                    ? 'View Live in Public Fleet ↗'
                                                    : 'Preview Public Listing ↗'}
                                            </Link>
                                        </div>
                                    </div>
                                </>
                            );
                        })()}
                    </aside>
                </>
            )}

</main>
    );
}
