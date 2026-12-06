import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const publicDir = path.resolve('public');

const lightweightSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="16" fill="#2563EB"/>
  <path d="M32 13L17 19.5V31C17 40.8 23.4 49.4 32 52C40.6 49.4 47 40.8 47 31V19.5L32 13Z" stroke="#FFFFFF" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M25.5 32.5L30 37L39 27.5" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;

async function generateIcons() {
  // 1. Write lightweight favicon.svg
  const svgPath = path.join(publicDir, 'favicon.svg');
  fs.writeFileSync(svgPath, lightweightSvg, 'utf8');
  console.log(`✓ Generated favicon.svg (${Buffer.byteLength(lightweightSvg)} bytes)`);

  // 2. Render PNG variants with sharp
  const targets = [
    { name: 'favicon-96x96.png', size: 96 },
    { name: 'apple-touch-icon.png', size: 180 },
    { name: 'web-app-manifest-192x192.png', size: 192 },
    { name: 'web-app-manifest-512x512.png', size: 512 }
  ];

  const svgBuf = Buffer.from(lightweightSvg);

  for (const t of targets) {
    const dest = path.join(publicDir, t.name);
    await sharp(svgBuf).resize(t.size, t.size).png().toFile(dest);
    console.log(`✓ Generated ${t.name} (${fs.statSync(dest).size} bytes)`);
  }

  // 3. Create valid PNG-wrapped 32x32 favicon.ico
  const png32 = await sharp(svgBuf).resize(32, 32).png().toBuffer();
  const icoHeader = Buffer.alloc(6);
  icoHeader.writeUInt16LE(0, 0); // Reserved
  icoHeader.writeUInt16LE(1, 2); // ICO type
  icoHeader.writeUInt16LE(1, 4); // 1 image

  const dirEntry = Buffer.alloc(16);
  dirEntry.writeUInt8(32, 0); // width
  dirEntry.writeUInt8(32, 1); // height
  dirEntry.writeUInt8(0, 2);  // color count
  dirEntry.writeUInt8(0, 3);  // reserved
  dirEntry.writeUInt16LE(1, 4); // color planes
  dirEntry.writeUInt16LE(32, 6); // bpp
  dirEntry.writeUInt32LE(png32.length, 8); // bytes in res
  dirEntry.writeUInt32LE(22, 12); // offset

  const icoBuffer = Buffer.concat([icoHeader, dirEntry, png32]);
  fs.writeFileSync(path.join(publicDir, 'favicon.ico'), icoBuffer);
  console.log(`✓ Generated favicon.ico (${icoBuffer.length} bytes)`);
}

generateIcons().catch((err) => {
  console.error(err);
  process.exit(1);
});
