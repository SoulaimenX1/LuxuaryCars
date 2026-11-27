'use client';

import {
    Bell,
    CalendarCheck,
    CalendarDays,
    Car,
    CreditCard,
    History as HistoryIcon,
    Key,
    LayoutDashboard,
    RotateCcw,
    Settings,
    ShieldCheck,
    TrendingUp,
    Users,
    Wrench,
} from 'lucide-react';
import Link from 'next/link';
import NotificationBell from '@/components/notification-bell';
import { notifyAuthChanged } from '@/components/site-chrome';
import ThemeToggle from '@/components/theme-toggle';
import {
    AdminElevationBadge,
    AdminReadOnlyBanner,
    AdminStepUpProvider,
} from '@/components/admin/AdminStepUpProvider';
import { usePathname, useRouter } from 'next/navigation';
import {
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';

import { useToast } from '@/components/toast';

import styles from './admin-layout.module.css';

// ==========================================================
// TYPES
// ==========================================================

interface AuthUser {
    id?: string;
    email?: string;
    firstName?: string;
    lastName?: string;
    role?: string;
    status?: string;
}

interface AuthResponse {
    user?: AuthUser;
    id?: string;
    email?: string;
    firstName?: string;
    lastName?: string;
    role?: string;
    status?: string;
}

// ==========================================================
// PROPS
// ==========================================================

interface AdminLayoutProps {
    children: ReactNode;
}

// ==========================================================
// NAVIGATION ADMIN
// ==========================================================

const navigation = [
    {
        href: '/admin',
        label: 'Dashboard',
        section: 'Command',
        icon: LayoutDashboard,
    },
    {
        href: '/admin/vehicles',
        label: 'Fleet management',
        section: 'Fleet & Allocation',
        icon: Car,
    },
    {
        href: '/admin/availability',
        label: 'Availability calendar',
        section: 'Fleet & Allocation',
        icon: CalendarDays,
    },
    {
        href: '/admin/maintenance',
        label: 'Maintenance',
        section: 'Fleet & Allocation',
        icon: Wrench,
    },
    {
        href: '/admin/customers',
        label: 'Customers',
        section: 'Clients & Ledger',
        icon: Users,
    },
    {
        href: '/admin/reservations',
        label: 'Reservations',
        section: 'Clients & Ledger',
        icon: CalendarCheck,
    },
    {
        href: '/admin/finance',
        label: 'Payments & Revenue',
        section: 'Clients & Ledger',
        icon: CreditCard,
    },
    {
        href: '/admin/rentals',
        label: 'Active rentals',
        section: 'Clients & Ledger',
        icon: Key,
    },
    {
        href: '/admin/returns',
        label: 'Returns & deposits',
        section: 'Clients & Ledger',
        icon: RotateCcw,
    },
    {
        href: '/admin/history',
        label: 'History & Logs',
        section: 'Clients & Ledger',
        icon: HistoryIcon,
    },
    {
        href: '/admin/pricing',
        label: 'Pricing & Intelligence',
        section: 'Governance & Trust',
        icon: TrendingUp,
    },
    {
        href: '/admin/notifications',
        label: 'Notifications',
        section: 'Governance & Trust',
        icon: Bell,
    },
    {
        href: '/admin/security',
        label: 'Security & Passkeys',
        section: 'Governance & Trust',
        icon: ShieldCheck,
    },
    {
        href: '/admin/settings',
        label: 'Platform settings',
        section: 'Governance & Trust',
        icon: Settings,
    },
] as const;

const NAV_SECTIONS = [
    'Command',
    'Fleet & Allocation',
    'Clients & Ledger',
    'Governance & Trust',
] as const;

// ==========================================================
// ADMIN LAYOUT
// ==========================================================

export default function AdminLayout({
    children,
}: AdminLayoutProps) {
    const router = useRouter();
    const pathname = usePathname();

    const [user, setUser] =
        useState<AuthUser | null>(null);

    const [checkingSession, setCheckingSession] =
        useState(true);

    const [loggingOut, setLoggingOut] =
        useState(false);

    const [mobileNavOpen, setMobileNavOpen] =
        useState(false);

    const [prevPathname, setPrevPathname] = useState(pathname);
    if (pathname !== prevPathname) {
        setPrevPathname(pathname);
        setMobileNavOpen(false);
    }

    const lastSessionCheckRef = useRef<number>(0);
    const verifiedUserRef = useRef<AuthUser | null>(null);

    const toast = useToast();

    // ========================================================
    // VÉRIFIER LA SESSION ADMIN
    // ========================================================

    useEffect(() => {
        let cancelled = false;
        const SESSION_REVALIDATE_MS = 60_000;

        async function checkSession() {
            const cachedUser = verifiedUserRef.current;
            const isCacheFresh =
                cachedUser !== null &&
                Date.now() - lastSessionCheckRef.current < SESSION_REVALIDATE_MS;

            if (isCacheFresh) {
                if (cachedUser.role === 'staff' && pathname === '/admin') {
                    router.replace('/admin/rentals');
                    return;
                }
                if (!cancelled) {
                    setCheckingSession(false);
                }
                return;
            }

            try {
                const response = await fetch(
                    '/api/auth/me',
                    {
                        method: 'GET',
                        cache: 'no-store',
                    },
                );

                if (!response.ok) {
                    verifiedUserRef.current = null;
                    lastSessionCheckRef.current = 0;
                    router.replace('/login');
                    return;
                }

                const data: AuthResponse =
                    await response.json();

                const authenticatedUser: AuthUser =
                    data.user ?? data;

                if (
                    authenticatedUser.role !== 'admin' &&
                    authenticatedUser.role !== 'staff'
                ) {
                    verifiedUserRef.current = null;
                    lastSessionCheckRef.current = 0;
                    router.replace('/account');
                    return;
                }

                verifiedUserRef.current = authenticatedUser;
                lastSessionCheckRef.current = Date.now();

                if (authenticatedUser.role === 'staff' && pathname === '/admin') {
                    router.replace('/admin/rentals');
                    return;
                }

                if (!cancelled) {
                    setUser(authenticatedUser);
                    setCheckingSession(false);
                }
            } catch {
                router.replace('/login');
            }
        }

        void checkSession();

        return () => {
            cancelled = true;
        };
    }, [router, pathname]);

    // ========================================================
    // DÉCONNEXION
    // ========================================================

    async function logout() {
        if (loggingOut) {
            return;
        }

        setLoggingOut(true);

        try {
            const response = await fetch('/api/auth/logout', {
                method: 'POST',
            });

            if (!response.ok) {
                throw new Error('Logout failed.');
            }

            toast.success('You have been signed out.', 'Session');
        } catch {
            toast.error(
                'Unable to sign out. Please try again.',
                'Session',
            );
        } finally {
            notifyAuthChanged();
            router.replace('/login');
            router.refresh();
        }
    }

    // ========================================================
    // DÉTERMINER LE LIEN ACTIF
    // ========================================================

    function isActive(href: string): boolean {
        if (href === '/admin') {
            return pathname === '/admin';
        }

        return pathname.startsWith(href);
    }

    // ========================================================
    // ÉCRAN DE VÉRIFICATION
    // ========================================================

    if (checkingSession) {
        return (
            <div className={styles.sessionScreen} suppressHydrationWarning>
                <div className={styles.sessionMark} suppressHydrationWarning>
                    LC
                </div>

                <p suppressHydrationWarning>
                    Verifying session
                </p>
            </div>
        );
    }

    const staffAllowedHrefs = new Set<string>([
        '/admin/reservations',
        '/admin/rentals',
        '/admin/returns',
        '/admin/availability',
        '/admin/notifications',
        '/admin/security',
    ]);
    const visibleNavigation =
        user?.role === 'staff'
            ? navigation.filter((item) => staffAllowedHrefs.has(item.href))
            : navigation;
    const navGroups = NAV_SECTIONS.map((section) => ({
        section,
        items: visibleNavigation.filter((item) => item.section === section),
    })).filter((group) => group.items.length > 0);
    const activeNavItem = visibleNavigation.find((item) => isActive(item.href)) ?? visibleNavigation[0];

    // ========================================================
    // INTERFACE ADMIN
    // ========================================================

    return (
        <AdminStepUpProvider userEmail={user?.email ?? ''}>
        <div className={styles.shell} data-admin-portal="true" suppressHydrationWarning>
            <a href="#admin-main-content" className={styles.skipLink}>
                Skip to main content
            </a>

            {/* MOBILE NAV OVERLAY */}
            {mobileNavOpen && (
                <div
                    className={styles.mobileNavOverlay}
                    onClick={() => setMobileNavOpen(false)}
                    aria-hidden="true"
                />
            )}

            {/* ================================================= */}
            {/* SIDEBAR ADMIN                                   */}
            {/* ================================================= */}

            <aside className={`${styles.sidebar} ${mobileNavOpen ? styles.sidebarOpen : ''}`}>

                {/* HEADER FIXE SIDEBAR */}
                <div className={styles.sidebarTop}>
                    {/* LOGO OFFICIEL */}
                    <div className={styles.identity}>
                        <Link
                            href="/admin"
                            className={styles.logo}
                            aria-label="Luxury Cars Admin Home"
                        >
                            LC
                        </Link>

                        <div>
                            <strong>
                                LUXURY CARS
                            </strong>

                            <span>
                                ADMINISTRATION
                            </span>
                        </div>
                    </div>
                </div>

                {/* NAVIGATION SCROLLABLE INDÉPENDANTE */}
                <nav className={styles.navigation} aria-label="Admin Navigation">
                    {navGroups.map((group) => (
                        <div key={group.section} className={styles.navGroup}>
                            <span className={styles.navGroupLabel}>{group.section}</span>
                            {group.items.map((item) => {
                                const Icon = item.icon;
                                const active = isActive(item.href);
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className={active ? styles.activeLink : styles.navLink}
                                    >
                                        <span className={styles.navIconWrapper} aria-hidden="true">
                                            <Icon size={15} strokeWidth={active ? 2.2 : 1.8} />
                                        </span>

                                        <span className={styles.navLabel}>
                                            {item.label}
                                        </span>
                                    </Link>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                {/* BAS DE SIDEBAR ANCRÉ SANS TRONCATURE */}
                <div className={styles.sidebarFooter}>

                    <div className={styles.adminAccount}>
                        <span
                            className={styles.avatar}
                        >
                            {user?.firstName
                                ?.charAt(0)
                                .toUpperCase() ??
                                user?.email
                                    ?.charAt(0)
                                    .toUpperCase() ??
                                'A'}
                        </span>

                        <div>
                            <strong>
                                {user?.firstName
                                    ? `${user.firstName}${user.lastName ? ` ${user.lastName}` : ''}`
                                    : 'Administrator'}
                            </strong>

                            <span title={user?.email ?? undefined}>
                                {user?.email ??
                                    'Admin account'}
                            </span>
                        </div>
                    </div>

                    <Link
                        href="/"
                        className={styles.publicLink}
                    >
                        <span>
                            ↗
                        </span>

                        View public website
                    </Link>

                    <button
                        type="button"
                        onClick={logout}
                        disabled={loggingOut}
                        className={styles.logout}
                    >
                        <span>
                            ⏻
                        </span>

                        {loggingOut
                            ? 'Signing out...'
                            : 'Sign out'}
                    </button>

                </div>

            </aside>

            {/* ================================================= */}
            {/* CONTENU ADMIN                                    */}
            {/* ================================================= */}

            <section className={styles.main}>

                {/* TOP BAR EXÉCUTIF */}
                <div className={styles.topbar}>
                    <div className={styles.topbarLeft}>
                        {/* Mobile Navigation Drawer Trigger */}
                        <button
                            type="button"
                            className={styles.mobileNavToggle}
                            onClick={() => setMobileNavOpen((prev) => !prev)}
                            aria-label="Toggle navigation menu"
                            aria-expanded={mobileNavOpen}
                        >
                            <span className={styles.hamburgerLine} />
                            <span className={styles.hamburgerLine} />
                            <span className={styles.hamburgerLine} />
                        </button>

                        {activeNavItem && (
                            <span className={styles.topbarDeskChip}>
                                {activeNavItem.label}
                            </span>
                        )}
                    </div>

                    <div className={styles.topbarActions}>
                        <AdminElevationBadge />
                        {/* Cloche personnelle de l’administrateur. */}
                        <NotificationBell admin />
                        <ThemeToggle />
                    </div>
                </div>

                {/* PAGES ADMIN */}

                <AdminReadOnlyBanner />

                <div id="admin-main-content" tabIndex={-1} className={styles.content}>
                    {children}
                </div>

            </section>

        </div>
        </AdminStepUpProvider>
    );
}
