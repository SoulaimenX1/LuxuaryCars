'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useEffect,
  useState,
} from 'react';
import {
  ArrowRight,
  UserCheck,
  AlertTriangle,
  CalendarCheck,
  CreditCard,
  KeyRound,
  ShieldCheck,
  Car,
  Headphones,
} from 'lucide-react';

import styles from './account.module.css';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { EmailVerificationNotice } from '@/components/email-verification-notice';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import { accountRentalsUrl, accountReservationsUrl, loginUrl } from '@/lib/deep-links';

// ==========================================================
// TYPES
// ==========================================================

interface AuthenticatedUser {
  id?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string | null;
  role?: string;
  status?: string;
}

interface QuickReservation {
  id: string;
  reservationNumber: string;
  vehicleId: string;
  vehicleName?: string;
  brandId?: string | null;
  brandName?: string;
  modelName?: string;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  pickupAt: string;
  returnAt: string;
  status: string;
}

interface QuickRental {
  id: string;
  contractNumber: string;
  reservationNumber: string;
  vehicleName: string;
  brandId?: string | null;
  brandName?: string;
  modelName?: string;
  brandLogoUrl?: string | null;
  licensePlate: string;
  status: 'active' | 'returned' | 'closed';
  startedAt: string;
  expectedReturnAt: string;
  imageUrl?: string | null;
  isOverdue: boolean;
}

function formatDate(val: string | null | undefined): string {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? val
    : d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
}

// ==========================================================
// CUSTOMER DASHBOARD PAGE
// ==========================================================

export default function AccountPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [licenceMissing, setLicenceMissing] = useState(false);

  // Real-time live counts and active items
  const [reservationsCount, setReservationsCount] = useState<number | null>(null);
  const [rentalsCount, setRentalsCount] = useState<number | null>(null);
  const [activeRental, setActiveRental] = useState<QuickRental | null>(null);
  const [upcomingReservation, setUpcomingReservation] = useState<QuickReservation | null>(null);

  // ======================================================
  // SESSION & DATA LOADING
  // ======================================================

  useEffect(() => {
    let active = true;

    async function loadAccountData() {
      try {
        const response = await fetch('/api/auth/me', {
          method: 'GET',
          cache: 'no-store',
        });

        if (response.status === 401) {
          router.replace(loginUrl('/account'));
          return;
        }

        if (!response.ok) {
          throw new Error('Unable to retrieve account.');
        }

        const data: AuthenticatedUser = await response.json();

        if (!data || typeof data.email !== 'string') {
          throw new Error('Invalid account response.');
        }

        if (data.role === 'admin') {
          router.replace('/admin');
          return;
        }

        if (data.role === 'staff') {
          router.replace('/admin/rentals');
          return;
        }

        if (data.role !== 'customer') {
          router.replace('/login');
          return;
        }

        if (active) {
          setUser(data);
          }

        // The session does not carry the phone number: read it from the profile.
        try {
          const contactResponse = await fetch('/api/profile', { cache: 'no-store' });
          if (contactResponse.ok) {
            const contact = (await contactResponse.json()) as { phone?: string | null };
            if (active && contact.phone) setUser({ ...data, phone: contact.phone });
          }
        } catch {
          // Non-blocking
        }

        // Verify licence profile
        try {
          const profileResponse = await fetch('/api/customer-profile', {
            method: 'GET',
            cache: 'no-store',
          });
          if (active) {
            setLicenceMissing(profileResponse.status === 404);
          }
        } catch {
          // Non-blocking
        }

        // Fetch real reservations
        try {
          const resResponse = await fetch('/api/reservations', {
            method: 'GET',
            cache: 'no-store',
          });
          if (resResponse.ok) {
            const list: unknown = await resResponse.json();
            if (active && Array.isArray(list)) {
              setReservationsCount(list.length);
              const items = list as QuickReservation[];
              // The next car to collect comes first.
              const firstActive = items
                .filter((r) =>
                  ['confirmed', 'awaiting_payment', 'pending', 'active_rental'].includes(r.status),
                )
                .sort((a, b) => Date.parse(a.pickupAt) - Date.parse(b.pickupAt))[0];
              setUpcomingReservation(firstActive || items[0] || null);
            }
          }
        } catch {
          // Non-blocking
        }

        // Fetch real rentals
        try {
          const rentalsResponse = await fetch('/api/rentals/me', {
            method: 'GET',
            cache: 'no-store',
          });
          if (rentalsResponse.ok) {
            const list: unknown = await rentalsResponse.json();
            if (active && Array.isArray(list)) {
              const items = list as QuickRental[];
              const ongoing = items.filter((r) => r.status === 'active');
              setRentalsCount(ongoing.length);
              setActiveRental(ongoing[0] || items[0] || null);
            }
          }
        } catch {
          // Non-blocking
        }
      } catch {
        if (active) {
          setError('Unable to load your account information.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadAccountData();

    return () => {
      active = false;
    };
  }, [router]);

  // ======================================================
  // LOADING & ERROR STATES
  // ======================================================

  if (loading) {
    return (
      <main className={styles.centerPage}>
        <div className={styles.loadingCard}>
          <span className={styles.loadingMark}>L</span>
          <p style={{ margin: 0, fontSize: 15, color: 'var(--muted-text)' }}>
            Accessing your private salon...
          </p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className={styles.centerPage}>
        <div className={styles.errorCard}>
          <span className={styles.eyebrow}>PRIVATE SALON</span>
          <h1 className={styles.title} style={{ fontSize: 28 }}>Account Unavailable</h1>
          <p style={{ color: 'var(--muted-text)', margin: '14px 0 24px' }}>
            {error || 'Unable to retrieve your customer credentials.'}
          </p>
          <Link href="/login" className={styles.primaryButton}>
            Return to Sign In
          </Link>
        </div>
      </main>
    );
  }

  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ') || 'Valued Client';
  const initials = `${user.firstName?.charAt(0) ?? ''}${user.lastName?.charAt(0) ?? ''}`.toUpperCase() || 'LC';
  const firstName = user.firstName || 'Client';
  const hour = typeof window !== 'undefined' ? new Date().getHours() : 12;
  const timeGreeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const serviceTiles = [
    {
      href: '/account/reservations',
      title: 'My Reservations',
      description: 'Dossiers & deadlines',
      icon: CalendarCheck,
      badge:
        reservationsCount !== null
          ? {
              label: `${reservationsCount} ${reservationsCount === 1 ? 'Booking' : 'Bookings'}`,
              tone: 'gold' as const,
            }
          : null,
    },
    {
      href: '/account/payments',
      title: 'Payments & Deposits',
      description: 'Payments & receipts',
      icon: CreditCard,
      badge: null,
    },
    {
      href: '/account/rentals',
      title: 'My Rentals',
      description: 'Contracts & inspections',
      icon: KeyRound,
      badge:
        rentalsCount !== null && rentalsCount > 0
          ? { label: `${rentalsCount} Active`, tone: 'active' as const }
          : null,
    },
    {
      href: '/account/profile',
      title: 'Profile & Licence',
      description: 'Identity & verification',
      icon: ShieldCheck,
      badge: licenceMissing
        ? { label: 'Required', tone: 'warn' as const }
        : null,
    },
    {
      href: '/vehicles',
      title: 'Browse Fleet',
      description: 'Showroom collection',
      icon: Car,
      badge: null,
    },
    {
      href: '/contact',
      title: 'Contact Desk',
      description: 'Showroom hours & phone',
      icon: Headphones,
      badge: null,
    },
  ];

  return (
    <main className={styles.page}>
      <div className={styles.dashboard}>

        {/* ================================================= */}
        {/* HERO GREETING & MEMBERSHIP CARD                   */}
        {/* ================================================= */}

        <section className={styles.intro}>
          <div className={styles.introText}>
            <h1 className={styles.title}>{timeGreeting}, {firstName}</h1>
          </div>

          <div className={styles.customerBadge}>
            <span className={styles.avatar}>{initials}</span>
            <div className={styles.customerMeta}>
              <strong className={styles.customerName}>{fullName}</strong>
              <span className={styles.customerEmail}>{user.email}</span>
            </div>
          </div>
        </section>

        {/* ================================================= */}
        {/* DRIVING LICENCE REQUIRED ALERT                    */}
        {/* ================================================= */}

        <EmailVerificationNotice />

        {licenceMissing && (
          <section className={styles.licenceBanner} role="alert">
            <div className={styles.licenceText}>
              <span className={styles.licenceEyebrow}>
                <AlertTriangle size={14} style={{ display: 'inline', marginRight: 6 }} />
                Driving Licence Required
              </span>
              <h2 className={styles.licenceTitle}>Add your driving licence</h2>
              <p className={styles.licenceDesc}>
                It takes one minute. You need it to book a car.
              </p>
            </div>

            <Link href="/account/profile" className={styles.licenceCta}>
              Add my driving licence <ArrowRight size={14} />
            </Link>
          </section>
        )}

        {/* ================================================= */}
        {/* SPOTLIGHT HUB: RESERVATIONS & RENTALS QUICK ACCESS*/}
        {/* ================================================= */}

        <section className={styles.hubSection} aria-label="Active Portfolio Spotlight">
          <div className={styles.sectionTitle}>
            <h2 className={styles.sectionHeading}>Active Journey &amp; Portfolio</h2>
          </div>

          <div className={styles.hubGrid}>
            {/* Spotlight Card 1: My Reservations */}
            <div className={styles.hubCard}>
              <div className={styles.hubCardHeader}>
                <div>
                  <span className={styles.sectionEyebrow}>RESERVATIONS HUB</span>
                  <h3 className={styles.hubCardTitle}>Booking Portfolio</h3>
                </div>
                <span
                  className={`${styles.hubStatusPill} ${
                    upcomingReservation?.status === 'confirmed'
                      ? styles.ready
                      : upcomingReservation?.status === 'awaiting_payment'
                      ? styles.active
                      : styles.neutral
                  }`}
                >
                  {upcomingReservation
                    ? upcomingReservation.status.replaceAll('_', ' ')
                    : 'Portfolio Ready'}
                </span>
              </div>

              <div className={styles.hubCardBody}>
                {upcomingReservation ? (
                  <div className={styles.hubSnippetBox}>
                    <VehicleThumbnail
                      imageUrl={upcomingReservation.imageUrl}
                      brandName={upcomingReservation.brandName}
                      modelName={upcomingReservation.modelName ?? upcomingReservation.vehicleName}
                      variant="compact"
                      size="md"
                    />
                    <div className={styles.hubSnippetText}>
                      <h4 className={styles.hubSnippetTitle} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <VehicleBrandLogo
                          brandName={upcomingReservation.brandName}
                          brandLogoUrl={upcomingReservation.brandLogoUrl}
                          size={18}
                        />
                        <span>{upcomingReservation.vehicleName || 'Supercar Booking'}</span>
                      </h4>
                      <p className={styles.hubSnippetSub}>
                        Pickup: {formatDate(upcomingReservation.pickupAt)} · Ref:{' '}
                        {upcomingReservation.reservationNumber}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className={styles.hubEmptyLine}>No active bookings.</p>
                )}

                <div className={styles.hubStatRow}>
                  <div className={styles.hubStatItem}>
                    <span className={styles.hubStatNum}>{reservationsCount ?? 0}</span>
                    <span className={styles.hubStatLabel}>Total Bookings</span>
                  </div>
                  <div className={styles.hubStatItem}>
                    <span className={styles.hubStatNum}>
                      {upcomingReservation && upcomingReservation.status === 'confirmed'
                        ? '1 Held'
                        : upcomingReservation && upcomingReservation.status === 'awaiting_payment'
                        ? '1 Due'
                        : upcomingReservation?.status === 'active_rental' || upcomingReservation?.status === 'converted'
                        ? 'On the road'
                        : upcomingReservation?.status === 'pending'
                        ? 'In review'
                        : 'None open'}
                    </span>
                    <span className={styles.hubStatLabel}>Primary Status</span>
                  </div>
                </div>
              </div>

              <Link
                href={upcomingReservation ? accountReservationsUrl({ reservationId: upcomingReservation.id }) : '/account/reservations'}
                className={styles.hubCta}
              >
                <span>{upcomingReservation ? `Open ${upcomingReservation.reservationNumber}` : 'Manage My Reservations'}</span>
                <ArrowRight size={14} />
              </Link>
            </div>

            {/* Spotlight Card 2: My Rentals */}
            <div className={styles.hubCard}>
              <div className={styles.hubCardHeader}>
                <div>
                  <span className={styles.sectionEyebrow}>RENTALS HUB</span>
                  <h3 className={styles.hubCardTitle}>Fleet in Custody</h3>
                </div>
                <span
                  className={`${styles.hubStatusPill} ${
                    activeRental?.status === 'active'
                      ? activeRental.isOverdue
                        ? styles.danger
                        : styles.active
                      : styles.neutral
                  }`}
                >
                  {activeRental?.status === 'active'
                    ? activeRental.isOverdue
                      ? 'Overdue'
                      : 'Vehicle in Custody'
                    : 'No Active Vehicle'}
                </span>
              </div>

              <div className={styles.hubCardBody}>
                {activeRental ? (
                  <div className={styles.hubSnippetBox}>
                    <VehicleThumbnail
                      imageUrl={activeRental.imageUrl}
                      brandName={activeRental.brandName}
                      modelName={activeRental.modelName ?? activeRental.vehicleName}
                      variant="compact"
                      size="md"
                    />
                    <div className={styles.hubSnippetText}>
                      <h4 className={styles.hubSnippetTitle} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <VehicleBrandLogo
                          brandName={activeRental.brandName}
                          brandLogoUrl={activeRental.brandLogoUrl}
                          size={18}
                        />
                        <span>{activeRental.vehicleName}</span>
                      </h4>
                      <p className={styles.hubSnippetSub}>
                        Return: {formatDate(activeRental.expectedReturnAt)} · Contract:{' '}
                        {activeRental.contractNumber}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className={styles.hubEmptyLine}>No vehicle currently in custody.</p>
                )}

                <div className={styles.hubStatRow}>
                  <div className={styles.hubStatItem}>
                    <span className={styles.hubStatNum}>{rentalsCount ?? 0}</span>
                    <span className={styles.hubStatLabel}>Active Vehicles</span>
                  </div>
                  <div className={styles.hubStatItem}>
                    <span className={styles.hubStatNum}>
                      {activeRental ? 'Verified' : 'Ready'}
                    </span>
                    <span className={styles.hubStatLabel}>Contract State</span>
                  </div>
                </div>
              </div>

              <Link
                href={activeRental ? accountRentalsUrl({ rentalId: activeRental.id }) : '/account/rentals'}
                className={styles.hubCta}
              >
                <span>{activeRental ? `Open Contract ${activeRental.contractNumber}` : 'Access Rental Hub & Contract'}</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </section>

        {/* ================================================= */}
        {/* 6 SALON QUICK SERVICES (TILES)                    */}
        {/* ================================================= */}

        <section aria-labelledby="salon-services-heading">
          <div className={styles.sectionTitle}>
            <span className={styles.sectionEyebrow}>PRIVATE SERVICES</span>
            <h2 id="salon-services-heading" className={styles.sectionHeading}>
              Portfolio &amp; Management
            </h2>
          </div>

          <div className={styles.actionGrid}>
            {serviceTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <Link key={tile.href} href={tile.href} className={styles.actionCard}>
                  <div className={styles.actionCardTop}>
                    <span className={styles.actionIconBox}>
                      <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
                    </span>

                    <div className={styles.actionCardMeta}>
                      {tile.badge && (
                        <span
                          className={`${styles.actionBadge} ${
                            tile.badge.tone === 'active'
                              ? styles.actionBadgeActive
                              : tile.badge.tone === 'warn'
                              ? styles.actionBadgeWarn
                              : ''
                          }`}
                        >
                          {tile.badge.tone !== 'gold' && (
                            <span className={styles.actionBadgeDot} aria-hidden="true" />
                          )}
                          {tile.badge.label}
                        </span>
                      )}
                      <span className={styles.actionArrowBox} aria-hidden="true">
                        <ArrowRight size={15} strokeWidth={1.85} />
                      </span>
                    </div>
                  </div>

                  <div className={styles.actionBody}>
                    <h3 className={styles.actionTitle}>{tile.title}</h3>
                    <p className={styles.actionDesc}>{tile.description}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* ================================================= */}
        {/* DUAL DETAILS & FAST EDIT PROFILE SECTION          */}
        {/* ================================================= */}

        <section className={styles.dualSection} aria-label="Member profile and updates">

          {/* Member Summary Card */}
          <div className={styles.detailsCard}>
            <div>
              <div className={styles.memberHero}>
                <span className={styles.largeAvatar}>{initials}</span>
                <div className={styles.memberDetails}>
                  <h3 className={styles.memberFullName}>{fullName}</h3>
                  <span className={styles.memberSub}>{user.email}</span>
                </div>
              </div>

              <div className={styles.detailsGrid}>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>First Name</span>
                  <strong className={styles.detailValue}>{user.firstName || 'Not provided'}</strong>
                </div>

                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Last Name</span>
                  <strong className={styles.detailValue}>{user.lastName || 'Not provided'}</strong>
                </div>

                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Direct Phone</span>
                  <strong className={styles.detailValue}>{user.phone || 'Not provided'}</strong>
                </div>

                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Driving Licence</span>
                  {licenceMissing ? (
                    <strong className={`${styles.detailValue} ${styles.warnStatus}`}>
                      Required for Handover
                    </strong>
                  ) : (
                    <span className={styles.verifiedLicenceBadge}>
                      <UserCheck size={12} /> Verified &amp; On File
                    </span>
                  )}
                </div>

                {user.status && (
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>Standing</span>
                    <strong className={`${styles.detailValue} ${styles.activeStatus}`}>
                      {user.status}
                    </strong>
                  </div>
                )}
              </div>
            </div>

            <Link href="/account/profile" className={styles.profileButton}>
              <UserCheck size={14} /> Full Profile &amp; Verification →
            </Link>
          </div>

          

        </section>

      </div>
    </main>
  );
}
