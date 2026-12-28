import Link from 'next/link';

import type { SessionUser } from '@/lib/server-auth';
import { SITE_CONTACT } from '@/lib/site-contact';
import { openingHoursLabel, phoneHref } from '@/lib/site-settings-types';

import { useSiteSettings } from './site-settings-provider';

import styles from './site-chrome.module.css';

interface SiteFooterProps {
    user?: SessionUser | null;
}

export default function SiteFooter({ user = null }: SiteFooterProps) {
    const settings = useSiteSettings();
    const isAdmin = user?.role === 'admin';
    const isStaff = user?.role === 'staff';
    const isCustomer = user?.role === 'customer';

    return (
        <footer className={styles.footer}>
            <div className={styles.footerMain}>

                {/* En-tête éditorial du pied de page */}
                <div className={styles.footerBrandRow}>
                    <Link href="/" className={styles.footerBrandLink}>
                        <span className={styles.footerBrandTitle}>
                            LUXURY<em> CARS</em>
                        </span>
                    </Link>

                    <p className={styles.footerMotto}>
                        Single Budapest showroom · Direct delivery.
                    </p>
                </div>

                <div className={styles.footerDivider} />

                {/* Colonnes d'information */}
                <div className={styles.footerTop}>

                    <div className={styles.footerColumn}>
                        <strong>THE MAISON</strong>

                        <p className={styles.agencyAddress}>
                            <span>{SITE_CONTACT.legalName}</span>
                            <span>{SITE_CONTACT.addressLine}</span>
                            <span>{SITE_CONTACT.postalCode} {SITE_CONTACT.city}, {SITE_CONTACT.country}</span>
                        </p>

                        <div className={styles.agencyContact}>
                            <a href={`tel:${phoneHref(settings.supportPhone)}`} className={styles.contactItem}>
                                <span className={styles.contactIcon}>☎</span> {settings.supportPhone}
                            </a>
                            <a href={`mailto:${settings.supportEmail}`} className={styles.contactItem}>
                                <span className={styles.contactIcon}>✉</span> {settings.supportEmail}
                            </a>
                        </div>

                        <span className={styles.agencyHours}>
                            {openingHoursLabel(settings)}
                        </span>
                    </div>

                    <div className={styles.footerColumn}>
                        <strong>THE COLLECTION</strong>

                        <Link href="/">Home</Link>
                        <Link href="/vehicles">Our fleet</Link>
                        <Link href="/contact">Showroom &amp; Contact</Link>
                        <Link href="/vehicles?category=Supercar">Supercars &amp; GT</Link>
                    </div>

                    <div className={styles.footerColumn}>
                        {isAdmin || isStaff ? (
                            <>
                                <strong>ADMINISTRATION</strong>

                                <Link href="/admin">Admin dashboard</Link>
                                <Link href="/admin/reservations">Manage reservations</Link>
                                <Link href="/admin/finance">Payments &amp; ledger</Link>
                                <Link href="/admin/rentals">Active rentals</Link>
                                <Link href="/admin/returns">Returns &amp; deposits</Link>
                            </>
                        ) : isCustomer ? (
                            <>
                                <strong>CLIENT SALON</strong>

                                <Link href="/account">My account</Link>
                                <Link href="/account/reservations">My reservations</Link>
                                <Link href="/account/payments">My payments</Link>
                            </>
                        ) : (
                            <>
                                <strong>CLIENT SALON</strong>

                                <Link href="/login">Sign in</Link>
                                <Link href="/register">Create account</Link>
                            </>
                        )}
                    </div>

                </div>

            </div>

            {/* Barre de clôture */}
            <div className={styles.footerBottomWrap}>
                <div className={styles.footerBottom}>
                    <span>© 2026 LUXURY CARS · All rights reserved</span>

                    <span className={styles.footerBottomCenter}>
                        Budapest Showroom · {SITE_CONTACT.addressLine}
                    </span>

                    <span className={styles.footerLegal}>
                        <Link href="/terms">Terms</Link>
                        <Link href="/privacy">Privacy</Link>
                    </span>

                    <span>Prices recorded in EUR · Other currencies are indicative</span>
                </div>
            </div>
        </footer>
    );
}

