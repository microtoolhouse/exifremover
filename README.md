# EXIF Remover Online (exifremoveronline.com)

A production-ready, privacy-first, SEO-focused web micro-utility built to strip hidden EXIF metadata, GPS geotags, camera serials, and timestamps directly in the user's web browser.

- **Production Domain:** [https://exifremoveronline.com](https://exifremoveronline.com)
- **Primary Keyword:** `remove exif data`
- **Processing Architecture:** 100% Client-Side In-Browser Processing (HTML5 File API + Typed Arrays)
- **Design Aesthetic:** Vercel Geist design system (Light / Dark mode, hairline cards, tight tracking)
- **Deployment Platform:** Cloudflare Pages (Zero server compute costs)
- **Monetization Readiness:** Google AdSense configurable integration with zero Cumulative Layout Shift (CLS)

---

## Key Features

1. **100% Client-Side Privacy:** Images are never transmitted across a network socket or uploaded to a remote server. All parsing, binary segment slicing, and verification happen locally in the browser runtime.
2. **Lossless Binary Slicing:** Excises JPEG APP1 (EXIF/XMP) and APP13 (IPTC) markers, PNG metadata chunks (`eXIf`, `tEXt`, `zTXt`, `iTXt`), and WebP RIFF chunks without decoding or recompressing pixels. 0% loss of visual sharpness.
3. **Smart Orientation Normalization:** When a mobile photo carries an EXIF orientation flag (`> 1`), our engine normalizes the pixel data so the image never displays sideways.
4. **Before & After Independent Verification:** Output files are independently re-scanned using `exifr` to audit and confirm that zero privacy tags remain.
5. **Batch Processing & ZIP Download:** Select up to 50 photos simultaneously, process them in parallel microtasks without freezing the UI, and download all files bundled in an organized ZIP file via `jszip`.
6. **Complete Technical SEO:** Static HTML generation with Astro 5, `@astrojs/sitemap`, OpenGraph metadata, Twitter cards, and structured JSON-LD schemas (`WebApplication`, `FAQPage`, `Article`, `BreadcrumbList`).

---

## Project Structure

```text
├── public/
│   ├── _headers            # Cloudflare Pages security headers (CSP, HSTS, Permissions-Policy)
│   ├── ads.txt             # Google AdSense authorized sellers configuration
│   ├── robots.txt          # Crawling directives referencing XML sitemap
│   ├── favicon.svg         # SVG vector brand icon
│   ├── site.webmanifest    # Progressive Web App manifest
│   └── *.png               # Apple touch icons & app icons
├── src/
│   ├── components/
│   │   ├── ads/            # AdSense-ready components with zero CLS reservation
│   │   ├── layout/         # Header (with dark mode) & Footer
│   │   ├── seo/            # SEOHead & Breadcrumbs components
│   │   ├── sections/       # Hero, Features, HowItWorks, FAQ, SupportedFormats, etc.
│   │   └── tool/           # ExifTool interactive client-side engine
│   ├── layouts/            # BaseLayout with semantic HTML & skip link
│   ├── lib/
│   │   ├── data/           # FAQs & static structured data
│   │   ├── metadata/       # Binary parsers (JPEG, PNG, WebP), reader, and verifier
│   │   ├── utils/          # Formatting & filename utilities
│   │   └── zip/            # JSZip client-side batch packaging
│   ├── pages/              # Static routes (Home, GPS, Batch, Guides, Legal, 404)
│   └── styles/             # Tailwind v4 CSS and Geist design tokens
├── test-parsers.mjs        # Automated unit test suite for binary strippers
└── astro.config.mjs        # Astro configuration with Tailwind & Sitemap
```

---

## Local Development & Testing

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Automated Parser Unit Tests
```bash
npm test
```
Tests assert that mock JPEG, PNG, and WebP buffers with real EXIF, IPTC, and comment segments have their metadata stripped while retaining valid image headers and container structures.

### 3. Start Development Server
```bash
npm run dev
# or in background mode:
npx astro dev --background
```
Open [http://localhost:4321](http://localhost:4321) in your browser.

### 4. Build Production Static Bundle
```bash
npm run build
```
Generates 17 optimized static HTML pages, XML sitemaps, and bundled client assets in the `dist/` directory.

### 5. Preview Production Build
```bash
npm run preview
```

---

## Cloudflare Pages Deployment Guide

Deploying `exifremoveronline.com` to Cloudflare Pages takes under 2 minutes:

1. **Push Repository to GitHub / GitLab:**
   ```bash
   git init
   git add .
   git commit -m "feat: complete production exif remover website"
   git branch -M main
   git remote add origin <your-git-remote>
   git push -u origin main
   ```

2. **Connect Cloudflare Pages:**
   - Log into the [Cloudflare Dashboard](https://dash.cloudflare.com/).
   - Navigate to **Workers & Pages** &rarr; **Create application** &rarr; **Pages** &rarr; **Connect to Git**.
   - Select the repository.

3. **Configure Build Settings:**
   - **Framework preset:** `Astro`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment variables:**
     - `NODE_VERSION`: `22`

4. **Custom Domain Setup:**
   - In your Cloudflare Pages project settings, go to **Custom domains**.
   - Click **Set up a custom domain** and enter: `exifremoveronline.com`.
   - Cloudflare will automatically provision SSL certificates and configure DNS records.
   - Add a CNAME redirect for `www.exifremoveronline.com` pointing to the apex domain.

---

## Google Search Console & AdSense Integration

### Google Search Console
1. Log in to [Google Search Console](https://search.google.com/search-console).
2. Add Property: `https://exifremoveronline.com` (URL prefix or Domain DNS verification).
3. Submit Sitemap: Navigate to **Sitemaps** &rarr; enter `sitemap-index.xml` &rarr; click **Submit**.

### Google AdSense Setup
1. Apply for AdSense approval at [google.com/adsense](https://www.google.com/adsense/).
2. Once approved, update `public/ads.txt` with your publisher ID:
   ```text
   google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
   ```
3. In `src/components/ads/AdSlot.astro`, set `ADSENSE_ENABLED = true` and update `ADSENSE_CLIENT` with your publisher ID (`ca-pub-XXXXXXXXXXXXXXXX`).

---

## License

MIT License. Free for personal and commercial usage.
