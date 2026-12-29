import { finished } from 'stream/promises';
import { prebuilts, selectEntries, type Prebuilt } from '../shared/prebuilts';
import fs from 'fs/promises';
import { createWriteStream, WriteStream } from 'fs';
import path from 'path';
import { PokemonEntry, PokemonIconPair } from '../shared/types';
import { DATA_JSON_PATH, DOCS_DIR } from '../shared/constants';

async function main() {
  try {
    const dataContent = await fs.readFile(DATA_JSON_PATH, 'utf8');
    const pokemonEntries: PokemonEntry[] = JSON.parse(dataContent);

    const previewPath = path.join(DOCS_DIR, 'preview.png');
    await fs.copyFile(path.join(__dirname, 'preview.png'), previewPath);

    for (const variant of [...prebuilts, undefined]) {
      const page = variant?.page ?? 'credits.html';
      const stream = createWriteStream(path.join(DOCS_DIR, page));
      const done = finished(stream);
      writeDocumentHeader(stream, variant);
      if (variant) {
        const entries = selectEntries(pokemonEntries, variant.id);
        writeTableOfContents(stream);
        writeTableHeader(stream);
        for (const entry of entries) writeTableSpriteRow(stream, entry);
        writeTableFooter(stream);
      } else {
        writeCredits(stream);
      }
      writeDocumentFooter(stream);
      stream.end();
      await done;
    }
  } catch (error) {
    console.error('Failed to generate docs:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

function writeTableHeader(stream: WriteStream) {
  stream.write(
    `<div class="table-wrapper"><table>
<thead>
<tr>
<th class="dex-col">#</th>
<th class="name-col">Name</th>
<th>Form</th>
<th class="min-width">Regular</th>
<th class="min-width">Shiny</th>
</tr>
</thead>
<tbody>`,
  );
}

function writeTableFooter(stream: WriteStream) {
  stream.write(
    `</tbody>
</table></div>`,
  );
}

function writeTableSpriteRow(stream: WriteStream, entry: PokemonEntry) {
  stream.write(
    `<tr>
<td class="dex-col" id="${entry.id}" rowspan="${entry.icons.length}"><a href="#${entry.id}">${entry.id}</a></td>
<td class="name-col" id="${entry.species}" rowspan="${entry.icons.length}"><a href="#${entry.species}">${entry.species}</a></td>
${getIconFields(entry.icons[0], entry.species)}
</tr>`,
    'utf-8',
  );

  if (entry.icons.length > 1) {
    for (let i = 1; i < entry.icons.length; i++) {
      stream.write(
        `<tr>
${getIconFields(entry.icons[i], entry.species)}
</tr>`,
        'utf-8',
      );
    }
  }
}

function getIconFields(iconPair: PokemonIconPair, speciesName: string): string {
  const regularClasses = iconPair.regular.cssClass
    .split('.')
    .filter((s) => !!s)
    .join(' ');
  const shinyClasses =
    iconPair.shiny?.cssClass
      .split('.')
      .filter((s) => !!s)
      .join(' ') ?? '';
  const formName =
    iconPair.regular.name.length > speciesName.length
      ? iconPair.regular.name.substring(speciesName.length + 1)
      : '-';

  return `
<td>${formName}</td>
  <td>
  <div class="sprite-with-text">
  <div class="${regularClasses}"></div>
  <button title="Copy CSS class" onclick="clipboard('${regularClasses}')">
  <img width="24" height="24" src="./clipboard.svg">
  </button>
   <button title="Download PNG" onclick="downloadImage('${iconPair.regular.name}')">
  <img width="24" height="24" src="./download.svg">
  </button>
  </div>
  </td>
<td>
<div class="sprite-with-text">${iconPair.shiny ? `<div class="${shinyClasses}"></div>` : ''}${
    !iconPair.shiny?.name ? '-' : ''
  } ${
    iconPair.shiny
      ? `<button title="Copy CSS class" onclick="clipboard('${shinyClasses}')"><img width="24" height="24" src="./clipboard.svg"></button>   <button title="Download PNG" onclick="downloadImage('${iconPair.shiny.name}')">
  <img width="24" height="24" src="./download.svg">
  </button>`
      : ''
  }</div></td>`;
}

function writeDocumentHeader(stream: WriteStream, variant?: Prebuilt) {
  const page = variant?.page ?? 'credits.html';
  const sheet = variant?.id === 'all' ? './spritesheet' : './' + variant?.id + '/spritesheet';
  const navigation = [...prebuilts, { page: 'credits.html', label: 'Credits' }]
    .map(
      (item) =>
        `<a href="./${item.page}"${item.page === page ? ' aria-current="page"' : ''}>${item.label}</a>`,
    )
    .join('');

  const title = 'Pokémon Sprite - ' + (variant?.label ?? 'Credits');
  const description =
    'A collection of Pokémon menu sprites with a prebuilt spritesheet, metadata, and CSS classes for easy integration.';
  const url = 'https://koenig.gg/pokemon-sprites/' + (page === 'index.html' ? '' : page);
  const image = 'https://koenig.gg/pokemon-sprites/preview.png';

  stream.write(
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}</title>
    <meta name="description" content="${description}">

    <meta property="og:type" content="website">
    <meta property="og:url" content="${url}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${image}">

    <meta property="twitter:card" content="summary_large_image">
    <meta property="twitter:url" content="${url}">
    <meta property="twitter:title" content="${title}">
    <meta property="twitter:description" content="${description}">
    <meta property="twitter:image" content="${image}">

    <link href="./docs.css" rel="stylesheet"/>
    ${variant ? '<link href="' + sheet + '.css" rel="stylesheet"/>' : ''}
    <script type="text/javascript">
    function clipboard(text){
      navigator.clipboard.writeText(text);
    }

    async function downloadImage(iconName) {
      const url = 'https://raw.githubusercontent.com/koenigderluegner/pokemon-sprites/refs/heads/main/apps/pokemon-sprite/sprites/' + iconName + '.png';
      try {
        const response = await fetch(url);
        const blob = await response.blob();
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download =  iconName + '.png';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);
      } catch (error) {
        console.error('Download failed:', error);
      }
    }
    </script>
  </head>
  <body class="container">
<h1>Pokémon sprites</h1>
<nav aria-label="Sprite collections">${navigation}</nav>
${
  variant
    ? `<section class="prebuilt">
<h2>${variant.label} spritesheet</h2>
<p>${variant.description}</p>
<code>pokemon-sprites/prebuilts/${variant.id}/spritesheet.css</code>
<p>Download both files to the same folder
<a download href="${sheet}.css">CSS</a> and <a download href="${sheet}.png">PNG</a></p>
</section>`
    : ''
}`,
    'utf-8',
  );
}

function writeTableOfContents(stream: WriteStream) {
  stream.write(
    `<ul>
<li><a href="#Bulbasaur">#0001 Bulbasaur</a></li>
<li><a href="#Chikorita">#0152 Chikorita</a></li>
<li><a href="#Treecko">#0252 Treecko</a></li>
<li><a href="#Turtwig">#0387 Turtwig</a></li>
<li><a href="#Victini">#0494 Victini</a></li>
<li><a href="#Chespin">#0650 Chespin</a></li>
<li><a href="#Rowlet">#0722 Rowlet</a></li>
<li><a href="#Grookey">#0810 Grookey</a></li>
<li><a href="#Sprigatito">#0906 Sprigatito</a></li>
<li><a href="#Browt">#1026 Browt</a></li>
<li><a href="#Egg">Eggs</a></li>
</ul>`,
    'utf-8',
  );
}

function writeCredits(stream: WriteStream) {
  stream.write(
    `
<a id="credits"></a><h2>Credits</h2>
<p>The sprite images are © Nintendo/Creatures Inc./GAME FREAK Inc.</p>
<p>This is a list of present and past contributors which provided custom icons. Thank you!</p>
<div class="credits">
<a href="https://github.com/5310" rel="nofollow noopener" target="_blank">5310</a>
<a href="https://www.deviantart.com/acpeters" rel="nofollow noopener" target="_blank">acpeters</a>
<span>axel_codeinfinity</span>
<a href="https://bsky.app/profile/bananannertoast.bsky.social" rel="nofollow noopener" target="_blank">bananannertoast</a>
<a href="https://www.deviantart.com/boludart" rel="nofollow noopener" target="_blank">boludart</a>
<a href="https://www.deviantart.com/carmanekko" rel="nofollow noopener" target="_blank">carmanekko</a>
<span>Cesare_CBass</span>
<a href="https://www.deviantart.com/ezerart" rel="nofollow noopener" target="_blank">ezerart</a>
<a href="https://www.deviantart.com/flashythepegasus" rel="nofollow noopener" target="_blank">flashythepegasus</a>
<a href="https://www.deviantart.com/floriandx" rel="nofollow noopener" target="_blank">floriandx</a>
<span>Frander04</span>
<a href="https://www.deviantart.com/futuresushi" rel="nofollow noopener" target="_blank">futuresushi</a>
<span>gab_thebest</span>
<a href="https://www.deviantart.com/grand-emperor-z" rel="nofollow noopener" target="_blank">grand-emperor-z</a>
<a href="https://www.deviantart.com/hexechroma" rel="nofollow noopener" target="_blank">hexechroma</a>
<a href="https://www.deviantart.com/larryturbo" rel="nofollow noopener" target="_blank">larryturbo</a>
<a href="https://www.deviantart.com/leparagon" rel="nofollow noopener" target="_blank">leparagon</a>
<a href="https://www.deviantart.com/mbcmechachu" rel="nofollow noopener" target="_blank">mbcmechachu</a>
<a href="https://www.deviantart.com/multidiegodani" rel="nofollow noopener" target="_blank">multidiegodani</a>
<a href="https://www.deviantart.com/radicalcharizard" rel="nofollow noopener" target="_blank">radicalcharizard</a>
<a href="https://www.deviantart.com/robertovile" rel="nofollow noopener" target="_blank">robertovile</a>
<span>TraviS</span>
<a href="https://www.deviantart.com/ushcale" rel="nofollow noopener" target="_blank">ushcale</a>
<span>Vent</span>
<a href="https://www.deviantart.com/wolfang62" rel="nofollow noopener" target="_blank">wolfang62</a>
<a href="https://www.deviantart.com/zerudez" rel="nofollow noopener" target="_blank">zerudez</a>
</div>
<p>Missing your name? <a href="https://discord.com/users/161955738690912257">Contact me via Discord</a>. Links to external sites are not managed by me and have uncontrolled content.</p>
`,
    'utf-8',
  );
}

function writeDocumentFooter(stream: WriteStream) {
  stream.write(
    `</body>
</html>`,
    'utf-8',
  );
}

main();
