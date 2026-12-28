'use client';

import {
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
        section: '',
        icon: LayoutDashboard,
        help: '',
    },
    {
        href: '/admin/reservations',
        label: 'Reservations',
        section: 'Daily work',
        icon: CalendarCheck,
        help: 'Approve requests and follow every reservation.',
    },
    {
        href: '/admin/rentals',
        label: 'Cars on the road',
        section: 'Daily work',
        icon: Key,
        help: 'See which cars are out and when they are due back.',
    },
    {
        href: '/admin/returns',
        label: 'Returns',
        section: 'Daily work',
        icon: RotateCcw,
        help: 'Check a car back in and settle the deposit.',
    },
    {
        href: '/admin/availability',
        label: 'Calendar',
        section: 'Daily work',
        icon: CalendarDays,
        help: 'Pick a car to see its free days, or block dates.',
    },
    {
        href: '/admin/vehicles',
        label: 'Cars',
        section: 'Your cars',
        icon: Car,
        help: 'Add cars, change details and photos, and choose what the website shows.',
    },
    {
        href: '/admin/maintenance',
        label: 'Maintenance',
        section: 'Your cars',
        icon: Wrench,
        help: 'Take a car off the road for service and put it back when it is ready.',
    },
    {
        href: '/admin/pricing',
        label: 'Prices',
        section: 'Your cars',
        icon: TrendingUp,
        help: 'Set daily prices and the rules that change them.',
    },
    {
        href: '/admin/customers',
        label: 'Customers',
        section: 'Business',
        icon: Users,
        help: 'Find a customer, check their licence and see their reservations.',
    },
    {
        href: '/admin/finance',
        label: 'Payments',
        section: 'Business',
        icon: CreditCard,
        help: 'Confirm showroom payments and find receipts and invoices.',
    },
    {
        href: '/admin/history',
        label: 'History',
        section: 'Business',
        icon: HistoryIcon,
        help: 'Look up finished rentals and past activity.',
    },
    {
        href: '/admin/security',
        label: 'Security',
        section: 'Setup',
        icon: ShieldCheck,
        help: 'Manage how you sign in and confirm changes.',
    },
    {
        href: '/admin/settings',
        label: 'Settings',
        section: 'Setup',
        icon: Settings,
        help: 'Change how the business and website work.',
    },
] as const;

const NAV_SECTIONS = ['', 'Daily work', 'Your cars', 'Business', 'Setup'] as const;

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
    const activeNavItem = visibleNavigation.find((item) => isActive(item.href));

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
                                Administration
                            </span>
                        </div>
                    </div>
                </div>

                {/* NAVIGATION SCROLLABLE INDÉPENDANTE */}
                <nav className={styles.navigation} aria-label="Admin Navigation">
                    {navGroups.map((group) => (
                        <div key={group.section} className={styles.navGroup}>
                            {group.section && (
                                <span className={styles.navGroupLabel}>{group.section}</span>
                            )}
                            {group.items.map((item) => {
                                const Icon = item.icon;
                                const active = isActive(item.href);
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className={active ? styles.activeLink : styles.navLink}
                                        aria-current={active ? 'page' : undefined}
                                    >
                                        <span className={styles.navIconWrapper} aria-hidden="true">
                                            <Icon size={17} strokeWidth={active ? 2.2 : 1.8} />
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

                    <div className={styles.footerLinks}>
                    <Link
                        href="/"
                        className={styles.publicLink}
                    >
                        <span>
                            ↗
                        </span>

                        View website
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
                    {activeNavItem?.help && (
                        <div className={styles.guide}>
                            <p>{activeNavItem.help}</p>
                        </div>
                    )}
                    {children}
                </div>

            </section>

        </div>
        </AdminStepUpProvider>
    );
}
