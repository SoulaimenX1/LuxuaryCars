import type { Metadata } from 'next';
import { ArrowUpRight, Clock, Mail, MapPin, Phone } from 'lucide-react';

import { SITE_CONTACT } from '@/lib/site-contact';
import { getSiteSettings } from '@/lib/site-settings';
import { openingHoursLabel, phoneHref } from '@/lib/site-settings-types';

import styles from './contact.module.css';

// ==========================================================
// CONTACT — LUXURY CARS
// ==========================================================
//
// Page publique de contact présentant l'agence unique de Budapest :
// adresse du siège / showroom, téléphone, email et horaires.
// ==========================================================

export const metadata: Metadata = {
    title: 'Contact',
    description:
        'Contact LUXURY CARS in Budapest, Hungary — telephone, email, opening hours and our showroom.',
};

export default async function ContactPage() {
    const settings = await getSiteSettings();

    return (
        <main className={styles.page}>

            <section className={styles.hero}>
                <div className={styles.heroInner}>
                    <p className={styles.eyebrow}>
                        GET IN TOUCH
                    </p>

                    <h1>
                        Speak with
                        <em> the maison</em>
                    </h1>

                    <p className={styles.lead}>
                        Budapest showroom · Private appointments.
                    </p>
                </div>
            </section>

            <section className={styles.container}>
                <div className={styles.cardGrid}>

                    <article className={styles.card}>
                        <div className={styles.cardHead}>
                            <span className={styles.iconBox} aria-hidden="true">
                                <MapPin size={17} strokeWidth={1.6} />
                            </span>
                            <span className={styles.cardLabel}>
                                HEAD OFFICE
                            </span>
                        </div>

                        <h2>{SITE_CONTACT.legalName}</h2>

                        <p className={styles.cardBody}>
                            {SITE_CONTACT.addressLine}
                            <br />
                            {SITE_CONTACT.postalCode}{' '}
                            {SITE_CONTACT.city}
                            <br />
                            {SITE_CONTACT.country}
                        </p>

                        <a
                            className={styles.cardLink}
                            href={SITE_CONTACT.mapUrl}
                            target="_blank"
                            rel="noreferrer"
                        >
                            Open in maps
                            <ArrowUpRight size={14} strokeWidth={1.8} />
                        </a>
                    </article>

                    <article className={styles.card}>
                        <div className={styles.cardHead}>
                            <span className={styles.iconBox} aria-hidden="true">
                                <Phone size={17} strokeWidth={1.6} />
                            </span>
                            <span className={styles.cardLabel}>
                                TELEPHONE
                            </span>
                        </div>

                        <h2>Call the team</h2>

                        <p className={styles.cardBody}>
                            <a
                                className={styles.inlineLink}
                                href={`tel:${phoneHref(settings.supportPhone)}`}
                            >
                                {settings.supportPhone}
                            </a>
                        </p>
                    </article>

                    <article className={styles.card}>
                        <div className={styles.cardHead}>
                            <span className={styles.iconBox} aria-hidden="true">
                                <Mail size={17} strokeWidth={1.6} />
                            </span>
                            <span className={styles.cardLabel}>
                                EMAIL
                            </span>
                        </div>

                        <h2>Write to us</h2>

                        <p className={styles.cardBody}>
                            <a
                                className={styles.inlineLink}
                                href={`mailto:${settings.supportEmail}`}
                            >
                                {settings.supportEmail}
                            </a>
                        </p>
                    </article>

                    <article className={styles.card}>
                        <div className={styles.cardHead}>
                            <span className={styles.iconBox} aria-hidden="true">
                                <Clock size={17} strokeWidth={1.6} />
                            </span>
                            <span className={styles.cardLabel}>
                                OPENING HOURS
                            </span>
                        </div>

                        <h2>{openingHoursLabel(settings)}</h2>
                    </article>

                </div>
            </section>

        </main>
    );
}
