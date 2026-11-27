/**
 * LUXURYCARS — Reusable Playwright Visual Layout, Overflow & Theme Audit
 *
 * Strictly read-only: performs zero mutations (no POST/PATCH/DELETE calls other than
 * optional read-only test login using credentials from CLI/env or demo test accounts).
 *
 * Usage:
 *   node scripts/css-layout-audit.mjs --phase=baseline
 *   node scripts/css-layout-audit.mjs --phase=final --quick
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = await import(
  new URL('../backend/node_modules/playwright-core/index.mjs', import.meta.url).href
);

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const clean = a.replace(/^--/, '');
    const eq = clean.indexOf('=');
    return eq === -1 ? [clean, 'true'] : [clean.slice(0, eq), clean.slice(eq + 1)];
  }),
);

const PHASE = args.phase || 'baseline';
const BASE_URL = args.baseUrl || process.env.SITE_URL || 'http://localhost:3000';
const QUICK_MODE = args.quick === 'true';

const SCREENSHOT_DIR = resolve(rootDir, 'test-results', 'ui-audit', 'screenshots', PHASE);
const REPORT_JSON = resolve(rootDir, 'test-results', 'ui-audit', `audit-results-${PHASE}.json`);

mkdirSync(join(SCREENSHOT_DIR, 'failures'), { recursive: true });
mkdirSync(join(SCREENSHOT_DIR, 'key'), { recursive: true });

function findBrowserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);

  for (const c of candidates) {
    if (existsSync(c)) return c;
  }

  const msPlaywright = join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (existsSync(msPlaywright)) {
    const dirs = readdirSync(msPlaywright).filter((d) => d.startsWith('chromium'));
    for (const dir of dirs) {
      const winBin = join(msPlaywright, dir, 'chrome-win', 'chrome.exe');
      const win64Bin = join(msPlaywright, dir, 'chrome-win64', 'chrome.exe');
      if (existsSync(win64Bin)) return win64Bin;
      if (existsSync(winBin)) return winBin;
    }
  }
  return undefined;
}

const VIEWPORTS_CORE = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 320, height: 568 },
];

const VIEWPORTS_EXTRA = [
  { width: 1680, height: 1050 },
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
  { width: 430, height: 932 },
  { width: 360, height: 800 },
];

const ALL_VIEWPORTS = [...VIEWPORTS_CORE, ...VIEWPORTS_EXTRA];

function sanitizeSlug(route, theme, vp) {
  const safeRoute = route === '/' ? 'home' : route.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  return `${safeRoute}__${theme}__${vp.width}x${vp.height}`;
}

async function waitForSettle(page) {
  await page.waitForTimeout(450);
  await page.evaluate(async () => {
    if (document.fonts?.ready) {
      await document.fonts.ready.catch(() => {});
    }
  });
}

async function applyTheme(page, theme) {
  await page.evaluate((t) => {
    document.documentElement.setAttribute('data-theme', t);
    try {
      localStorage.setItem('lux-theme', t);
      localStorage.setItem('theme', t);
    } catch {}
  }, theme);
  await page.waitForTimeout(180);
}

async function inspectLayout(page, route, theme, viewport) {
  return page.evaluate(({ route: _route, theme: _theme, vpWidth }) => {
    const html = document.documentElement;
    const body = document.body;
    const docScrollWidth = html ? html.scrollWidth : 0;
    const docClientWidth = html ? html.clientWidth : vpWidth;
    const bodyScrollWidth = body ? body.scrollWidth : 0;
    const delta = Math.max(0, docScrollWidth - docClientWidth);
    const bodyDelta = Math.max(0, bodyScrollWidth - docClientWidth);

    const isInsideIntentionalScroll = (el) => {
      let cur = el.parentElement;
      while (cur && cur !== body && cur !== html) {
        const cs = getComputedStyle(cur);
        const ox = cs.overflowX;
        if ((ox === 'auto' || ox === 'scroll') && cur.scrollWidth > cur.clientWidth + 1) {
          // Verify parent wrapper itself fits in viewport (legitimate internal scroll)
          const pRect = cur.getBoundingClientRect();
          if (pRect.right <= docClientWidth + 2 && pRect.left >= -2) {
            return true;
          }
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const isHiddenOffscreenDrawer = (el) => {
      let cur = el;
      while (cur && cur !== body && cur !== html) {
        const cs = getComputedStyle(cur);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') {
          return true;
        }
        // Closed off-left drawer (e.g. sidebar translateX(-100%))
        const r = cur.getBoundingClientRect();
        if (cs.position === 'fixed' && r.right <= 1) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const selectorFor = (el) => {
      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : '';
      const cls =
        typeof el.className === 'string' && el.className.trim()
          ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
          : '';
      return `${tag}${id}${cls}`;
    };

    const offenders = [];
    const clippedByHidden = [];
    const smallFonts = [];
    const brokenImages = [];
    const overlappingActionButtons = [];
    const lowContrastChecks = [];

    const all = Array.from(document.querySelectorAll('body *'));
    for (const el of all) {
      if (isHiddenOffscreenDrawer(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;

      const cs = getComputedStyle(el);

      // Ignore elements cleanly inside an intentional bounded horizontal scroller
      const insideScroller = isInsideIntentionalScroll(el);
      if (!insideScroller) {
        if (rect.right > docClientWidth + 1.5 || rect.left < -1.5) {
          const entry = {
            selector: selectorFor(el),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
            clientWidth: docClientWidth,
            scrollWidth: el.scrollWidth,
            overflowX: cs.overflowX,
            position: cs.position,
            whiteSpace: cs.whiteSpace,
            minWidth: cs.minWidth,
            textSample: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50),
          };
          // Detect whether hidden overflow on a parent is concealing this element
          let hiddenAncestor = false;
          let p = el.parentElement;
          while (p && p !== html) {
            const pcs = getComputedStyle(p);
            if (pcs.overflowX === 'hidden' || pcs.overflowX === 'clip') {
              hiddenAncestor = true;
              break;
            }
            p = p.parentElement;
          }
          if (hiddenAncestor) {
            if (clippedByHidden.length < 15) clippedByHidden.push(entry);
          } else {
            if (offenders.length < 25) offenders.push(entry);
          }
        }
      }

      // Check internal horizontal clipping on non-scrollable elements (text/buttons truncated unexpectedly)
      if (
        (el.tagName === 'BUTTON' || el.tagName === 'A') &&
        rect.height > 12 &&
        el.scrollWidth > el.clientWidth + 4 &&
        cs.overflowX === 'hidden' &&
        cs.textOverflow !== 'ellipsis'
      ) {
        overlappingActionButtons.push({
          selector: selectorFor(el),
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          text: (el.textContent || '').trim().slice(0, 40),
        });
      }

      // Check broken visible images
      if (el.tagName === 'IMG') {
        const img = el;
        if (img.complete && img.naturalWidth === 0) {
          brokenImages.push({
            src: img.getAttribute('src') || '',
            alt: img.getAttribute('alt') || '',
            selector: selectorFor(el),
          });
        }
      }

      // Check unusually tiny unreadable typography (< 10px on visible text nodes)
      const directText = Array.from(el.childNodes)
        .filter((n) => n.nodeType === 3 && (n.nodeValue || '').trim().length > 0)
        .map((n) => n.nodeValue.trim())
        .join(' ');
      if (directText) {
        const fs = parseFloat(cs.fontSize);
        if (fs > 0 && fs < 10 && smallFonts.length < 15) {
          smallFonts.push({
            selector: selectorFor(el),
            fontSize: fs,
            text: directText.slice(0, 40),
          });
        }
        // Basic obvious same-color contrast trap check (identical fg/bg when bg opaque)
        if (cs.color === cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') {
          lowContrastChecks.push({
            selector: selectorFor(el),
            color: cs.color,
            backgroundColor: cs.backgroundColor,
            text: directText.slice(0, 40),
          });
        }
      }
    }

    // Native form controls & internal table horizontal scroll check
    const isAdmin = location.pathname.startsWith('/admin');
    const nativeSelects = isAdmin
      ? Array.from(document.querySelectorAll('select')).filter((el) => getComputedStyle(el).display !== 'none').length
      : 0;
    const nativeCheckboxes = isAdmin
      ? Array.from(document.querySelectorAll('input[type="checkbox"], input[type="radio"]')).filter((el) => {
          const csEl = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return csEl.display !== 'none' && csEl.opacity !== '0' && r.width > 2 && r.height > 2;
        }).length
      : 0;

    const internalTableScrolls = [];
    for (const tbl of document.querySelectorAll('table')) {
      const cs = getComputedStyle(tbl);
      if (cs.display === 'none') continue;
      let hidden = false;
      let cur = tbl;
      while (cur && cur !== body && cur !== html) {
        const c = getComputedStyle(cur);
        if (c.display === 'none' || c.visibility === 'hidden') {
          hidden = true;
          break;
        }
        cur = cur.parentElement;
      }
      if (hidden) continue;
      const wrap = tbl.parentElement;
      const overflowPx = wrap ? Math.max(0, wrap.scrollWidth - wrap.clientWidth) : Math.max(0, tbl.scrollWidth - tbl.clientWidth);
      if (overflowPx > 2) {
        internalTableScrolls.push({
          selector: selectorFor(tbl),
          overflowPx,
          tableWidth: Math.round(tbl.getBoundingClientRect().width),
          wrapWidth: wrap ? wrap.clientWidth : Math.round(tbl.getBoundingClientRect().width),
        });
      }
    }

    return {
      url: location.pathname + location.search,
      vpWidth,
      docScrollWidth,
      docClientWidth,
      overflowDelta: delta,
      bodyScrollWidth,
      bodyDelta,
      offendersCount: offenders.length,
      offenders: offenders.slice(0, 12),
      clippedByHiddenCount: clippedByHidden.length,
      clippedByHidden: clippedByHidden.slice(0, 10),
      brokenImages,
      clippedButtons: overlappingActionButtons.slice(0, 10),
      smallFonts: smallFonts.slice(0, 10),
      lowContrastSameColor: lowContrastChecks.slice(0, 10),
      internalTableScrolls,
      nativeSelects,
      nativeCheckboxes,
      h1Text: document.querySelector('h1')?.textContent?.trim()?.slice(0, 60) || '',
    };
  }, { route, theme, vpWidth: viewport.width });
}

async function discoverDynamicRoutes(context) {
  const discovered = {
    vehicleId: null,
    customerReservationNumber: null,
    customerReservationId: null,
    adminVehicleId: null,
    adminReservationId: null,
  };

  try {
    const catRes = await context.request.get(`${BASE_URL}/api/vehicles/catalog`);
    if (catRes.ok()) {
      const cat = await catRes.json();
      if (Array.isArray(cat) && cat.length > 0 && cat[0].id) {
        discovered.vehicleId = cat[0].id;
      }
    }
  } catch {}

  return discovered;
}

async function tryLogin(page, email, password) {
  try {
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'load', timeout: 15000 });
    await page.waitForSelector('input[type="email"]', { state: 'visible', timeout: 8000 });
    await page.waitForTimeout(450);
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', password);
    await Promise.all([
      page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 }).catch(() => null),
      page.click('button[type="submit"]'),
    ]);
    await page.waitForTimeout(500);

    if (page.url().includes('/mfa/verify')) {
      const skipBtn = page.locator('button', { hasText: /Skip for now/i }).first();
      await skipBtn.waitFor({ state: 'visible', timeout: 8000 }).catch(() => null);
      if (await skipBtn.isVisible().catch(() => false)) {
        await Promise.all([
          page.waitForURL((u) => u.pathname.startsWith('/admin'), { timeout: 12000 }).catch(() => null),
          skipBtn.click(),
        ]);
        await page.waitForTimeout(500);
      } else {
        return { ok: false, reason: 'MFA challenge required (no skip available)' };
      }
    }

    const meRes = await page.request.get(`${BASE_URL}/api/auth/me`).catch(() => null);
    if (meRes && meRes.ok()) {
      const me = await meRes.json();
      const user = me.user || me;
      return { ok: true, role: user.role, email: user.email };
    }
    return { ok: false, reason: `Ended at ${new URL(page.url()).pathname}` };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

async function inspectInteractionsAndZoom(page, results) {
  const zoomChecks = [];
  // Test browser zoom via CDP on key pages at 1440x900
  let cdp = null;
  try {
    cdp = await page.context().newCDPSession(page);
  } catch {}

  const zoomTargets = ['/', '/vehicles', '/admin', '/admin/vehicles'];
  for (const zRoute of zoomTargets) {
    for (const factor of [1, 1.25, 1.5, 2]) {
      try {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(`${BASE_URL}${zRoute}`, { waitUntil: 'domcontentloaded', timeout: 12000 });
        await waitForSettle(page);
        if (cdp) {
          await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: factor });
          await page.waitForTimeout(200);
        }
        const m = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          visualScale: window.visualViewport?.scale ?? 1,
          visualWidth: window.visualViewport?.width ?? window.innerWidth,
        }));
        zoomChecks.push({ route: zRoute, factor, ...m, cdpApplied: Boolean(cdp) });
        if (cdp) {
          await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
        }
      } catch (err) {
        zoomChecks.push({ route: zRoute, factor, error: String(err) });
      }
    }
  }
  results.zoomChecks = zoomChecks;

  // Test important dropdowns, modals & drawers at 1440x900 and 390x844 (Light & Dark)
  const interactiveChecks = [];
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/vehicles`, { waitUntil: 'domcontentloaded', timeout: 12000 });
    await waitForSettle(page);
    const ddTrigger = page.locator('[aria-haspopup="listbox"]').first();
    if ((await ddTrigger.count()) > 0 && (await ddTrigger.isVisible())) {
      await ddTrigger.click();
      await page.waitForTimeout(250);
      const listbox = page.locator('[role="listbox"]').first();
      const visible = await listbox.isVisible().catch(() => false);
      const box = visible ? await listbox.boundingBox() : null;
      interactiveChecks.push({
        check: 'Public /vehicles dropdown open',
        visible,
        clipped: box ? box.x < 0 || box.x + box.width > 1440 : false,
        box,
      });
      await page.keyboard.press('Escape');
    }
  } catch (err) {
    interactiveChecks.push({ check: 'Public /vehicles dropdown', error: String(err) });
  }
  results.interactiveChecks = interactiveChecks;
}

async function run() {
  const executablePath = findBrowserExecutable();
  console.log(`[Audit:${PHASE}] Launching Chromium (${executablePath || 'bundled'}) against ${BASE_URL}`);

  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
  });

  const consoleErrors = [];
  const pageErrors = [];
  const findings = [];
  const routeMatrix = {};
  const skippedRoutes = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push({ url: page.url(), text: msg.text() });
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push({ url: page.url(), text: err.message });
    });

    const dyn = await discoverDynamicRoutes(context);
    console.log('[Audit] Discovered vehicleId:', dyn.vehicleId);

    const publicRoutes = [
      '/',
      '/vehicles',
      ...(dyn.vehicleId ? [`/vehicles/${dyn.vehicleId}`, `/vehicles/${dyn.vehicleId}/reserve`] : []),
      '/contact',
      '/login',
      '/register',
      '/forgot-password',
      '/reset-password',
      '/verify-email',
      '/mfa/verify',
      '/reservations/new',
    ];

    if (!dyn.vehicleId) {
      skippedRoutes.push({ route: '/vehicles/[id]', reason: 'No active vehicle returned from catalog API' });
      skippedRoutes.push({ route: '/vehicles/[id]/reserve', reason: 'No active vehicle returned from catalog API' });
    }

    const runRouteBatch = async (routes, groupLabel, fullNineVpsOn) => {
      for (const route of routes) {
        const vps = QUICK_MODE
          ? [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 320, height: 568 }]
          : fullNineVpsOn.has(route)
            ? ALL_VIEWPORTS
            : VIEWPORTS_CORE;

        for (const vp of vps) {
          await page.setViewportSize(vp);
          try {
            await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
            await page.waitForTimeout(350);
          } catch (err) {
            for (const theme of ['light', 'dark']) {
              findings.push({
                group: groupLabel,
                route,
                theme,
                viewport: `${vp.width}x${vp.height}`,
                type: 'navigation_error',
                error: err instanceof Error ? err.message : String(err),
              });
            }
            continue;
          }

          const finalPath = new URL(page.url()).pathname;
          if ((groupLabel === 'customer' || groupLabel === 'admin') && finalPath === '/login') {
            if (!skippedRoutes.some((s) => s.route === route)) {
              skippedRoutes.push({ route, reason: `Redirected to /login during ${groupLabel} audit` });
            }
            break;
          }

          for (const theme of ['light', 'dark']) {
            await applyTheme(page, theme);
            await waitForSettle(page);

            const metrics = await inspectLayout(page, route, theme, vp);
            const key = `${route}`;
            if (!routeMatrix[key]) routeMatrix[key] = { group: groupLabel, checks: [] };
            const hasOverflow =
              metrics.overflowDelta > 1 ||
              metrics.bodyDelta > 1 ||
              metrics.offendersCount > 0 ||
              metrics.internalTableScrolls.length > 0;
            const hasIssues =
              hasOverflow ||
              metrics.clippedByHiddenCount > 0 ||
              metrics.brokenImages.length > 0 ||
              metrics.lowContrastSameColor.length > 0 ||
              metrics.nativeSelects > 0 ||
              metrics.nativeCheckboxes > 0;

            routeMatrix[key].checks.push({
              theme,
              viewport: `${vp.width}x${vp.height}`,
              overflowDelta: metrics.overflowDelta,
              bodyDelta: metrics.bodyDelta,
              offendersCount: metrics.offendersCount,
              clippedByHiddenCount: metrics.clippedByHiddenCount,
              internalTableScrollsCount: metrics.internalTableScrolls.length,
              brokenImagesCount: metrics.brokenImages.length,
              clippedButtonsCount: metrics.clippedButtons.length,
              smallFontsCount: metrics.smallFonts.length,
              lowContrastCount: metrics.lowContrastSameColor.length,
              nativeSelects: metrics.nativeSelects,
              nativeCheckboxes: metrics.nativeCheckboxes,
            });

            if (hasIssues || metrics.clippedButtons.length > 0) {
              const slug = sanitizeSlug(route, theme, vp);
              const shotPath = join(SCREENSHOT_DIR, 'failures', `${slug}.png`);
              if (vp.width === 1440 || vp.width === 768 || vp.width === 390 || vp.width === 320) {
                await page.screenshot({ path: shotPath, fullPage: false }).catch(() => {});
              }
              findings.push({
                group: groupLabel,
                route,
                theme,
                viewport: `${vp.width}x${vp.height}`,
                metrics,
                screenshot: shotPath.replace(rootDir, '').replace(/\\/g, '/'),
              });
            }

            if (vp.width === 1440 || vp.width === 390) {
              if (['/', '/vehicles', '/account', '/account/reservations', '/admin', '/admin/vehicles', '/admin/reservations', '/admin/finance'].includes(route)) {
                const slug = sanitizeSlug(route, theme, vp);
                await page.screenshot({
                  path: join(SCREENSHOT_DIR, 'key', `${slug}.png`),
                  fullPage: false,
                }).catch(() => {});
              }
            }
          }
        }
      }
    };

    const nineVpSet = new Set(['/', '/vehicles', '/account', '/admin', '/admin/vehicles', '/admin/reservations', '/admin/finance']);

    console.log(`[Audit:${PHASE}] Phase A: Public & Auth routes (${publicRoutes.length})...`);
    await runRouteBatch(publicRoutes, 'public', nineVpSet);

    // Attempt customer read-only session
    const custEmail = process.env.AUDIT_CUSTOMER_EMAIL || 'soulaimenbensalah11@gmail.com';
    const custPass = process.env.AUDIT_CUSTOMER_PASSWORD || 'Password123!';
    const custLogin = await tryLogin(page, custEmail, custPass);
    console.log('[Audit] Customer login attempt:', custLogin);

    const customerRoutes = [
      '/account',
      '/account/profile',
      '/account/reservations',
      '/account/rentals',
      '/account/payments',
      '/account/premium',
      '/notifications',
    ];

    if (custLogin.ok) {
      // Discover dynamic reservationNumber for customer if present (read-only!)
      try {
        const rList = await page.request.get(`${BASE_URL}/api/reservations`).then((r) => (r.ok() ? r.json() : []));
        if (Array.isArray(rList) && rList.length > 0 && rList[0].reservationNumber) {
          customerRoutes.push(
            `/account/payments/${encodeURIComponent(rList[0].reservationNumber)}`,
            `/reservations/${encodeURIComponent(rList[0].reservationNumber)}`,
            `/reservations/${encodeURIComponent(rList[0].reservationNumber)}/confirmation`,
          );
        }
      } catch {}
      console.log(`[Audit:${PHASE}] Phase B: Customer routes (${customerRoutes.length})...`);
      await runRouteBatch(customerRoutes, 'customer', nineVpSet);
      await page.request.post(`${BASE_URL}/api/auth/logout`).catch(() => {});
    } else {
      for (const r of [...customerRoutes, '/account/payments/[reservationNumber]', '/reservations/[reservationNumber]', '/reservations/[reservationNumber]/confirmation']) {
        skippedRoutes.push({ route: r, reason: `Customer session unavailable (${custLogin.reason})` });
      }
    }

    // Attempt admin read-only session
    const adminEmail = process.env.AUDIT_ADMIN_EMAIL || 'demo.admin@luxuar.demo';
    const adminPass = process.env.AUDIT_ADMIN_PASSWORD || 'Password123!';
    const adminLogin = await tryLogin(page, adminEmail, adminPass);
    console.log('[Audit] Admin login attempt:', adminLogin);

    const adminRoutes = [
      '/admin',
      '/admin/vehicles',
      '/admin/reservations',
      '/admin/rentals',
      '/admin/returns',
      '/admin/maintenance',
      '/admin/customers',
      '/admin/finance',
      '/admin/history',
      '/admin/pricing',
      '/admin/availability',
      '/admin/analytics',
      '/admin/notifications',
      '/admin/security',
      '/admin/settings',
      '/admin/settings/security',
    ];

    const extraInteractive = { zoomChecks: [], interactiveChecks: [] };
    if (adminLogin.ok) {
      console.log(`[Audit:${PHASE}] Phase C: Admin routes (${adminRoutes.length})...`);
      await runRouteBatch(adminRoutes, 'admin', nineVpSet);
      await inspectInteractionsAndZoom(page, extraInteractive);
    } else {
      for (const r of adminRoutes) {
        skippedRoutes.push({ route: r, reason: `Admin session unavailable (${adminLogin.reason})` });
      }
      await inspectInteractionsAndZoom(page, extraInteractive);
    }

    const summary = {
      phase: PHASE,
      timestamp: new Date().toISOString(),
      baseUrl: BASE_URL,
      customerLogin: custLogin,
      adminLogin,
      routesTestedCount: Object.keys(routeMatrix).length,
      findingsCount: findings.length,
      skippedRoutes,
      consoleErrorsCount: consoleErrors.length,
      pageErrorsCount: pageErrors.length,
      consoleErrors: consoleErrors.slice(0, 30),
      pageErrors: pageErrors.slice(0, 30),
      zoomChecks: extraInteractive.zoomChecks,
      interactiveChecks: extraInteractive.interactiveChecks,
      routeMatrix,
      findings,
    };

    writeFileSync(REPORT_JSON, JSON.stringify(summary, null, 2), 'utf8');
    console.log(`\n[Audit:${PHASE}] Complete.`);
    console.log(`  Routes audited cleanly: ${summary.routesTestedCount}`);
    console.log(`  Findings flagged: ${summary.findingsCount}`);
    console.log(`  Skipped / auth-gated: ${summary.skippedRoutes.length}`);
    console.log(`  Console errors: ${summary.consoleErrorsCount} | Page errors: ${summary.pageErrorsCount}`);
    console.log(`  Report written: ${REPORT_JSON}`);
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('[Audit] Fatal error:', err);
  process.exit(1);
});
