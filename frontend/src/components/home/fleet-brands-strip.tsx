'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { canOptimizeImage } from '@/components/vehicles/VehicleThumbnail';
import styles from './fleet-brands-strip.module.css';

export interface FleetBrandItem {
  name: string;
  logoUrl: string;
}

interface FleetBrandsStripProps {
  initialBrands?: FleetBrandItem[];
  className?: string;
}

export function FleetBrandsStrip({
  initialBrands = [],
  className = '',
}: FleetBrandsStripProps) {
  const [brands, setBrands] = useState<FleetBrandItem[]>(initialBrands);
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let mounted = true;
    fetch('/api/vehicles/brands?inFleet=true', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data: Array<{ name: string; logoUrl?: string | null }>) => {
        if (!mounted || !Array.isArray(data)) return;
        const valid = data
          .filter((b): b is { name: string; logoUrl: string } =>
            Boolean(b.logoUrl && typeof b.logoUrl === 'string' && b.logoUrl.trim() !== ''),
          )
          .map((b) => ({ name: b.name, logoUrl: b.logoUrl }));
        setBrands(valid);
      })
      .catch(() => {
        // En cas d'indisponibilité réseau temporaire, conserver les marques initiales
      });

    return () => {
      mounted = false;
    };
  }, []);

  const visibleBrands = brands.filter((b) => !failedLogos[b.logoUrl]);

  // Exigence : si aucune marque n'a de logo téléversé, omettre la bande
  if (!visibleBrands || visibleBrands.length === 0) {
    return null;
  }

  // Répéter suffisamment les logos pour garantir un défilement infini sans à-coup sur tout écran
  const repeatCount = visibleBrands.length < 6 ? 4 : 2;
  const items: FleetBrandItem[] = [];
  for (let i = 0; i < repeatCount; i++) {
    items.push(...visibleBrands);
  }

  return (
    <div
      className={`${styles.brandStrip} ${className}`}
      role="region"
      aria-label="Featured fleet marques"
      data-testid="fleet-brands-strip"
    >
      <div className={styles.brandTrack} data-testid="fleet-brands-track">
        {/* Groupe 1 (Principal) */}
        <div className={styles.brandGroup}>
          {items.map((brand, idx) => (
            <Link
              key={`g1-${brand.name}-${idx}`}
              href={`/vehicles?brand=${encodeURIComponent(brand.name)}`}
              className={styles.brandItem}
              title={brand.name}
            >
              <Image
                src={brand.logoUrl}
                alt={brand.name}
                width={90}
                height={36}
                unoptimized={!canOptimizeImage(brand.logoUrl)}
                className={styles.brandLogoImg}
                loading="eager"
                onError={() =>
                  setFailedLogos((prev) =>
                    prev[brand.logoUrl] ? prev : { ...prev, [brand.logoUrl]: true },
                  )
                }
              />
            </Link>
          ))}
        </div>

        {/* Groupe 2 (Duplicata identique pour défilement infini -50%) */}
        <div className={styles.brandGroup} aria-hidden="true">
          {items.map((brand, idx) => (
            <Link
              key={`g2-${brand.name}-${idx}`}
              href={`/vehicles?brand=${encodeURIComponent(brand.name)}`}
              tabIndex={-1}
              className={styles.brandItem}
              title={brand.name}
              aria-label={brand.name}
            >
              <Image
                src={brand.logoUrl}
                alt={brand.name}
                width={90}
                height={36}
                unoptimized={!canOptimizeImage(brand.logoUrl)}
                className={styles.brandLogoImg}
                loading="eager"
                onError={() =>
                  setFailedLogos((prev) =>
                    prev[brand.logoUrl] ? prev : { ...prev, [brand.logoUrl]: true },
                  )
                }
              />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export default FleetBrandsStrip;
