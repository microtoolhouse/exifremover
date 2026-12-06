export const SITE_URL = 'https://exifremoveronline.com';
export const SITE_NAME = 'EXIF Remover Online';
export const SITE_TAGLINE = 'Free Online Photo Metadata & EXIF Remover';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og/og-default.png`;
export const DEFAULT_OG_IMAGE_ALT = 'EXIF Remover Online - Privacy-First In-Browser Photo Metadata Remover';

export const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  'name': SITE_NAME,
  'url': SITE_URL,
  'logo': `${SITE_URL}/favicon-96x96.png`,
  'description': 'Free online photo metadata and EXIF removal micro-utility. Engineered for privacy with 100% client-side in-browser image processing.'
};

export const webSiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  'name': SITE_NAME,
  'alternateName': [
    'EXIF Remover',
    'Free Photo Metadata Remover',
    'Remove EXIF Data Online'
  ],
  'url': SITE_URL,
  'description': 'Remove EXIF data, GPS location, and camera metadata online for free directly in your web browser.',
  'inLanguage': 'en-US'
};
