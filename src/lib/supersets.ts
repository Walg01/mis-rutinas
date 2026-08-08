import type { RoutineExercise, SupersetGroup } from '../db/schema';

/**
 * Superset grouping — specification 8.8.
 *
 * Two rules drive everything here:
 * - members of a group are always CONTIGUOUS in the routine;
 * - when the routine is reordered, a group moves AS ONE BLOCK.
 *
 * So reordering never works on exercises directly: it works on blocks, and a
 * block is either a lone exercise or a whole superset.
 */

/** The six-colour palette from section 6, as Tailwind class names. */
export const SUPERSET_COLOR_COUNT = 6;

export function supersetStripeClass(colorIndex: number): string {
  const classes = [
    'bg-superset-1',
    'bg-superset-2',
    'bg-superset-3',
    'bg-superset-4',
    'bg-superset-5',
    'bg-superset-6',
  ];
  return classes[colorIndex % SUPERSET_COLOR_COUNT]!;
}

export function supersetTextClass(colorIndex: number): string {
  const classes = [
    'text-superset-1',
    'text-superset-2',
    'text-superset-3',
    'text-superset-4',
    'text-superset-5',
    'text-superset-6',
  ];
  return classes[colorIndex % SUPERSET_COLOR_COUNT]!;
}

/** "A", "B", "C"... the next free label for a new group. */
export function nextSupersetLabel(groups: SupersetGroup[]): string {
  const used = new Set(groups.map((group) => group.label));
  for (let index = 0; index < 26; index += 1) {
    const label = String.fromCharCode(65 + index);
    if (!used.has(label)) return label;
  }
  return String(groups.length + 1);
}

export function nextSupersetColorIndex(groups: SupersetGroup[]): number {
  return groups.length % SUPERSET_COLOR_COUNT;
}

export interface Block {
  /** The group id, or the exercise id when it is on its own. */
  id: string;
  supersetGroupId: string | null;
  items: RoutineExercise[];
}

/**
 * Groups the exercise list into draggable blocks, preserving the order in which
 * each block first appears.
 */
export function toBlocks(exercises: RoutineExercise[]): Block[] {
  const blocks: Block[] = [];
  const byGroup = new Map<string, Block>();

  for (const exercise of exercises) {
    if (exercise.supersetGroupId === null) {
      blocks.push({ id: exercise.id, supersetGroupId: null, items: [exercise] });
      continue;
    }

    const existing = byGroup.get(exercise.supersetGroupId);
    if (existing) {
      existing.items.push(exercise);
      continue;
    }

    const block: Block = {
      id: exercise.supersetGroupId,
      supersetGroupId: exercise.supersetGroupId,
      items: [exercise],
    };
    byGroup.set(exercise.supersetGroupId, block);
    blocks.push(block);
  }

  return blocks;
}

/**
 * Flattens blocks back into a numbered exercise list.
 *
 * This is also what enforces contiguity: an exercise that joins a group is
 * pulled next to the rest of it the moment the list is rebuilt.
 */
export function fromBlocks(blocks: Block[]): RoutineExercise[] {
  return blocks
    .flatMap((block) => block.items)
    .map((exercise, index) => ({ ...exercise, order: index }));
}

/** Re-sorts the list so every group's members sit together (8.8). */
export function normalizeOrder(exercises: RoutineExercise[]): RoutineExercise[] {
  return fromBlocks(toBlocks(exercises));
}

/** Drops groups that no longer have at least two members. */
export function pruneGroups(
  exercises: RoutineExercise[],
  groups: SupersetGroup[],
): { exercises: RoutineExercise[]; groups: SupersetGroup[] } {
  const counts = new Map<string, number>();
  for (const exercise of exercises) {
    if (exercise.supersetGroupId === null) continue;
    counts.set(exercise.supersetGroupId, (counts.get(exercise.supersetGroupId) ?? 0) + 1);
  }

  const survivors = groups.filter((group) => (counts.get(group.id) ?? 0) >= 2);
  const survivorIds = new Set(survivors.map((group) => group.id));

  return {
    // A lone leftover goes back to being an ordinary exercise.
    exercises: exercises.map((exercise) =>
      exercise.supersetGroupId !== null && !survivorIds.has(exercise.supersetGroupId)
        ? { ...exercise, supersetGroupId: null }
        : exercise,
    ),
    groups: survivors,
  };
}
