import Image from 'next/image';
import Link from 'next/link';
import type { StageCar as StageCarData } from '@/lib/stage-cars';
import styles from './stage-cars.module.css';

interface StageCarProps {
  car: StageCarData;
  sizes: string;
  priority?: boolean;
  className?: string;
}

/** Voiture détourée posée dans un décor, avec son nom dessous. */
export default function StageCar({ car, sizes, priority = false, className = '' }: StageCarProps) {
  return (
    <div className={`${styles.stage} ${className}`}>
      <div className={styles.cars}>
        <Image
          src={car.imageUrl}
          alt={car.name}
          fill
          sizes={sizes}
          quality={75}
          priority={priority}
          className={styles.car}
        />
      </div>

      <div className={styles.caption}>
        <Link href={`/vehicles/${encodeURIComponent(car.id)}`}>{car.name}</Link>
      </div>
    </div>
  );
}
