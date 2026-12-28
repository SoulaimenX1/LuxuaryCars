import { SITE_CONTACT } from './site-contact';

export interface SiteSettings {
    paymentHoldWindowHours: number;
    supercarMinAge: number;
    hypercarMinAge: number;
    minLicenceYears: number;
    showroomOpensAt: string;
    showroomClosesAt: string;
    supportPhone: string;
    supportEmail: string;
    displayCurrency: string;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
    paymentHoldWindowHours: 24,
    supercarMinAge: 25,
    hypercarMinAge: 28,
    minLicenceYears: 2,
    showroomOpensAt: '09:00',
    showroomClosesAt: '18:00',
    supportPhone: SITE_CONTACT.phone,
    supportEmail: SITE_CONTACT.email,
    displayCurrency: 'EUR',
};

export function openingHoursLabel(settings: SiteSettings): string {
    return `Every day · ${settings.showroomOpensAt} – ${settings.showroomClosesAt}`;
}

export function phoneHref(phone: string): string {
    return phone.replace(/[^\d+]/g, '');
}

/** "48 hours", "1 hour" */
export function paymentWindow(settings: SiteSettings): string {
    const hours = settings.paymentHoldWindowHours;
    return `${hours} hour${hours === 1 ? '' : 's'}`;
}
