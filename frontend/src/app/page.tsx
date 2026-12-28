import Link from 'next/link';
import { getServerSessionUser } from '@/lib/server-auth';
import { buildApiUrl } from '@/lib/api';
import type { VehicleItem } from '@/lib/catalog-types';
import { Price } from '@/components/currency-provider';

import {
  EDITORIAL_VIDEO,
  EXPERIENCE_VIDEO,
  HERO_VIDEO,
} from '@/lib/luxury-videos';

import LuxeVideo from '@/components/luxe-video';
import StageCar from '@/components/home/stage-cars';
import { pickStageCars } from '@/lib/stage-cars';
import HomeHighlights from '@/components/home/highlights';
import FleetBrandsStrip from '@/components/home/fleet-brands-strip';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';

import styles from './home.module.css';

// Voitures fixes des trois grandes scènes : haut, milieu et bas de page.
const STAGE_MODELS = ['DB12', 'Phantom', 'Dawn'] as const;

const categories = [
  { number: '01', title: 'Sports Cars', filter: 'Sports Car', fallbackNote: 'Precision handling' },
  { number: '02', title: 'Supercars', filter: 'Supercar', fallbackNote: 'Mid-engine icons' },
  { number: '03', title: 'Hypercars', filter: 'Hypercar', fallbackNote: 'Bespoke engineering' },
  { number: '04', title: 'Grand Touring', filter: 'Grand Tourer', fallbackNote: 'Effortless distance' },
  { number: '05', title: 'Luxury Sedans', filter: 'Luxury Sedan', fallbackNote: 'Chauffeur poise' },
  { number: '06', title: 'Luxury SUVs', filter: 'Luxury SUV', fallbackNote: 'Commanding presence' },
  { number: '07', title: 'Convertibles', filter: 'Convertible', fallbackNote: 'Open-top grand touring' },
  { number: '08', title: 'Electric Luxury', filter: 'Electric Luxury', fallbackNote: 'Silent performance' },
] as const;

const journeySteps = [
  { number: '01', title: 'Discover', description: 'Explore & compare the fleet.' },
  { number: '02', title: 'Select Dates', description: 'Lock live availability.' },
  { number: '03', title: 'Reserve', description: 'Verify licence & submit.' },
  { number: '04', title: 'Drive', description: 'Track status & collect.' },
] as const;

const faqs = [
  {
    question: 'How do I check vehicle availability?',
    answer: 'Select pickup and return dates on any vehicle page to view open slots in real time.',
  },
  {
    question: 'Is a driving licence required?',
    answer: 'Yes — your profile must hold valid licence details covering the full rental period.',
  },
  {
    question: 'Can I cancel a pending reservation?',
    answer: 'Yes, pending requests can be cancelled directly from My Reservations before pickup.',
  },
  {
    question: 'Is the security deposit separate from rental fees?',
    answer: 'Yes, the daily rate, estimated total, and refundable deposit are itemized separately.',
  },
  {
    question: 'Which currency is used for final billing?',
    answer: 'Display currencies use reference rates; all final totals and deposits settle in EUR.',
  },
  {
    question: 'When is my booking confirmed?',
    answer: 'Track approval and payment status live in My Reservations once submitted.',
  },
] as const;

function isVehicle(value: unknown): value is VehicleItem {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'brandName' in value &&
    typeof value.brandName === 'string' &&
    'modelName' in value &&
    typeof value.modelName === 'string' &&
    'dailyPrice' in value
  );
}

export default async function HomePage() {
  const sessionUser = await getServerSessionUser();
  const authenticated = Boolean(sessionUser);
  const isAdmin = sessionUser?.role === 'admin' || sessionUser?.role === 'staff';

  let fleetBrands: { name: string; logoUrl: string }[] = [];
  let catalogVehicles: VehicleItem[] = [];

  const [brandsResult, catalogResult] = await Promise.allSettled([
    fetch(buildApiUrl('/vehicles/brands?inFleet=true'), { cache: 'no-store' }),
    fetch(buildApiUrl('/vehicles/catalog'), { cache: 'no-store' }),
  ]);

  if (brandsResult.status === 'fulfilled' && brandsResult.value.ok) {
    try {
      const data: unknown = await brandsResult.value.json();
      if (Array.isArray(data)) {
        fleetBrands = data
          .filter(
            (b): b is { name: string; logoUrl: string } =>
              Boolean(b && typeof b === 'object' && 'logoUrl' in b && typeof b.logoUrl === 'string' && b.logoUrl.trim() !== ''),
          )
          .map((b) => ({ name: b.name, logoUrl: b.logoUrl }));
      }
    } catch {
      // Repli silencieux
    }
  }

  if (catalogResult.status === 'fulfilled' && catalogResult.value.ok) {
    try {
      const data: unknown = await catalogResult.value.json();
      if (Array.isArray(data)) {
        catalogVehicles = data.filter(isVehicle);
      }
    } catch {
      // Repli silencieux
    }
  }

  const [heroCar, experienceCar, editorialCar] = await pickStageCars(catalogVehicles, STAGE_MODELS);

  const categoryStats = new Map<
    string,
    { count: number; minDailyPrice: number; showcase: VehicleItem }
  >();
  for (const vehicle of catalogVehicles) {
    const rate = Number(vehicle.dailyPrice);
    const existing = categoryStats.get(vehicle.categoryName);
    if (existing) {
      existing.count += 1;
      if (vehicle.imageUrl && rate > Number(existing.showcase.dailyPrice)) {
        existing.showcase = vehicle;
      }
      if (Number.isFinite(rate) && rate > 0 && rate < existing.minDailyPrice) {
        existing.minDailyPrice = rate;
      }
    } else {
      categoryStats.set(vehicle.categoryName, {
        count: 1,
        minDailyPrice: Number.isFinite(rate) && rate > 0 ? rate : 0,
        showcase: vehicle,
      });
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        {heroCar ? (
          <StageCar
            car={heroCar}
            className={styles.stageCars}
            sizes="(max-width: 900px) 92vw, 54vw"
            priority
          />
        ) : (
          <>
            <div className={styles.heroMedia}>
              <LuxeVideo
                className={styles.heroVideo}
                src={HERO_VIDEO.src}
                poster={HERO_VIDEO.poster}
                posterMobile={HERO_VIDEO.posterMobile}
              />
            </div>
            <div className={styles.heroImage} />
          </>
        )}

        <div className={styles.heroInner}>
          <div className={styles.heroContent}>
            <h1>
              Luxury car rental,
              <span>redefined</span>
            </h1>

            <p className={styles.heroDescription}>
              Curated grand tourers, bespoke hypercars, and direct showroom handover in Budapest.
            </p>

            <div className={styles.heroActions}>
              <Link
                href="/vehicles"
                className={styles.primaryButton}
              >
                Discover the fleet
                <span>↗</span>
              </Link>

              <Link
                href="/contact"
                className={styles.secondaryButton}
              >
                Contact us
                <span>→</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.benefitsStrip}>
        <div className={styles.benefitsInner}>
          <span>
            Insured showroom fleet
          </span>

          <span>
            Live date verification
          </span>

          <span>
            Direct reservation desk
          </span>

          <span>
            Showroom handover
          </span>
        </div>
      </section>

      <section className={styles.selection}>
        <div className={styles.container}>
          <div className={styles.sectionIntro}>
            <div>
              <p className={styles.sectionLabel}>
                THE COLLECTION
              </p>

              <h2>
                Choose your
                <em> driving style</em>
              </h2>
            </div>

            <Link href="/vehicles" className={styles.sectionViewAll}>
              Full fleet <span>↗</span>
            </Link>
          </div>

          <FleetBrandsStrip initialBrands={fleetBrands} />

          <div className={styles.categoryGrid}>
            {categories.map((category) => {
              const stat = categoryStats.get(category.filter);
              return (
                <Link
                  key={category.number}
                  href={`/vehicles?category=${encodeURIComponent(
                    category.filter,
                  )}`}
                  className={styles.categoryCard}
                >
                  <div className={styles.categoryTop}>
                    <span>{category.number}</span>

                    <span className={styles.arrow} aria-hidden="true">
                      ↗
                    </span>
                  </div>

                  <div className={styles.categoryMedia} aria-hidden="true">
                    {stat && (
                      <VehicleThumbnail
                        imageUrl={stat.showcase.imageUrl}
                        brandName={stat.showcase.brandName}
                        modelName={stat.showcase.modelName}
                        variant="card"
                        fillContainer
                        optimized
                      />
                    )}
                  </div>

                  <div>
                    <h3>{category.title}</h3>
                    <p className={styles.categoryMeta}>
                      {stat ? (
                        <>
                          <span>
                            {stat.count} {stat.count === 1 ? 'model' : 'models'}
                          </span>
                          {stat.minDailyPrice > 0 && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>
                                From <Price value={stat.minDailyPrice} />/day
                              </span>
                            </>
                          )}
                        </>
                      ) : (
                        <span>{category.fallbackNote}</span>
                      )}
                    </p>
                    <span className={styles.categoryLine} aria-hidden="true" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <HomeHighlights initialVehicles={catalogVehicles} />

      <section
        className={styles.experience}
        id="experience"
      >
        <div className={styles.experienceVisual}>
          {experienceCar ? (
            <StageCar
              car={experienceCar}
              className={styles.experienceCars}
              sizes="(max-width: 900px) 92vw, 52vw"
            />
          ) : (
            <LuxeVideo
              className={styles.experienceVideo}
              src={EXPERIENCE_VIDEO.src}
              poster={EXPERIENCE_VIDEO.poster}
            />
          )}
        </div>

        <div className={styles.experienceContent}>
          <p className={styles.sectionLabel}>
            PREMIUM CAR RENTAL
          </p>

          <h2>
            Simple.
            <br />
            Secure.
            <br />
            <em>Exceptional</em>
          </h2>

          <p className={styles.experienceLead}>
            Catalogue &amp; live availability.
          </p>

          {catalogVehicles.length > 0 && (
            <div className={styles.experienceStats}>
              <div>
                <strong>{catalogVehicles.length}</strong>
                <span>Showroom models</span>
              </div>
            </div>
          )}

          <Link
            href={isAdmin ? '/admin' : '/vehicles'}
            className={styles.darkTextLink}
          >
            {isAdmin ? 'Open admin dashboard' : 'Start your reservation'}
            <span>↗</span>
          </Link>
        </div>
      </section>

      <section className={styles.journey}>
        <div className={styles.container}>
          <div className={styles.journeyHeader}>
            <p className={styles.sectionLabel}>
              HOW IT WORKS
            </p>

            <h2>
              From discovery
              <br />
              to <em>reservation</em>
            </h2>
          </div>

          <div className={styles.journeyList}>
            {journeySteps.map((step) => (
              <article
                key={step.number}
                className={styles.journeyItem}
              >
                <span
                  className={
                    styles.journeyNumber
                  }
                >
                  {step.number}
                </span>

                <h3>{step.title}</h3>

                <p>
                  {step.description}
                </p>
              </article>
            ))}
          </div>

          {!authenticated && (
            <div className={styles.journeyAction}>
              <Link
                href="/register"
                className={styles.outlineDarkButton}
              >
                Create your account
                <span>↗</span>
              </Link>
            </div>
          )}
        </div>
      </section>

      <section className={styles.editorial}>
        {editorialCar ? (
          <StageCar
            car={editorialCar}
            className={styles.stageCars}
            sizes="(max-width: 900px) 92vw, 54vw"
          />
        ) : (
          <>
            <LuxeVideo
              className={styles.editorialVideo}
              src={EDITORIAL_VIDEO.src}
              poster={EDITORIAL_VIDEO.poster}
              posterMobile={EDITORIAL_VIDEO.posterMobile}
            />
            <div className={styles.editorialOverlay} />
          </>
        )}

        <div className={styles.editorialContent}>
          <p>
            YOUR CAR.
            <br />
            YOUR DATES.
            <br />
            YOUR JOURNEY.
          </p>

          <h2>
            Some drives are{' '}
            <br />
            impossible to forget
          </h2>

          <Link
            href="/vehicles"
            className={styles.lightButton}
          >
            Explore the fleet
            <span>↗</span>
          </Link>
        </div>
      </section>

      <section
        className={styles.faq}
        id="faq"
      >
        <div className={styles.container}>
          <div className={styles.faqLayout}>
            <div className={styles.faqHeading}>
              <p
                className={
                  styles.sectionLabel
                }
              >
                FAQ
              </p>

              <h2>
                Before
                <em> the drive</em>
              </h2>
            </div>

            <div className={styles.faqList}>
              {faqs.map((item, index) => (
                <details
                  key={item.question}
                  className={styles.faqItem}
                >
                  <summary>
                    <span>
                      {String(
                        index + 1,
                      ).padStart(
                        2,
                        '0',
                      )}
                    </span>

                    {item.question}

                    <i>+</i>
                  </summary>

                  <p>
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

    </main>
  );
}
