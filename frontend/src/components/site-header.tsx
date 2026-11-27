'use client';

import Link from 'next/link';
import {
    usePathname,
    useRouter,
} from 'next/navigation';
import {
    useState,
} from 'react';
import { Menu, X } from 'lucide-react';

import type { SessionUser } from '@/lib/server-auth';
import NotificationBell from './notification-bell';
import ThemeToggle from './theme-toggle';
import CurrencySelector from './currency-selector';
import { notifyAuthChanged } from './site-chrome';
import { useToast } from './toast';

import styles from './site-chrome.module.css';

const NAVIGATION = [
    { href: '/', label: 'Home' },
    { href: '/vehicles', label: 'Fleet' },
    { href: '/contact', label: 'Contact' },
];

interface SiteHeaderProps {
    user?: SessionUser | null;
    onUserChange?: (user: SessionUser | null) => void;
}

export default function SiteHeader({
    user = null,
    onUserChange,
}: SiteHeaderProps) {
    const pathname = usePathname();
    const router = useRouter();

    const [signingOut, setSigningOut] =
        useState(false);
    const [menuOpenedPathname, setMenuOpenedPathname] =
        useState<string | null>(null);
    const mobileMenuOpen = menuOpenedPathname === pathname;
    const setMobileMenuOpen = (
        next: boolean | ((prev: boolean) => boolean),
    ) => {
        setMenuOpenedPathname((current) => {
            const wasOpen = current === pathname;
            const shouldOpen =
                typeof next === 'function' ? next(wasOpen) : next;
            return shouldOpen ? pathname : null;
        });
    };

    const toast = useToast();

    async function handleLogout() {
        setSigningOut(true);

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
            onUserChange?.(null);
            notifyAuthChanged();
            setSigningOut(false);
            router.push('/');
            router.refresh();
        }
    }

    function isActive(href: string): boolean {
        if (href === '/') {
            return pathname === '/';
        }

        return pathname?.startsWith(href) ?? false;
    }

    const isAdmin = user?.role === 'admin';
    const isStaff = user?.role === 'staff';
    const isCustomer = user?.role === 'customer';

    return (
        <header className={styles.header}>
            <div className={styles.headerInner}>

                <Link
                    href="/"
                    className={styles.brand}
                >
                    <span className={styles.brandText}>
                        <strong>
                            LUXURY
                            <em> CARS</em>
                        </strong>

                        <small>
                            PREMIUM CAR RENTAL
                        </small>
                    </span>
                </Link>

                <nav className={styles.navigation} aria-label="Primary navigation">
                    {NAVIGATION.map((item) => (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={
                                isActive(item.href)
                                    ? styles.activeLink
                                    : undefined
                            }
                        >
                            {item.label}
                        </Link>
                    ))}
                </nav>

                <div className={styles.headerActions}>
                    {user && (
                        <NotificationBell admin={isAdmin || isStaff} />
                    )}

                    {!isAdmin && !isStaff && (
                        <span className={styles.headerCurrencyWrap}>
                            <CurrencySelector />
                        </span>
                    )}
                    <ThemeToggle />

                    <div className={styles.desktopAuthGroup}>
                        {isAdmin && (
                            <>
                                <Link
                                    href="/admin"
                                    className={styles.adminDashboardButton}
                                >
                                    Admin dashboard
                                </Link>

                                <button
                                    type="button"
                                    className={styles.signOut}
                                    onClick={handleLogout}
                                    disabled={signingOut}
                                >
                                    {signingOut
                                        ? 'Signing out...'
                                        : 'Sign out'}
                                </button>
                            </>
                        )}

                        {isStaff && (
                            <>
                                <Link
                                    href="/admin/rentals"
                                    className={styles.adminDashboardButton}
                                >
                                    Operations
                                </Link>

                                <button
                                    type="button"
                                    className={styles.signOut}
                                    onClick={handleLogout}
                                    disabled={signingOut}
                                >
                                    {signingOut
                                        ? 'Signing out...'
                                        : 'Sign out'}
                                </button>
                            </>
                        )}

                        {isCustomer && (
                            <>
                                <Link
                                    href="/account"
                                    className={
                                        pathname === '/account'
                                            ? styles.activeActionButton
                                            : styles.accountButton
                                    }
                                >
                                    My account
                                </Link>

                                <Link
                                    href="/account/reservations"
                                    className={
                                        pathname?.startsWith('/account/reservations')
                                            ? styles.activeActionButton
                                            : styles.accountButton
                                    }
                                >
                                    My reservations
                                </Link>

                                <Link
                                    href="/account/payments"
                                    className={
                                        pathname?.startsWith('/account/payments')
                                            ? styles.activeActionButton
                                            : styles.accountButton
                                    }
                                >
                                    My payments
                                </Link>

                                <button
                                    type="button"
                                    className={styles.signOut}
                                    onClick={handleLogout}
                                    disabled={signingOut}
                                >
                                    {signingOut
                                        ? 'Signing out...'
                                        : 'Sign out'}
                                </button>
                            </>
                        )}

                        {!user && (
                            <>
                                <Link
                                    href="/login"
                                    className={styles.signIn}
                                >
                                    Sign in
                                </Link>

                                <Link
                                    href="/register"
                                    className={
                                        styles.accountButton
                                    }
                                >
                                    Create account
                                </Link>
                            </>
                        )}
                    </div>

                    <button
                        type="button"
                        className={styles.mobileMenuToggle}
                        aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                        aria-expanded={mobileMenuOpen}
                        aria-controls="mobile-site-menu"
                        onClick={() => setMobileMenuOpen((prev) => !prev)}
                    >
                        {mobileMenuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
                    </button>
                </div>

            </div>

            {mobileMenuOpen && (
                <div id="mobile-site-menu" className={styles.mobileMenuDrawer}>
                    {!isAdmin && !isStaff && (
                        <div className={styles.mobileDrawerCurrency}>
                            <span className={styles.mobileDrawerPrefLabel}>Currency</span>
                            <CurrencySelector />
                        </div>
                    )}
                    <nav className={styles.mobileNavLinks} aria-label="Mobile navigation">
                        {NAVIGATION.map((item) => (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={
                                    isActive(item.href)
                                        ? styles.mobileActiveLink
                                        : styles.mobileNavLink
                                }
                                onClick={() => setMobileMenuOpen(false)}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </nav>

                    <div className={styles.mobileAuthActions}>
                        {isAdmin && (
                            <>
                                <Link
                                    href="/admin"
                                    className={styles.adminDashboardButton}
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    Admin dashboard
                                </Link>
                                <button
                                    type="button"
                                    className={styles.signOut}
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        handleLogout();
                                    }}
                                    disabled={signingOut}
                                >
                                    {signingOut ? 'Signing out...' : 'Sign out'}
                                </button>
                            </>
                        )}

                        {isStaff && (
                            <>
                                <Link
                                    href="/admin/rentals"
                                    className={styles.adminDashboardButton}
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    Operations
                                </Link>
                                <button
                                    type="button"
                                    className={styles.signOut}
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        handleLogout();
                                    }}
                                    disabled={signingOut}
                                >
                                    {signingOut ? 'Signing out...' : 'Sign out'}
                                </button>
                            </>
                        )}

                        {isCustomer && (
                            <>
                                <Link
                                    href="/account"
                                    className={
                                        pathname === '/account'
                                            ? styles.activeActionButton
                                            : styles.accountButton
                                    }
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    My account
                                </Link>
                                <Link
                                    href="/account/reservations"
                                    className={
                                        pathname?.startsWith('/account/reservations')
                                            ? styles.activeActionButton
                                            : styles.accountButton
                                    }
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    My reservations
                                </Link>
                                <Link
                                    href="/account/payments"
                                    className={
                                        pathname?.startsWith('/account/payments')
                                            ? styles.activeActionButton
                                            : styles.accountButton
                                    }
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    My payments
                                </Link>
                                <button
                                    type="button"
                                    className={styles.signOut}
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        handleLogout();
                                    }}
                                    disabled={signingOut}
                                >
                                    {signingOut ? 'Signing out...' : 'Sign out'}
                                </button>
                            </>
                        )}

                        {!user && (
                            <>
                                <Link
                                    href="/login"
                                    className={styles.accountButton}
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    Sign in
                                </Link>
                                <Link
                                    href="/register"
                                    className={styles.reservationsButton}
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    Create account
                                </Link>
                            </>
                        )}
                    </div>
                </div>
            )}
        </header>
    );
}

