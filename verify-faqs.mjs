import fs from 'node:fs';
import { homeFaqs, exifRemoverFaqs, batchFaqs, gpsFaqs } from './src/lib/data/faqs.ts';

console.log('=== VERIFYING FAQS & WORD COUNTS ===\n');

// 1. FAQ Count & Keyword Verification
console.log('--- 1. FAQ Counts & Keyword Verification ---');
console.log('Home FAQs count:', homeFaqs.length);
console.log('EXIF Remover FAQs count:', exifRemoverFaqs.length);
console.log('Batch FAQs count:', batchFaqs.length);
console.log('GPS FAQs count:', gpsFaqs.length);

console.log('\n--- Checking Home FAQs for "exif remover" and "photo metadata remover" ---');
homeFaqs.forEach((f, i) => {
  const qLower = f.q.toLowerCase();
  const aLower = f.a.toLowerCase();
  const combined = qLower + ' ' + aLower;
  const hasExifRemover = combined.includes('exif remover');
  const hasPhotoMetadata = combined.includes('photo metadata remover');
  console.log(`Home FAQ ${i + 1}: [exif remover: ${hasExifRemover}] [photo metadata remover: ${hasPhotoMetadata}]`);
  console.log(`   Q: "${f.q}"`);
});

console.log('\n--- Checking EXIF Remover FAQs for "exif remover" and "photo metadata remover" ---');
exifRemoverFaqs.forEach((f, i) => {
  const qLower = f.q.toLowerCase();
  const aLower = f.a.toLowerCase();
  const combined = qLower + ' ' + aLower;
  const hasExifRemover = combined.includes('exif remover');
  const hasPhotoMetadata = combined.includes('photo metadata remover');
  console.log(`EXIF Remover FAQ ${i + 1}: [exif remover: ${hasExifRemover}] [photo metadata remover: ${hasPhotoMetadata}]`);
  console.log(`   Q: "${f.q}"`);
});

console.log('\n--- Checking Batch FAQs for Primary & Secondary Keywords in Question ---');
const primaryBatch = ['batch exif remover', 'remove exif data'];
const secondaryBatch = [
  'remove metadata from photo',
  'clear metadata from photo',
  'delete image metadata',
  'strip metadata from photo',
  'bulk image metadata remover',
  'picture metadata remover',
  'erase exif data',
  'photo metadata remover'
];

batchFaqs.forEach((f, i) => {
  const qLower = f.q.toLowerCase();
  const hasPrimary = primaryBatch.some(k => qLower.includes(k));
  const hasSecondary = secondaryBatch.some(k => qLower.includes(k));
  console.log(`Batch FAQ ${i + 1}: [Primary: ${hasPrimary}] [Secondary: ${hasSecondary}]`);
  console.log(`   Q: "${f.q}"`);
});

console.log('\n--- Checking GPS FAQs for Primary & Secondary Keywords in Question ---');
const primaryGps = ['remove gps data from photos', 'remove exif data', 'erase exif data'];
const secondaryGps = [
  'remove location data from pictures',
  'remove gps location from photos',
  'clear metadata from photo',
  'delete image metadata',
  'strip geotags from photos',
  'photo metadata remover',
  'picture metadata remover'
];

gpsFaqs.forEach((f, i) => {
  const qLower = f.q.toLowerCase();
  const hasPrimary = primaryGps.some(k => qLower.includes(k));
  const hasSecondary = secondaryGps.some(k => qLower.includes(k));
  console.log(`GPS FAQ ${i + 1}: [Primary: ${hasPrimary}] [Secondary: ${hasSecondary}]`);
  console.log(`   Q: "${f.q}"`);
});

// 2. Word Count Verification for each page (> 600 words)
console.log('\n--- 2. Word Count Verification (> 600 words) ---');
const pages = [
  './src/pages/index.astro',
  './src/pages/exif-remover.astro',
  './src/pages/batch-exif-remover.astro',
  './src/pages/remove-gps-data-from-photos.astro'
];

pages.forEach(p => {
  const text = fs.readFileSync(p, 'utf8');
  // Strip frontmatter, scripts, styles, and HTML tags
  const clean = text
    .replace(/---[\s\S]*?---/, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = clean.split(' ').filter(w => w.length > 0);
  console.log(`${p}: ${words.length} words -> PASS: ${words.length >= 600}`);
});

// 3. Concept Check (How to guide, examples, edge cases, topics)
console.log('\n--- 3. Required Concepts Verification ---');
const requiredConcepts = ['how-to guide', 'examples', 'edge cases'];
pages.forEach(p => {
  const text = fs.readFileSync(p, 'utf8').toLowerCase();
  const missing = requiredConcepts.filter(c => !text.includes(c));
  if (missing.length === 0) {
    console.log(`✓ ${p} covers all required concepts: how-to guide, examples, edge cases.`);
  } else {
    console.log(`❌ ${p} missing concepts: ${missing.join(', ')}`);
  }
});
