import { prebuilts, selectEntries } from '../shared/prebuilts';
import fs from 'fs/promises';
import path from 'path';
import { IconMeta, PokemonEntry } from '../shared/types';
import type * as Spritesmith from 'spritesmith';
import spritesmith from 'spritesmith';
import sharp from 'sharp';
import * as layout from 'layout';
import { DATA_JSON_PATH, DOCS_DIR, PREBUILTS_DIR, SPRITES_DIR } from '../shared/constants';

const MAX_WIDTH = 2176;
const USE_CSS_NESTING = true;

interface SpriteItem {
  width: number;
  height: number;
  x?: number;
  y?: number;
}

// taken from https://github.com/msikma/pokesprite-gen/blob/27b51fd5ef340b4ceb82d8102a5d81ac3f994566/packages/lib/spritesmith/layout.js
function placeItemsWithMaxWidth(maxWidth: number) {
  return (items: SpriteItem[]): SpriteItem[] => {
    let x = 0;
    let y = 0;
    let maxHeight = 0;

    items.forEach((item) => {
      if (x + item.width > maxWidth) {
        x = 0;
        y += maxHeight;
        maxHeight = 0;
      }
      item.x = x;
      item.y = y;

      x += item.width;
      maxHeight = Math.max(maxHeight, item.height);
    });

    return items;
  };
}

async function main() {
  const entries: PokemonEntry[] = JSON.parse(await fs.readFile(DATA_JSON_PATH, 'utf8'));
  layout.addAlgorithm('pokesprite-left-right', {
    sort: (items: SpriteItem[]) => items,
    placeItems: placeItemsWithMaxWidth(MAX_WIDTH),
  });

  for (const { id } of prebuilts) {
    const icons = selectEntries(entries, id)
      .flatMap((entry) => entry.icons.flatMap((pair) => [pair.regular, pair.shiny]))
      .filter((icon): icon is IconMeta => !!icon);
    const src = ['Placeholder', ...icons.map((icon) => icon.name)].map((name) =>
      path.join(SPRITES_DIR, name + '.png'),
    );
    const result = await new Promise<Spritesmith.SpritesmithResult>((resolve, reject) => {
      spritesmith.run(
        {
          src,
          algorithm:
            'pokesprite-left-right' as Spritesmith.SpritesmithProcessImagesOptions['algorithm'],
        },
        (err, result) => (err ? reject(err) : resolve(result)),
      );
    });
    const output = path.join(PREBUILTS_DIR, id);
    const docs = id === 'all' ? DOCS_DIR : path.join(DOCS_DIR, id);
    const css = generateCss(icons, result.coordinates);
    const png = await sharp(result.image).png().toBuffer();
    for (const dir of [output, docs]) {
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, 'spritesheet.png'), png);
      await fs.writeFile(path.join(dir, 'spritesheet.css'), css);
    }
    console.log(id, icons.length, 'sprites');
  }
}

function generateCss(
  iconMeta: IconMeta[],
  coordinates: Record<string, { x: number; y: number; width: number; height: number }>,
): string {
  let basicStyles = `.pokesprite{display:inline-block}.pokesprite.pokemon{width:68px;height:68px;background-image:url(./spritesheet.png);image-rendering:pixelated;image-rendering:-moz-crisp-edges;`;

  if (!USE_CSS_NESTING) {
    basicStyles += `}`;
  }

  const byName = new Map(iconMeta.map((icon) => [icon.name, icon]));
  const iconCss = Object.entries(coordinates)
    .map(([iconPath, { x, y }]) => {
      const iconName = path.basename(iconPath, '.png');
      const iconMetaEntry = byName.get(iconName);
      if (iconMetaEntry) {
        const selector = USE_CSS_NESTING
          ? iconMetaEntry.cssClass.replace('.pokesprite.pokemon', '&')
          : iconMetaEntry.cssClass;
        return `${selector}{background-position:${x === 0 ? x : -x + 'px'} ${y === 0 ? y : -y + 'px'}}`;
      }
      return null;
    })
    .filter((s): s is string => !!s)
    .join('');

  if (USE_CSS_NESTING) {
    return basicStyles + iconCss + `}`;
  } else {
    return basicStyles + iconCss;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
