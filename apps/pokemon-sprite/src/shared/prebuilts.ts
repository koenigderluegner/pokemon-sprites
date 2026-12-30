import type { PokemonEntry, IconMeta } from './types';

export const prebuilts = [
  {
    id: 'all',
    label: 'All',
    page: 'index.html',
    description: 'Every sprite, including GO, Bonus and 3DS variants.',
  },
  {
    id: 'basic',
    label: 'Basic',
    page: 'basic.html',
    description: 'Excludes GO, Bonus, Extra and 3DS variants.',
  },
  {
    id: '3ds',
    label: '3DS',
    page: '3ds.html',
    description: 'Uses the 3DS sprite when available for a form. Excludes GO, Bonus and Extra.',
  },
] as const;

export type Prebuilt = (typeof prebuilts)[number];

function is3ds(icon: IconMeta) {
  return icon.modifiers?.includes('n3ds');
}

export function selectEntries(entries: PokemonEntry[], id: Prebuilt['id']) {
  if (id === 'all') return entries;

  return entries
    .map((entry) => {
      const eligible = entry.icons.filter(
        ({ regular }) =>
          !regular.categories?.some(
            (category) => category === 'go' || category === 'bonus' || category === 'extra',
          ),
      );
      const replacements = new Set(
        eligible
          .filter(({ regular }) => is3ds(regular))
          .map(({ regular }) => regular.name.replace(/-3ds(?=-|$)/i, '')),
      );
      const icons = eligible.filter(({ regular }) =>
        id === 'basic' ? !is3ds(regular) : is3ds(regular) || !replacements.has(regular.name),
      );
      return { ...entry, icons };
    })
    .filter((entry) => entry.icons.length > 0);
}
