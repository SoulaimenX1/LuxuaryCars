import 'server-only';

import { open } from 'node:fs/promises';
import path from 'node:path';
import type { VehicleItem } from '@/lib/catalog-types';

export interface StageCar {
  id: string;
  name: string;
  imageUrl: string;
}

/** Largeur minimale pour rester net en grand format. */
const MIN_WIDTH = 1200;

/**
 * Lit l'en-tête PNG : seule une photo détourée (transparente)
 * et assez grande peut être posée dans le décor.
 */
async function isStageReady(imageUrl: string): Promise<boolean> {
  if (!/^\/vehicles\/[\w-][\w.-]*\.png$/i.test(imageUrl)) return false;
  try {
    const file = await open(
      path.join(process.cwd(), 'public', 'vehicles', path.basename(imageUrl)),
    );
    try {
      const header = Buffer.alloc(26);
      await file.read(header, 0, 26, 0);
      const colorType = header[25];
      return header.readUInt32BE(16) >= MIN_WIDTH && (colorType === 6 || colorType === 4);
    } finally {
      await file.close();
    }
  } catch {
    return false;
  }
}

/**
 * Une voiture fixe par scène, dans l'ordre demandé. Si un modèle quitte la
 * flotte, la première autre voiture utilisable du catalogue prend sa place.
 */
export async function pickStageCars(
  vehicles: readonly VehicleItem[],
  models: readonly string[],
): Promise<(StageCar | undefined)[]> {
  const ready = await Promise.all(
    vehicles.map(async (vehicle) => Boolean(vehicle.imageUrl) && (await isStageReady(vehicle.imageUrl!))),
  );
  const usable = vehicles.filter((_vehicle, index) => ready[index]);
  const chosen = models.map((model) => usable.find((vehicle) => vehicle.modelName === model));
  const spare = usable.filter((vehicle) => !chosen.includes(vehicle));

  return chosen.map((match) => {
    const vehicle = match ?? spare.shift();
    return vehicle?.imageUrl
      ? {
          id: vehicle.id,
          name: `${vehicle.brandName} ${vehicle.modelName}`,
          imageUrl: vehicle.imageUrl,
        }
      : undefined;
  });
}
