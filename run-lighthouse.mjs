import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';

console.log('=== RUNNING REAL LIGHTHOUSE CORE WEB VITALS AUDIT ===\n');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json'
};

const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath.endsWith('/')) reqPath += 'index.html';
  if (!path.extname(reqPath)) reqPath += '/index.html';

  const filePath = path.join(process.cwd(), 'dist', reqPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

await new Promise((resolve) => server.listen(0, resolve));
const PORT = server.address().port;
console.log(`Local static server running at http://127.0.0.1:${PORT}`);

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const filterArg = process.argv[2];
const allRoutes = [
  { name: 'Homepage', path: '/' },
  { name: 'EXIF Remover', path: '/exif-remover/' },
  { name: 'Batch EXIF Remover', path: '/batch-exif-remover/' },
  { name: 'GPS EXIF Remover', path: '/remove-gps-data-from-photos/' },
  { name: 'PDF Metadata Remover', path: '/pdf-metadata-remover/' },
  { name: 'Video Metadata Remover', path: '/video-metadata-remover/' }
];
const routesToTest = filterArg ? allRoutes.filter((r) => r.path.includes(filterArg)) : allRoutes;

let chrome;
const resultsSummary = [];

try {
  chrome = await chromeLauncher.launch({
    chromePath: fs.existsSync(chromePath) ? chromePath : undefined,
    chromeFlags: ['--headless', '--disable-gpu', '--no-sandbox']
  });

  for (const route of routesToTest) {
    const url = `http://127.0.0.1:${PORT}${route.path}`;
    console.log(`\n========================================`);
    console.log(`Testing Route: ${route.name} (${route.path})`);
    console.log(`========================================`);

    // 1. Mobile Audit
    console.log(`Running Mobile Lighthouse Audit for ${route.name}...`);
    const mobileOptions = {
      logLevel: 'silent',
      output: 'json',
      port: chrome.port,
      formFactor: 'mobile',
      screenEmulation: {
        mobile: true,
        width: 390,
        height: 844,
        deviceScaleFactor: 2,
        disabled: false
      }
    };

    const mobileResult = await lighthouse(url, mobileOptions);
    const mCats = mobileResult.lhr.categories;
    const mAudits = mobileResult.lhr.audits;

    const mPerf = Math.round(mCats.performance.score * 100);
    const mAcc = Math.round(mCats.accessibility.score * 100);
    const mBP = Math.round(mCats['best-practices'].score * 100);
    const mSeo = Math.round(mCats.seo.score * 100);
    const mLcp = mAudits['largest-contentful-paint'].displayValue;
    const mCls = mAudits['cumulative-layout-shift'].displayValue;
    const mTbt = mAudits['total-blocking-time'].displayValue;
    const mFcp = mAudits['first-contentful-paint'].displayValue;
    const mSi = mAudits['speed-index']?.displayValue || 'n/a';
    const mTotalKb = Math.round((mAudits['total-byte-weight']?.numericValue || 0) / 1024);
    const mSummaryItems = mAudits['resource-summary']?.details?.items || [];
    const mScriptKb = Math.round((mSummaryItems.find((i) => i.resourceType === 'script')?.transferSize || 0) / 1024);
    const mBlocking = (mAudits['render-blocking-resources']?.details?.items || []).map((i) => `${path.basename(i.url)}(${i.wastedMs}ms)`).join(', ');
    const mLcpEl = mAudits['largest-contentful-paint-element']?.details?.items?.[0]?.items?.[0]?.node?.snippet || '';

    console.log(`[Mobile] Perf: ${mPerf} | FCP: ${mFcp} | LCP: ${mLcp} | CLS: ${mCls} | TBT: ${mTbt} | SI: ${mSi} | JS: ${mScriptKb} KB | Total: ${mTotalKb} KB | Acc: ${mAcc} | BP: ${mBP} | SEO: ${mSeo}`);
    if (mBlocking) console.log(`  Render-blocking: ${mBlocking}`);
    if (mLcpEl) console.log(`  LCP element: ${mLcpEl.slice(0, 120)}`);

    // 2. Desktop Audit
    console.log(`Running Desktop Lighthouse Audit for ${route.name}...`);
    const desktopOptions = {
      logLevel: 'silent',
      output: 'json',
      port: chrome.port,
      formFactor: 'desktop',
      screenEmulation: {
        mobile: false,
        width: 1350,
        height: 940,
        deviceScaleFactor: 1,
        disabled: false
      },
      throttling: {
        rttMs: 40,
        throughputKbps: 10240,
        cpuSlowdownMultiplier: 1,
        requestLatencyMs: 0,
        downloadThroughputKbps: 0,
        uploadThroughputKbps: 0
      }
    };

    const desktopResult = await lighthouse(url, desktopOptions);
    const dCats = desktopResult.lhr.categories;
    const dAudits = desktopResult.lhr.audits;

    const dPerf = Math.round(dCats.performance.score * 100);
    const dAcc = Math.round(dCats.accessibility.score * 100);
    const dBP = Math.round(dCats['best-practices'].score * 100);
    const dSeo = Math.round(dCats.seo.score * 100);
    const dLcp = dAudits['largest-contentful-paint'].displayValue;
    const dCls = dAudits['cumulative-layout-shift'].displayValue;
    const dTbt = dAudits['total-blocking-time'].displayValue;
    const dFcp = dAudits['first-contentful-paint'].displayValue;
    const dSi = dAudits['speed-index']?.displayValue || 'n/a';
    const dTotalKb = Math.round((dAudits['total-byte-weight']?.numericValue || 0) / 1024);
    const dSummaryItems = dAudits['resource-summary']?.details?.items || [];
    const dScriptKb = Math.round((dSummaryItems.find((i) => i.resourceType === 'script')?.transferSize || 0) / 1024);

    console.log(`[Desktop] Perf: ${dPerf} | FCP: ${dFcp} | LCP: ${dLcp} | CLS: ${dCls} | TBT: ${dTbt} | SI: ${dSi} | JS: ${dScriptKb} KB | Total: ${dTotalKb} KB | Acc: ${dAcc} | BP: ${dBP} | SEO: ${dSeo}`);

    resultsSummary.push({
      route: route.name,
      path: route.path,
      mobile: { perf: mPerf, acc: mAcc, bp: mBP, seo: mSeo, fcp: mFcp, lcp: mLcp, cls: mCls, tbt: mTbt, si: mSi, jsKb: mScriptKb, totalKb: mTotalKb },
      desktop: { perf: dPerf, acc: dAcc, bp: dBP, seo: dSeo, fcp: dFcp, lcp: dLcp, cls: dCls, tbt: dTbt, si: dSi, jsKb: dScriptKb, totalKb: dTotalKb }
    });
  }

  console.log('\n\n========================================================================================');
  console.log('SUMMARY OF ALL AUDITED PAGES - LIGHTHOUSE CORE WEB VITALS');
  console.log('========================================================================================');
  console.table(resultsSummary.map((r) => ({
    Page: r.route,
    'Mob Perf': r.mobile.perf,
    'Mob FCP': r.mobile.fcp,
    'Mob LCP': r.mobile.lcp,
    'Mob CLS': r.mobile.cls,
    'Mob TBT': r.mobile.tbt,
    'Mob JS': `${r.mobile.jsKb} KB`,
    'Desk Perf': r.desktop.perf,
    'Desk LCP': r.desktop.lcp,
    'Desk CLS': r.desktop.cls,
    'Desk TBT': r.desktop.tbt,
    'Mob SEO': r.mobile.seo,
    'Mob Acc': r.mobile.acc
  })));
  console.log('========================================================================================\n');

} finally {
  if (chrome) await chrome.kill();
  server.close();
  console.log('Lighthouse test suite completed successfully.');
}
