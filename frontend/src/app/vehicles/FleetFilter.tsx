'use client';

import Image from 'next/image';
import { useState, type CSSProperties, type FormEvent } from 'react';
import { CalendarCheck, Search, SlidersHorizontal, X } from 'lucide-react';
import { Price } from '@/components/currency-provider';
import { canOptimizeImage } from '@/components/vehicles/VehicleThumbnail';
import { normalizeMediaUrl } from '@/lib/vehicle-identity';
import styles from './fleet-filter.module.css';

/** Number of positions on the budget dial; the last one means "no limit". */
export const BUDGET_STEPS = 120;

function rateRange(rates: number[]): { min: number; max: number } | null {
  const valid = rates.filter((rate) => Number.isFinite(rate) && rate > 0);
  if (valid.length < 2) return null;
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  return max > min ? { min, max } : null;
}

/**
 * Highest daily rate allowed at a dial position. The scale is logarithmic, so
 * a few hypercars do not squeeze every other car into the first positions.
 */
export function budgetLimit(rates: number[], step: number): number | null {
  const range = rateRange(rates);
  if (!range || step >= BUDGET_STEPS) return null;
  const raw = range.min * (range.max / range.min) ** (step / BUDGET_STEPS);
  return Math.ceil(raw / 50) * 50;
}

/** Smooth outline of how many cars sit at each price, on a 100 × 100 canvas. */
function budgetCurve(rates: number[]): string {
  const range = rateRange(rates);
  if (!range) return '';
  const span = Math.log(range.max / range.min);
  const places = rates
    .filter((rate) => Number.isFinite(rate) && rate > 0)
    .map((rate) => (Math.log(rate / range.min) / span) * 100);
  const spread = 5.5;
  // Both ends melt into the line instead of stopping on a wall.
  const fade = (x: number) => Math.sin((Math.min(1, x / 12, (100 - x) / 12) * Math.PI) / 2) ** 2;
  const heights = Array.from(
    { length: 101 },
    (_, x) =>
      fade(x) *
      places.reduce((sum, place) => sum + Math.exp(-(((x - place) / spread) ** 2) / 2), 0),
  );
  const tallest = Math.max(...heights);
  const points = heights.map(
    (height, x) => `${x},${(100 - (height / tallest) * 96).toFixed(2)}`,
  );
  return `M0,100 L${points.join(' L')} L100,100 Z`;
}

export interface FleetBrand {
  name: string;
  logoUrl: string | null;
}

interface FleetFilterProps {
  resultCount: number;
  brands: FleetBrand[];
  brand: string;
  onBrand: (value: string) => void;
  driveStyles: string[];
  driveStyle: string;
  onDriveStyle: (value: string) => void;
  search: string;
  onSearch: (value: string) => void;
  today: string;
  pickup: string;
  onPickup: (value: string) => void;
  dropoff: string;
  onDropoff: (value: string) => void;
  datesLoading: boolean;
  datesError: string;
  datesApplied: string | null;
  onDatesSubmit: (event: FormEvent) => void;
  onDatesClear: () => void;
  rates: number[];
  budgetStep: number;
  onBudgetStep: (value: number) => void;
  seats: string;
  seatOptions: { value: string; label: string }[];
  onSeats: (value: string) => void;
  fuel: string;
  fuelOptions: { value: string; label: string }[];
  onFuel: (value: string) => void;
  limited: boolean;
  onLimited: (value: boolean) => void;
}

/**
 * Every emblem covers about the same area, whatever its shape: a wide wing
 * gets wider, a tall crest gets taller. Equal boxes would shrink the wide ones.
 */
function emblemSize(ratio: number): { width: number; height: number } {
  const maxWidth = 92;
  const maxHeight = 62;
  let width = 50 * Math.sqrt(ratio);
  let height = width / ratio;
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  width *= scale;
  height *= scale;
  return { width: Math.round(width), height: Math.round(height) };
}

function Emblem({ brand }: { brand: FleetBrand }) {
  const url = normalizeMediaUrl(brand.logoUrl);
  const [ratio, setRatio] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  if (!url || failed) return <em>{brand.name}</em>;

  const size = emblemSize(ratio ?? 1);
  return (
    <Image
      src={url}
      alt=""
      width={184}
      height={184}
      unoptimized={!canOptimizeImage(url)}
      style={{ ...size, opacity: ratio ? undefined : 0 }}
      onLoad={(event) => {
        const image = event.currentTarget;
        if (image.naturalHeight > 0) setRatio(image.naturalWidth / image.naturalHeight);
      }}
      onError={() => setFailed(true)}
    />
  );
}

function Choices({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className={styles.group} role="group" aria-label={label}>
      <h3>{label}</h3>
      <div className={styles.choices}>
        {options.map((option) => (
          <button
            key={option.value || 'any'}
            type="button"
            className={styles.choice}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function FleetFilter(props: FleetFilterProps) {
  const {
    brands, brand, driveStyles, driveStyle, search, rates, budgetStep, limited,
  } = props;
  const limit = budgetLimit(rates, budgetStep);
  const curve = budgetCurve(rates);
  const budgetShare = (budgetStep - 1) / (BUDGET_STEPS - 1);
  const hasBudget = rateRange(rates) !== null;
  const refineCount =
    Number(limit !== null) +
    Number(Boolean(props.seats)) +
    Number(Boolean(props.fuel)) +
    Number(limited);
  const [open, setOpen] = useState(refineCount > 0);

  return (
    <section className={styles.salon} aria-label="Find your car">
      <div
        className={styles.brands}
        data-chosen={brand !== ''}
        role="group"
        aria-label="Filter by brand"
      >
        <button
          type="button"
          className={styles.brand}
          aria-pressed={brand === ''}
          onClick={() => props.onBrand('')}
        >
          <span className={styles.emblem}>
            <em>All</em>
          </span>
          <span className={styles.brandName}>Every brand</span>
        </button>
        {brands.map((item) => (
          <button
            key={item.name}
            type="button"
            className={styles.brand}
            aria-pressed={brand === item.name}
            onClick={() => props.onBrand(brand === item.name ? '' : item.name)}
          >
            <span className={styles.emblem}>
              <Emblem brand={item} />
            </span>
            <span className={styles.brandName}>{item.name}</span>
          </button>
        ))}
      </div>

      <div className={styles.frame}>
        <div className={styles.styles} role="group" aria-label="Filter by driving style">
          {['', ...driveStyles].map((name) => (
            <button
              key={name || 'all'}
              type="button"
              className={styles.style}
              aria-pressed={driveStyle === name}
              onClick={() => props.onDriveStyle(driveStyle === name ? '' : name)}
            >
              <span>{name || 'All cars'}</span>
            </button>
          ))}
        </div>

        <div className={styles.bar}>
          <div className={styles.search}>
            <Search size={18} strokeWidth={1.5} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search a car or brand"
              aria-label="Search vehicles"
              value={search}
              onChange={(event) => props.onSearch(event.target.value)}
            />
            {search && (
              <button type="button" aria-label="Clear search" onClick={() => props.onSearch('')}>
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          <form
            className={styles.dates}
            onSubmit={props.onDatesSubmit}
            aria-label="Check live vehicle availability for dates"
          >
            <label className={styles.date}>
              <span>Pick-up</span>
              <input
                id="fleet-pickup-date"
                type="date"
                min={props.today || undefined}
                value={props.pickup}
                onChange={(event) => props.onPickup(event.target.value)}
              />
            </label>
            <label className={styles.date}>
              <span>Return</span>
              <input
                id="fleet-return-date"
                type="date"
                min={props.pickup || props.today || undefined}
                value={props.dropoff}
                onChange={(event) => props.onDropoff(event.target.value)}
              />
            </label>
            <button
              type="submit"
              className={styles.check}
              disabled={props.datesLoading || !props.pickup || !props.dropoff}
            >
              {props.datesLoading ? 'Checking…' : 'Check dates'}
            </button>
          </form>

          <button
            type="button"
            className={styles.refine}
            aria-expanded={open}
            aria-controls="fleet-refine"
            onClick={() => setOpen((previous) => !previous)}
          >
            <SlidersHorizontal size={17} strokeWidth={1.5} aria-hidden="true" />
            Refine
            {refineCount > 0 && <b>{refineCount}</b>}
          </button>
        </div>

        {props.datesError && (
          <p className={styles.error} role="alert">
            {props.datesError}
          </p>
        )}
        {props.datesApplied && (
          <p className={styles.applied} role="status">
            <CalendarCheck size={17} strokeWidth={1.5} aria-hidden="true" />
            <span>{props.datesApplied}</span>
            <button type="button" onClick={props.onDatesClear}>
              Clear dates
            </button>
          </p>
        )}

        <div id="fleet-refine" className={styles.drawer} data-open={open} inert={!open}>
          <div className={styles.drawerInner}>
            <div className={styles.refineGrid}>
              {hasBudget && (
                <div className={styles.budget}>
                  <h3 id="fleet-budget-label">Daily budget</h3>
                  <output htmlFor="fleet-budget">
                    {limit === null ? (
                      'Any price'
                    ) : (
                      <>
                        Up to <Price value={limit} />
                      </>
                    )}
                  </output>
                  <svg
                    className={styles.skyline}
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="fleet-budget-gold" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#dcc79c" stopOpacity="0.95" />
                        <stop offset="1" stopColor="#c5a670" stopOpacity="0.18" />
                      </linearGradient>
                      <clipPath id="fleet-budget-clip">
                        <rect width={budgetShare * 100} height="100" />
                      </clipPath>
                    </defs>
                    <path d={curve} className={styles.curveRest} />
                    <path
                      d={curve}
                      className={styles.curveOn}
                      fill="url(#fleet-budget-gold)"
                      clipPath="url(#fleet-budget-clip)"
                    />
                  </svg>
                  <input
                    id="fleet-budget"
                    type="range"
                    min={1}
                    max={BUDGET_STEPS}
                    step={1}
                    value={budgetStep}
                    aria-labelledby="fleet-budget-label"
                    aria-valuetext={limit === null ? 'Any price' : `Up to ${limit} euros per day`}
                    style={{ '--share': budgetShare } as CSSProperties}
                    onChange={(event) => props.onBudgetStep(Number(event.target.value))}
                  />
                </div>
              )}

              <Choices
                label="Seats"
                value={props.seats}
                options={props.seatOptions}
                onChange={props.onSeats}
              />
              <Choices
                label="Fuel"
                value={props.fuel}
                options={props.fuelOptions}
                onChange={props.onFuel}
              />

              <div className={styles.group}>
                <h3>Rarity</h3>
                <button
                  type="button"
                  role="switch"
                  aria-checked={limited}
                  className={styles.switch}
                  onClick={() => props.onLimited(!limited)}
                >
                  <span aria-hidden="true" />
                  Limited editions only
                </button>
              </div>
            </div>

            <button type="button" className={styles.show} onClick={() => setOpen(false)}>
              Show {props.resultCount} {props.resultCount === 1 ? 'car' : 'cars'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
