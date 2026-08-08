import type { Unit } from '../db/schema';

/**
 * Weight conversion — specification section 4, "Unidades".
 *
 * The database ALWAYS stores kilograms. Pounds exist only at the edges: what the
 * user reads and what the user types. Switching the unit in Settings changes no
 * stored value whatsoever.
 */

export const LB_IN_KG = 0.45359237;

/** Kilograms as they should be shown in the user's chosen unit. */
export function kgToDisplay(kg: number, unit: Unit): number {
  return unit === 'kg' ? kg : kg / LB_IN_KG;
}

/**
 * A number the user typed, converted back to kilograms for storage.
 * Rounded to 3 decimals so repeated unit switching cannot drift the value.
 */
export function displayToKg(value: number, unit: Unit): number {
  const kg = unit === 'kg' ? value : value * LB_IN_KG;
  return Math.round(kg * 1000) / 1000;
}

/** "kg" or "lb", for labels and column headers. */
export function unitLabel(unit: Unit): string {
  return unit;
}

/**
 * A weight ready to print: `62,5 kg`. Trailing zeros are dropped so the common
 * case reads `60 kg`, not `60,00 kg`.
 */
export function formatWeight(
  kg: number | null,
  unit: Unit,
  options: { withUnit?: boolean } = {},
): string {
  const { withUnit = true } = options;
  if (kg === null) return '—';

  const shown = kgToDisplay(kg, unit);
  const text = new Intl.NumberFormat('es', {
    maximumFractionDigits: 2,
  }).format(shown);

  return withUnit ? `${text} ${unit}` : text;
}
