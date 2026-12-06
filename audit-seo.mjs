import fs from 'node:fs';
import path from 'node:path';

console.log('=== RUNNING COMPREHENSIVE TECHNICAL SEO AUDIT ===\n');

function getHtmlFiles(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach((file) => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getHtmlFiles(fullPath));
    } else if (file.endsWith('.html')) {
      results.push(fullPath);
    }
  });
  return results;
}

const htmlFiles = getHtmlFiles('./dist');
console.log(`Auditing ${htmlFiles.length} generated HTML documents in dist/...\n`);

const auditResults = [];
const titles = new Map();
const descriptions = new Map();
const canonicals = new Set();
let totalErrors = 0;
let totalWarnings = 0;

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, '’')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–');
}

for (const file of htmlFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const decodedContent = decodeHtmlEntities(content).replace(/\s+/g, ' ');
  const relPath = path.relative('./dist', file).replace(/\\/g, '/');
  const isErrorPage = relPath === '404.html' || relPath === '500.html';

  const pageReport = {
    file: relPath,
    title: '',
    description: '',
    canonical: '',
    ogImage: '',
    schemas: [],
    faqCount: 0,
    errors: [],
    warnings: []
  };

  // 1. Title Check
  const titleMatch = content.match(/<title>([^<]*)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : '';
  pageReport.title = title;
  if (!title) {
    pageReport.errors.push('Missing <title> tag');
  } else {
    if (title.length < 35 && !isErrorPage) pageReport.warnings.push(`Short title (${title.length} chars): "${title}"`);
    if (title.length > 70) pageReport.warnings.push(`Long title (${title.length} chars): "${title}"`);
    if (titles.has(title) && !isErrorPage) {
      pageReport.errors.push(`Duplicate title with ${titles.get(title)}: "${title}"`);
    } else {
      titles.set(title, relPath);
    }
  }

  // 2. Meta Description Check
  const descMatch = content.match(/<meta\s+name=["']description["']\s+content="([^"]*)"/i) ||
                    content.match(/<meta\s+name=["']description["']\s+content='([^']*)'/i);
  const desc = descMatch ? descMatch[1].trim() : '';
  pageReport.description = desc;
  if (!desc) {
    pageReport.errors.push('Missing meta description');
  } else {
    if (desc.length < 50 && !isErrorPage) pageReport.warnings.push(`Short meta description (${desc.length} chars)`);
    if (desc.length > 175) pageReport.warnings.push(`Long meta description (${desc.length} chars)`);
    if (descriptions.has(desc) && !isErrorPage) {
      pageReport.errors.push(`Duplicate meta description with ${descriptions.get(desc)}`);
    } else {
      descriptions.set(desc, relPath);
    }
  }

  // 3. Canonical Tag Check
  const canonicalMatch = content.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']*)["']/i);
  const canonical = canonicalMatch ? canonicalMatch[1].trim() : '';
  pageReport.canonical = canonical || '(omitted on error page)';
  if (!canonical) {
    if (!isErrorPage) {
      pageReport.errors.push('Missing canonical tag');
    }
  } else {
    if (!canonical.startsWith('https://exifremoveronline.com')) {
      pageReport.errors.push(`Invalid canonical domain: ${canonical}`);
    }
    if (isErrorPage && canonical === 'https://exifremoveronline.com/') {
      pageReport.errors.push('Error page must not canonicalize to the homepage');
    }
    canonicals.add(canonical);
  }

  // 4. Open Graph (OG) Checks
  const ogProps = [
    'og:type',
    'og:title',
    'og:description',
    'og:url',
    'og:site_name',
    'og:image',
    'og:image:width',
    'og:image:height',
    'og:image:alt',
    'og:locale'
  ];

  for (const prop of ogProps) {
    const ogMatch = content.match(new RegExp(`<meta\\s+property=["']${prop}["']\\s+content="([^"]*)"`, 'i')) ||
                    content.match(new RegExp(`<meta\\s+property=["']${prop}["']\\s+content='([^']*)'`, 'i'));
    if (!ogMatch) {
      pageReport.errors.push(`Missing Open Graph property: ${prop}`);
    } else {
      const val = ogMatch[1].trim();
      if (!val) pageReport.errors.push(`Empty Open Graph property: ${prop}`);
      if (prop === 'og:image') {
        pageReport.ogImage = val;
        // Verify image exists in dist
        try {
          const urlObj = new URL(val);
          const localPath = path.join('./dist', urlObj.pathname);
          if (!fs.existsSync(localPath)) {
            pageReport.errors.push(`Open Graph image file does not exist at ${localPath} (${val})`);
          }
        } catch (e) {
          pageReport.errors.push(`Invalid Open Graph image URL: ${val}`);
        }
      }
    }
  }

  // 5. Twitter Card Checks
  const twitterProps = [
    'twitter:card',
    'twitter:title',
    'twitter:description',
    'twitter:image',
    'twitter:image:alt'
  ];

  for (const prop of twitterProps) {
    const twMatch = content.match(new RegExp(`<meta\\s+name=["']${prop}["']\\s+content="([^"]*)"`, 'i')) ||
                    content.match(new RegExp(`<meta\\s+name=["']${prop}["']\\s+content='([^']*)'`, 'i'));
    if (!twMatch) {
      pageReport.errors.push(`Missing Twitter Card property: ${prop}`);
    } else {
      const val = twMatch[1].trim();
      if (!val) pageReport.errors.push(`Empty Twitter Card property: ${prop}`);
    }
  }

  // 6. Robots Directive Check
  const robotsMatch = content.match(/<meta\s+name=["']robots["']\s+content=["']([^"']*)["']/i);
  const robots = robotsMatch ? robotsMatch[1].trim() : '';
  if (isErrorPage) {
    if (!robots.includes('noindex')) {
      pageReport.errors.push(`${relPath} must have noindex directive`);
    }
  } else {
    if (robots.includes('noindex')) {
      pageReport.errors.push('Indexable page erroneously has noindex directive');
    }
  }

  // 7. Structured Data Checks
  const jsonLdMatches = Array.from(content.matchAll(/<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/gi));
  const parsedSchemas = [];
  let faqPageCount = 0;

  for (const match of jsonLdMatches) {
    const rawJson = match[1].trim();
    try {
      const parsed = JSON.parse(rawJson);
      const schemaList = Array.isArray(parsed) ? parsed : [parsed];
      for (const s of schemaList) {
        parsedSchemas.push(s);
        const type = s['@type'];
        pageReport.schemas.push(type);
        if (type === 'FAQPage') {
          faqPageCount++;
          const questions = s.mainEntity || [];
          pageReport.faqCount = questions.length;
          if (questions.length === 0) {
            pageReport.errors.push('FAQPage schema has empty mainEntity array');
          }
          // Verify that BOTH questions and answers exist in visible page content
          for (const qObj of questions) {
            const qText = qObj.name;
            const aText = qObj.acceptedAnswer?.text;
            if (!qText || !aText) {
              pageReport.errors.push(`Incomplete Question/Answer in FAQPage: ${qText}`);
            } else {
              const cleanQ = qText.replace(/\s+/g, ' ').trim();
              const cleanA = aText.replace(/\s+/g, ' ').trim();
              if (!decodedContent.includes(cleanQ)) {
                pageReport.errors.push(`FAQ question in schema not found in page HTML: "${cleanQ}"`);
              }
              if (!decodedContent.includes(cleanA)) {
                pageReport.errors.push(`FAQ answer in schema not found in page HTML for: "${cleanQ}"`);
              }
            }
          }
        }
      }
    } catch (err) {
      pageReport.errors.push(`Invalid JSON-LD syntax: ${err.message}`);
    }
  }

  if (faqPageCount > 1) {
    pageReport.errors.push(`Duplicate FAQPage schemas detected (${faqPageCount} instances)`);
  }

  // Tool landing pages must have SoftwareApplication schema and FAQPage schema
  const isToolPage = [
    'index.html',
    'exif-remover/index.html',
    'batch-exif-remover/index.html',
    'remove-gps-data-from-photos/index.html',
    'pdf-metadata-remover/index.html',
    'video-metadata-remover/index.html'
  ].includes(relPath);

  if (isToolPage) {
    const hasSoftwareApp = parsedSchemas.some((s) => ['SoftwareApplication', 'WebApplication'].includes(s['@type']));
    const hasFaqPage = parsedSchemas.some((s) => s['@type'] === 'FAQPage');
    if (!hasSoftwareApp) {
      pageReport.errors.push('Tool landing page missing SoftwareApplication/WebApplication schema');
    }
    if (!hasFaqPage) {
      pageReport.errors.push('Tool landing page missing FAQPage schema');
    }
  }

  // Homepage specific checks (WebSite and Organization)
  if (relPath === 'index.html') {
    const hasWebSite = parsedSchemas.some((s) => s['@type'] === 'WebSite');
    const hasOrg = parsedSchemas.some((s) => s['@type'] === 'Organization');
    if (!hasWebSite) pageReport.errors.push('Homepage missing WebSite schema');
    if (!hasOrg) pageReport.errors.push('Homepage missing Organization schema');
  }

  // Pages with visible breadcrumbs should have BreadcrumbList schema
  if (content.includes('aria-label="Breadcrumb"')) {
    const hasBreadcrumbs = parsedSchemas.some((s) => s['@type'] === 'BreadcrumbList');
    if (!hasBreadcrumbs) pageReport.errors.push('Page has visible breadcrumbs but missing BreadcrumbList schema');
  }

  // 8. Headings Check
  const h1Matches = Array.from(content.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi));
  if (h1Matches.length === 0) {
    pageReport.errors.push('Missing <h1> tag');
  } else if (h1Matches.length > 1) {
    pageReport.warnings.push(`Multiple <h1> tags found (${h1Matches.length})`);
  }

  const h2Matches = Array.from(content.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi));
  if (h2Matches.length === 0 && !isErrorPage) {
    pageReport.warnings.push('No <h2> tags found for content hierarchy');
  }

  // 9. Static HTML size check
  if (content.length < 1500) {
    pageReport.warnings.push(`Page content is suspiciously small (${content.length} bytes)`);
  }

  if (pageReport.errors.length > 0) totalErrors += pageReport.errors.length;
  if (pageReport.warnings.length > 0) totalWarnings += pageReport.warnings.length;
  auditResults.push(pageReport);
}

// Check Sitemap against Canonical URLs
console.log('--- Checking Sitemap against Built Routes ---');
const sitemapContent = fs.readFileSync('./dist/sitemap-0.xml', 'utf8');
const sitemapUrls = Array.from(sitemapContent.matchAll(/<loc>([^<]*)<\/loc>/g)).map((m) => m[1]);

console.log(`Found ${sitemapUrls.length} URLs in dist/sitemap-0.xml.`);

let sitemapMismatch = 0;
for (const url of sitemapUrls) {
  if (url.includes('404') || url.includes('500')) {
    console.error(`ERROR: Sitemap contains error page: ${url}`);
    totalErrors++;
  }
  if (!canonicals.has(url)) {
    console.error(`ERROR: Sitemap contains URL not matching any canonical: ${url}`);
    sitemapMismatch++;
    totalErrors++;
  }
}

// Check Robots.txt
console.log('--- Checking robots.txt ---');
const robotsContent = fs.readFileSync('./public/robots.txt', 'utf8');
if (!robotsContent.includes('Sitemap: https://exifremoveronline.com/sitemap-index.xml')) {
  console.error('ERROR: robots.txt missing Sitemap directive');
  totalErrors++;
} else {
  console.log('✓ robots.txt correctly references https://exifremoveronline.com/sitemap-index.xml');
}

// Check Internal Links, Trailing Slashes & Orphaned Pages
console.log('--- Checking Internal Links & Orphaned Pages ---');
const incomingLinks = new Map();
for (const url of sitemapUrls) {
  incomingLinks.set(new URL(url).pathname, 0);
}

let brokenInternalLinks = 0;
let nonTrailingSlashLinks = 0;
let nonCanonicalLinks = 0;

for (const file of htmlFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const relPath = path.relative('./dist', file).replace(/\\/g, '/');
  const currentPathname = relPath === 'index.html' ? '/' : '/' + relPath.replace(/index\.html$/, '');
  const hrefMatches = Array.from(content.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["']/gi));

  for (const m of hrefMatches) {
    const rawHref = m[1].trim();
    if (rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) continue;

    if (rawHref.startsWith('http://exifremoveronline.com') || rawHref.includes('://www.exifremoveronline.com')) {
      console.error(`ERROR: Non-canonical internal URL in ${relPath}: ${rawHref}`);
      nonCanonicalLinks++;
      totalErrors++;
      continue;
    }

    if (rawHref.startsWith('http://') || rawHref.startsWith('https://')) {
      continue; // external link
    }

    if (!rawHref.startsWith('/')) continue;

    const cleanHref = rawHref.split('#')[0].split('?')[0];
    if (!cleanHref) continue;

    const hasFileExt = /\.[a-z0-9]{2,6}$/i.test(cleanHref);
    if (!hasFileExt && cleanHref !== '/' && !cleanHref.endsWith('/')) {
      console.error(`ERROR: Internal link missing trailing slash in ${relPath}: ${rawHref}`);
      nonTrailingSlashLinks++;
      totalErrors++;
    }

    const targetFile = cleanHref === '/'
      ? path.join('./dist', 'index.html')
      : hasFileExt
        ? path.join('./dist', cleanHref)
        : path.join('./dist', cleanHref, 'index.html');

    if (!fs.existsSync(targetFile)) {
      console.error(`ERROR: Broken internal link in ${relPath}: ${rawHref} -> missing ${targetFile}`);
      brokenInternalLinks++;
      totalErrors++;
    } else if (!hasFileExt && incomingLinks.has(cleanHref) && cleanHref !== currentPathname) {
      incomingLinks.set(cleanHref, incomingLinks.get(cleanHref) + 1);
    }
  }
}

const orphanedPages = Array.from(incomingLinks.entries()).filter(([, count]) => count === 0);
if (orphanedPages.length > 0) {
  for (const [pagePath] of orphanedPages) {
    console.warn(`WARN: Orphaned indexable page (0 incoming internal links): ${pagePath}`);
    totalWarnings++;
  }
} else {
  console.log(`✓ Zero orphaned pages across all ${incomingLinks.size} sitemap routes.`);
}
console.log(`✓ Internal link check: ${brokenInternalLinks} broken, ${nonTrailingSlashLinks} missing trailing slash, ${nonCanonicalLinks} non-canonical.`);

// Print Audit Results Summary
console.log('\n--- PAGE-BY-PAGE AUDIT REPORT ---');
for (const r of auditResults) {
  const status = r.errors.length > 0 ? 'FAIL' : (r.warnings.length > 0 ? 'WARN' : 'PASS');
  console.log(`[${status}] ${r.file}`);
  console.log(`  Title (${r.title.length}c): "${r.title}"`);
  console.log(`  Desc (${r.description.length}c): "${r.description.slice(0, 60)}..."`);
  console.log(`  Canonical: ${r.canonical}`);
  console.log(`  OG Image: ${r.ogImage}`);
  console.log(`  Schemas: [${r.schemas.join(', ')}]${r.faqCount ? ` (FAQs: ${r.faqCount})` : ''}`);
  r.errors.forEach((e) => console.log(`  ❌ ERROR: ${e}`));
  r.warnings.forEach((w) => console.log(`  ⚠️ WARN: ${w}`));
}

console.log(`\n======================================================`);
console.log(`TECHNICAL SEO AUDIT COMPLETED: ${totalErrors} Errors, ${totalWarnings} Warnings.`);
console.log(`======================================================\n`);

if (totalErrors > 0) {
  process.exit(1);
}
