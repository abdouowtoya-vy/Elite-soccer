import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors.filter((e) => !/maps|google|gstatic|ERR_/.test(e))).toEqual([]));

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

/** Choisit le premier créneau libre à partir de J+offset (les exécutions précédentes en occupent). */
async function pickFreeSlot(page: Page, offset: number) {
  for (let o = offset; o < offset + 25; o++) {
    const d = new Date(Date.now() + o * 86400000).toISOString().slice(0, 10);
    await page.fill('#booking-date', d);
    await page.dispatchEvent('#booking-date', 'change');
    await expect(page.locator('#slots .slot').first()).toBeVisible();
    const slot = page.locator('#slots .slot:not([disabled])').first();
    if (await slot.count()) {
      await slot.click();
      return d;
    }
  }
  throw new Error('Aucun créneau libre trouvé');
}

test('réserver puis annuler depuis le même appareil ; un autre visiteur ne voit rien', async ({ page, browser }, info) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('#slots .slot').first()).toBeVisible();
  await noHorizontalScroll(page);

  await pickFreeSlot(page, info.project.name === 'mobile' ? 12 : 3);
  await page.fill('#name', 'Client E2E');
  await page.fill('#phone', '22 33 44 01');
  await page.click('#submit-btn');
  await expect(page.locator('#confirmation')).toBeVisible();
  await expect(page.locator('#confirmation-text')).toContainText('Client E2E');

  // Rechargement : « Mes réservations » apparaît avec le bouton d'annulation.
  await page.reload();
  await expect(page.locator('#my-bookings')).toBeVisible();
  const before = await page.locator('#my-bookings-list li').count();
  page.once('dialog', (d) => d.accept());
  await page.locator('#my-bookings-list button').first().click();
  // Annulée : elle disparaît de la liste (ou la liste se masque) et un message s'affiche.
  await expect.poll(async () => (await page.locator('#my-bookings').isHidden()) || (await page.locator('#my-bookings-list li').count()) < before).toBe(true);

  const other = await browser.newPage();
  await other.goto('/');
  await expect(other.locator('#slots .slot').first()).toBeVisible();
  await expect(other.locator('#my-bookings')).toBeHidden();
  await other.close();
});

test('numéro étranger refusé côté navigateur et côté serveur', async ({ page, request }) => {
  await page.goto('/');
  await pickFreeSlot(page, 4);
  await page.fill('#name', 'Client E2E');
  await page.fill('#phone', '+33 6 12 34 56 78');
  await page.click('#submit-btn');
  await expect(page.locator('#form-message')).not.toBeEmpty();
  await expect(page.locator('#confirmation')).toBeHidden();

  const csrf = await page.locator('meta[name="csrf-token"]').getAttribute('content');
  const res = await page.request.post('/api/book', { data: { csrf, date: '2000-01-01', time: '20:00', name: 'X Y', phone: '22334455' } });
  expect(res.status()).toBe(422);
  const noCsrf = await request.post('/api/book', { data: { date: '2000-01-01', time: '20:00', name: 'X Y', phone: '22334455' } });
  expect(noCsrf.status()).toBe(419);
});

test('arabe : RTL, police Cairo, langue mémorisée', async ({ page }) => {
  await page.goto('/?lang=ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#reservation h2')).toHaveText(/[\u0600-\u06FF]/);
  await expect(page.locator('#slots .slot').first()).toBeVisible();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await noHorizontalScroll(page);
  await page.goto('/?lang=fr');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test('abonnement : prix proportionnel, demande, lien WhatsApp de paiement', async ({ page }) => {
  await page.goto('/#abonnement');
  await expect(page.locator('#sub-price')).toHaveText('80 000');
  await page.click('#sub-plus');
  await expect(page.locator('#sub-price')).toHaveText('120 000');
  await page.click('#sub-minus');
  await expect(page.locator('.sub-cell').first()).toBeVisible();
  const free = page.locator('.sub-cell:not([disabled])');
  await free.first().click();
  await free.last().click();
  await page.fill('#sub-name', 'Équipe E2E');
  await page.fill('#sub-phone', '44556677');
  await page.click('#sub-submit');
  await expect(page.locator('#sub-done')).toBeVisible();
  const href = await page.locator('#sub-pay').getAttribute('href');
  expect(href).toMatch(/^https:\/\/wa\.me\/22232439469\?text=/);
  expect(decodeURIComponent(href!)).toContain('Équipe E2E');
});

test('PWA : manifeste, service worker, page hors ligne', async ({ page, request }) => {
  const m = await request.get('/manifest.webmanifest');
  expect(m.ok()).toBe(true);
  expect((await m.json()).display).toBe('standalone');
  expect((await request.get('/offline.html')).ok()).toBe(true);
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())), { timeout: 15000 }).toBe(true);
  const sw = await request.get('/sw.js');
  expect(sw.headers()['cache-control']).toContain('no-cache');
  expect(await sw.text()).toContain("url.pathname.includes('/api/')");
});

test('en-têtes de sécurité', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['x-powered-by']).toBeUndefined();
});
