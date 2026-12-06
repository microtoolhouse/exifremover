import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ogDir = path.resolve('public/og');
if (!fs.existsSync(ogDir)) {
  fs.mkdirSync(ogDir, { recursive: true });
}

const ogImages = [
  {
    filename: 'og-home.png',
    badge: '100% IN-BROWSER • ZERO SERVER UPLOADS',
    title: 'Online EXIF Editor &amp; Remover',
    subtitle: 'Free online EXIF editor and photo metadata remover. Inspect and clean GPS, camera, and EXIF tags privately in your browser.',
    tag1: 'Inspect EXIF Data',
    tag2: 'Lossless Strip',
    tag3: 'Instant Verification'
  },
  {
    filename: 'og-exif-remover.png',
    badge: 'ONLINE IMAGE PRIVACY TOOL',
    title: 'EXIF Remover for Images',
    subtitle: 'Strip camera settings, timestamps, serial numbers, and GPS tags from JPG, PNG, and WebP images with 100% privacy.',
    tag1: 'JPEG &amp; PNG',
    tag2: 'WebP RIFF Chunks',
    tag3: 'Lossless Slicing'
  },
  {
    filename: 'og-batch-exif-remover.png',
    badge: 'BULK IMAGE METADATA CLEANER',
    title: 'Batch EXIF Remover Online',
    subtitle: 'Free bulk EXIF data remover and batch photo cleaner. Strip metadata from product, client, and AI photos at once and export as ZIP.',
    tag1: 'Mass EXIF Stripper',
    tag2: 'Lossless Cleaning',
    tag3: 'One-Click ZIP'
  },
  {
    filename: 'og-remove-gps-data.png',
    badge: 'FREE ONLINE GEO TAG TOOL',
    title: 'Geotag Remover',
    subtitle: 'Remove GPS from photo free online. Delete GPS data from image files and strip location from iPhone, Android, and Windows photos.',
    tag1: 'Delete GPS Data',
    tag2: 'iPhone &amp; Android',
    tag3: 'Zero Footprint'
  },
  {
    filename: 'og-pdf-metadata-remover.png',
    badge: 'CLIENT-SIDE PDF CLEANER',
    title: 'PDF Metadata Remover',
    subtitle: 'Inspect and strip Author, Title, Creator, Producer, timestamps, and XMP streams locally in your browser.',
    tag1: 'Info &amp; XMP Purge',
    tag2: 'Signature Guard',
    tag3: 'Batch ZIP Export'
  },
  {
    filename: 'og-video-metadata-remover.png',
    badge: 'LOSSLESS CONTAINER SCRUBBER',
    title: 'Video Metadata Remover',
    subtitle: 'Clean GPS tags, creation dates, and software metadata from MP4, MOV, MKV, WebM, and AVI without re-encoding.',
    tag1: 'MP4 • MOV • MKV',
    tag2: 'WebM • AVI',
    tag3: 'Zero Re-Encoding'
  },
  {
    filename: 'og-guides.png',
    badge: 'KNOWLEDGE BASE &amp; TUTORIALS',
    title: 'Photo Privacy Guides',
    subtitle: 'Step-by-step tutorials and technical standards for removing metadata on iPhone, Android, Mac, and Windows.',
    tag1: 'iOS &amp; Android Guides',
    tag2: 'EXIF vs IPTC vs XMP',
    tag3: 'Quality Analysis'
  },
  {
    filename: 'og-default.png',
    badge: 'FREE &amp; OPEN MICRO-UTILITY',
    title: 'EXIF Remover Online',
    subtitle: 'The privacy-first micro-tool for stripping EXIF, IPTC, and XMP metadata from your personal photos in seconds.',
    tag1: 'Zero Tracking',
    tag2: '100% Client-Side',
    tag3: 'Verified Clean'
  }
];

function createSvg({ badge, title, subtitle, tag1, tag2, tag3 }) {
  return `
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="bgGradient" cx="20%" cy="20%" r="90%">
      <stop offset="0%" stop-color="#18181B" />
      <stop offset="100%" stop-color="#09090B" />
    </radialGradient>
    <radialGradient id="blueGlow" cx="50%" cy="0%" r="70%">
      <stop offset="0%" stop-color="#2563EB" stop-opacity="0.25" />
      <stop offset="100%" stop-color="#2563EB" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="brandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2563EB" />
      <stop offset="100%" stop-color="#1D4ED8" />
    </linearGradient>
  </defs>

  <!-- Background -->
  <rect width="1200" height="630" fill="url(#bgGradient)" />
  <rect width="1200" height="630" fill="url(#blueGlow)" />

  <!-- Subtle border outline -->
  <rect x="20" y="20" width="1160" height="590" rx="24" fill="none" stroke="#27272A" stroke-width="2" />

  <!-- Brand Header -->
  <g transform="translate(80, 80)">
    <!-- Logo Icon -->
    <rect width="52" height="52" rx="12" fill="url(#brandGrad)" />
    <!-- SVG Camera/Shield Icon -->
    <path d="M16 26 L23 33 L36 19" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
    
    <text x="68" y="32" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="22" font-weight="700" fill="#FAFAFA" letter-spacing="-0.5px">EXIF Remover Online</text>
    <text x="68" y="48" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" font-weight="600" fill="#71717A" letter-spacing="1.5px">EXIFREMOVERONLINE.COM</text>
  </g>

  <!-- Badge -->
  <g transform="translate(80, 180)">
    <rect width="360" height="34" rx="17" fill="#18181B" stroke="#27272A" stroke-width="1.5" />
    <circle cx="18" cy="17" r="4.5" fill="#2563EB" />
    <text x="32" y="22" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11.5" font-weight="700" fill="#2563EB" letter-spacing="1.2px">${badge}</text>
  </g>

  <!-- Title -->
  <g transform="translate(80, 280)">
    <text x="0" y="0" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="52" font-weight="800" fill="#FAFAFA" letter-spacing="-1px">${title}</text>
  </g>

  <!-- Subtitle -->
  <g transform="translate(80, 335)">
    <foreignObject width="1040" height="110">
      <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 22px; line-height: 1.45; color: #A1A1AA;">
        ${subtitle}
      </div>
    </foreignObject>
  </g>

  <!-- Feature Pills Footer -->
  <g transform="translate(80, 480)">
    <!-- Pill 1 -->
    <rect x="0" y="0" width="220" height="42" rx="21" fill="#18181B" stroke="#27272A" stroke-width="1.5" />
    <circle cx="20" cy="21" r="4" fill="#10B981" />
    <text x="34" y="26" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#FAFAFA">${tag1}</text>

    <!-- Pill 2 -->
    <rect x="236" y="0" width="230" height="42" rx="21" fill="#18181B" stroke="#27272A" stroke-width="1.5" />
    <circle cx="256" cy="21" r="4" fill="#10B981" />
    <text x="270" y="26" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#FAFAFA">${tag2}</text>

    <!-- Pill 3 -->
    <rect x="482" y="0" width="230" height="42" rx="21" fill="#18181B" stroke="#27272A" stroke-width="1.5" />
    <circle cx="502" cy="21" r="4" fill="#10B981" />
    <text x="516" y="26" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="600" fill="#FAFAFA">${tag3}</text>
  </g>

  <!-- Safe in-browser stamp in bottom right -->
  <g transform="translate(940, 480)">
    <rect width="180" height="42" rx="8" fill="#18181B" stroke="#27272A" stroke-width="1" />
    <text x="90" y="26" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" font-weight="600" fill="#71717A" letter-spacing="1px">100% CLIENT-SIDE</text>
  </g>
</svg>
`;
}

async function generateAll() {
  console.log('Generating 1200x630 Open Graph images with sharp...');
  for (const item of ogImages) {
    const svgContent = createSvg(item);
    const destPath = path.join(ogDir, item.filename);
    await sharp(Buffer.from(svgContent))
      .png({ quality: 90 })
      .toFile(destPath);
    const stat = fs.statSync(destPath);
    console.log(`✓ Generated ${item.filename} (${stat.size} bytes)`);
  }
  console.log('All OG images generated successfully!');
}

generateAll().catch((err) => {
  console.error('Error generating OG images:', err);
  process.exit(1);
});
