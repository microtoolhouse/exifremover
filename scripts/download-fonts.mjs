import fs from 'node:fs';
import path from 'node:path';

const fontsDir = path.join(process.cwd(), 'public', 'fonts');
if (!fs.existsSync(fontsDir)) {
  fs.mkdirSync(fontsDir, { recursive: true });
}

const cssUrl = 'https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap';

console.log('Fetching Google Fonts stylesheet...');
const res = await fetch(cssUrl, {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  }
});

const css = await res.text();
console.log('CSS received. Extracting woff2 URLs...');

// Match latin woff2 blocks
const fontFaces = [];
const blocks = css.split('@font-face');

for (const block of blocks) {
  if (!block.includes('unicode-range') || !block.includes('src: url(')) continue;
  
  // We prioritize latin charset
  const isLatin = block.includes('U+0000-00FF') || block.includes('latin');
  if (!isLatin) continue;

  const weightMatch = block.match(/font-weight:\s*(\d+)/);
  const urlMatch = block.match(/src:\s*url\((https:\/\/[^)]+\.woff2)\)/);
  
  if (weightMatch && urlMatch) {
    fontFaces.push({
      weight: weightMatch[1],
      url: urlMatch[1]
    });
  }
}

console.log(`Found ${fontFaces.length} latin font files. Downloading...`);

for (const f of fontFaces) {
  const fileName = `poppins-latin-${f.weight}.woff2`;
  const filePath = path.join(fontsDir, fileName);
  
  console.log(`Downloading weight ${f.weight} from ${f.url}...`);
  const fontRes = await fetch(f.url);
  const buffer = Buffer.from(await fontRes.arrayBuffer());
  fs.writeFileSync(filePath, buffer);
  console.log(`✓ Saved ${fileName} (${buffer.length} bytes)`);
}

console.log('All fonts downloaded successfully!');
