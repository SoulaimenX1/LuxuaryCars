import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage from '@/components/legal-page';
import { SITE_CONTACT as contact } from '@/lib/site-contact';
import { getSiteSettings } from '@/lib/site-settings';
import { openingHoursLabel, phoneHref } from '@/lib/site-settings-types';

export const metadata: Metadata = {
  title: 'Terms and conditions',
  description: 'Who can rent, how booking, payment, deposits, cancellation and returns work at Luxury Cars.',
};

export default async function TermsPage() {
  const settings = await getSiteSettings();
  const { supercarMinAge, hypercarMinAge, minLicenceYears, paymentHoldWindowHours } = settings;

  return (
    <LegalPage title="Terms and conditions" updated="28 December 2026">
      <section>
        <h2>About these terms</h2>
        <p>
          They apply to accounts and bookings made on this website with {contact.legalName},{' '}
          {contact.addressLine}, {contact.postalCode} {contact.city}, {contact.country}. The rental
          agreement you sign at pickup completes them.
        </p>
      </section>
      <section id="driver">
        <h2>Who can rent</h2>
        <ul>
          <li>Drivers aged 18 or over, {supercarMinAge} or over for supercars and {hypercarMinAge} or over for hypercars.</li>
          <li>
            Drivers who have held a licence for at least {minLicenceYears}{' '}
            {minLicenceYears === 1 ? 'year' : 'years'}. It must stay valid until the car is returned.
          </li>
          <li>Only drivers named in the rental agreement may drive the car.</li>
        </ul>
      </section>
      <section>
        <h2>Booking and payment</h2>
        <p>
          Sending a request is free and does not confirm a booking. Our team checks the dates and your
          licence, then approves or declines it. Once approved, you have {paymentHoldWindowHours} hours to
          pay. After that, an unpaid booking is released.
        </p>
        <p>
          The booking is confirmed when we receive the payment. Prices are in euros and include the options
          shown before you send your request. Other currencies are indicative.
        </p>
      </section>
      <section>
        <h2>Security deposit</h2>
        <p>
          The deposit is separate from the rental price and is shown before you book. We settle it after the
          return inspection. If we keep part of it, for example for damage, missing fuel, extra mileage or a
          fine, we tell you the amount and the reason.
        </p>
      </section>
      <section>
        <h2>Cancellation and no-show</h2>
        <p>
          You can cancel an unpaid booking for free from <Link href="/account/reservations">your account</Link>.
          If you cancel a paid booking or do not collect the car, we review your case and tell you by email how
          much of the rental and the deposit is refunded.
        </p>
        <p>This does not limit any refund that the law gives you.</p>
      </section>
      <section>
        <h2>Pickup and return</h2>
        <p>
          Cars are collected and returned at our showroom, {openingHoursLabel(settings).toLowerCase()}, unless our team has agreed a delivery with you. Bring your driving
          licence, an identity document and your pickup code. Return the car on time, with the same fuel or
          battery level. Any fees for lateness, fuel or extra mileage are shown before you send your request.
        </p>
      </section>
      <section>
        <h2>Using the car</h2>
        <p>
          Racing, track use, off-road driving, sub-renting and driving under the influence of alcohol or drugs
          are forbidden. You are responsible for traffic fines, tolls and parking during the rental. Tell us
          at once about any accident, damage or theft.
        </p>
      </section>
      <section>
        <h2>Your account</h2>
        <p>
          Give correct details and keep your password private. We may suspend an account used for fraud or
          that puts people or cars at risk. Our <Link href="/privacy">privacy policy</Link> explains how we use your data.
        </p>
      </section>
      <section>
        <h2>Law and questions</h2>
        <p>
          Hungarian law applies. If you are a consumer, you keep the protection given by the law of the country
          where you live. Contact us first with any complaint:{' '}
          <a href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a> or{' '}
          <a href={`tel:${phoneHref(settings.supportPhone)}`}>{settings.supportPhone}</a>.
        </p>
      </section>
    </LegalPage>
  );
}
