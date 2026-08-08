import { db, SETTINGS_ID } from './db';
import { newId } from '../lib/id';
import type { Equipment, MuscleGroup, Settings } from './schema';

/**
 * First-run seeding — specification section 5.
 *
 * The EXERCISE LIBRARY STARTS EMPTY on purpose: the user creates every exercise.
 * Only the two catalogs and the settings row are seeded.
 */

/** Section 5, in the order they should appear in pickers. */
const DEFAULT_MUSCLE_GROUPS = [
  'Pecho',
  'Espalda alta',
  'Dorsales',
  'Hombro frontal',
  'Hombro lateral',
  'Hombro posterior',
  'Bíceps',
  'Tríceps',
  'Antebrazo',
  'Cuádriceps',
  'Isquiotibiales',
  'Glúteo',
  'Aductores',
  'Abductores',
  'Gemelo',
  'Abdomen',
  'Lumbar',
  'Trapecio',
  'Cuello',
  'Cardio',
  'Cuerpo completo',
  'Otro',
] as const;

/** Section 5. */
const DEFAULT_EQUIPMENT = [
  'Barra',
  'Mancuerna',
  'Máquina',
  'Polea',
  'Peso corporal',
  'Banda elástica',
  'Kettlebell',
  'Disco',
  'Barra Z',
  'Smith',
  'Banco',
  'Otro',
] as const;

export const DEFAULT_SETTINGS: Settings = {
  id: SETTINGS_ID,
  unit: 'kg',
  defaultRestSeconds: 90,
  timerSoundEnabled: true,
  timerVibrationEnabled: true,
  setCheckSoundEnabled: true,
  keepScreenAwake: true,
  countWarmupInVolume: true,
  autoBackupOnFinish: false,
  lastBackupAt: null,
};

/**
 * Seeds the catalogs and the settings row if they are missing.
 *
 * Safe to call more than once. Everything happens inside ONE Dexie transaction,
 * and Dexie serialises transactions over the same tables, so the count check and
 * the insert cannot interleave — React StrictMode running effects twice in
 * development will not produce a doubled catalog.
 */
export async function seedDatabase(): Promise<void> {
  await db.transaction(
    'rw',
    db.muscleGroups,
    db.equipment,
    db.settings,
    async () => {
      if ((await db.muscleGroups.count()) === 0) {
        const rows: MuscleGroup[] = DEFAULT_MUSCLE_GROUPS.map((name, index) => ({
          id: newId(),
          name,
          isDefault: true,
          order: index,
        }));
        await db.muscleGroups.bulkAdd(rows);
      }

      if ((await db.equipment.count()) === 0) {
        const rows: Equipment[] = DEFAULT_EQUIPMENT.map((name, index) => ({
          id: newId(),
          name,
          isDefault: true,
          order: index,
        }));
        await db.equipment.bulkAdd(rows);
      }

      if ((await db.settings.get(SETTINGS_ID)) === undefined) {
        await db.settings.add(DEFAULT_SETTINGS);
      }
    },
  );
}
