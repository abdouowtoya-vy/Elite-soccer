import { expect, test } from '@playwright/test';

const EMAIL = process.env.E2E_ADMIN_EMAIL ?? '';
const PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? '';

test.describe('espace admin', () => {
  test.skip(!EMAIL || !PASSWORD, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD non définis');

  test('accès protégé côté serveur', async ({ page, request }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.goto('/admin/clients');
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect((await request.get('/api/admin/slots?date=2030-01-01')).status()).toBe(401);
    expect((await request.get('/api/admin/export?type=clients')).status()).toBe(401);
    const post = await request.post('/api/admin/reservations/cancel', { form: { id: '1' }, maxRedirects: 0 });
    expect([303, 401, 419]).toContain(post.status());
  });

  test('mauvais mot de passe refusé', async ({ page }) => {
    await page.goto('/admin/login');
    await page.fill('#username', EMAIL);
    await page.fill('#password', 'mauvais-mot-de-passe');
    await page.click('button[type=submit]');
    await expect(page.locator('.flash-error')).toContainText('incorrect');
    await expect(page.locator('#username')).toHaveValue(EMAIL);
  });

  test('connexion, tableau de bord, abonnements, horaires, clients, déconnexion', async ({ page }) => {
    await page.goto('/admin/login');
    await page.fill('#username', EMAIL);
    await page.fill('#password', PASSWORD);
    await page.click('button[type=submit]');
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.locator('h1')).toHaveText('Tableau de bord');
    await expect(page.locator('.stat')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Ajout d'une réservation par l'admin, puis conflit sur le même créneau.
    // Premier jour (J+3 à J+60) ayant encore un créneau libre : les exécutions précédentes en occupent.
    let time: string | null = null;
    for (let offset = 3; offset <= 60 && !time; offset++) {
      const date = new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
      await page.goto(`/admin/reservations/edit?date=${date}`);
      const free = page.locator('#res-time option:not([disabled]):not([value=""])');
      if (await free.count()) time = await free.first().getAttribute('value');
    }
    expect(time).not.toBeNull();
    await page.fill('input[name=name]', 'Admin E2E');
    await page.fill('input[name=phone]', '22 11 22 33');
    await page.selectOption('#res-time', time!);
    await page.click('#reservation-form button[type=submit]');
    await expect(page.locator('.flash-success')).toContainText('Réservation ajoutée');
    await expect(page.locator('.slot-booked', { hasText: 'Admin E2E' }).first()).toBeVisible();

    // Abonnements : valider une demande en attente si présente.
    await page.goto('/admin/subscriptions?status=pending');
    const pending = page.locator('.sub-card.is-pending').first();
    if (await pending.count()) {
      page.once('dialog', (d) => d.accept());
      await pending.locator('button', { hasText: 'Valider' }).click();
      await expect(page.locator('.flash')).toBeVisible();
    }

    await page.goto('/admin/hours');
    await expect(page.locator('input[name=open_1]')).toHaveValue('18:00');
    await page.click('button:has-text("Enregistrer les horaires")');
    await expect(page.locator('.flash-success')).toContainText('Horaires enregistrés');

    await page.goto('/admin/clients?q=Admin');
    await expect(page.locator('td[data-label=Nom]', { hasText: 'Admin E2E' }).first()).toBeVisible();

    await page.goto('/admin/reservations?q=22112233');
    await expect(page.locator('.client-name', { hasText: 'Admin E2E' }).first()).toBeVisible();

    const csv = await page.request.get('/api/admin/export?type=reservations');
    expect(csv.status()).toBe(200);
    expect(csv.headers()['content-type']).toContain('text/csv');
    expect(await csv.text()).toContain('Admin E2E');

    await page.click('.logout button');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login$/);
  });
});

test.describe('comptes administrateurs', () => {
  test.skip(!EMAIL || !PASSWORD, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD non définis');

  test('ajouter un admin, il se connecte, puis le supprimer', async ({ page, browser }) => {
    const newEmail = `e2e-${Date.now()}@elitesoccer.test`;
    const newPassword = `Test-${Date.now()}-motdepasse`;

    await page.goto('/admin/login');
    await page.fill('#username', EMAIL);
    await page.fill('#password', PASSWORD);
    await page.click('button[type=submit]');
    await expect(page).toHaveURL(/\/admin$/);

    await page.click('.menu a:has-text("Administrateurs")');
    await expect(page.locator('h1')).toHaveText('Administrateurs');
    // Son propre compte ne peut pas être supprimé.
    const myRow = page.locator('tr', { hasText: EMAIL });
    await expect(myRow.locator('.badge')).toHaveText('Vous');
    await expect(myRow.locator('button')).toHaveCount(0);

    // Erreurs : mot de passe trop court, puis confirmation différente.
    const form = page.locator('form[action="/api/admin/admins/create"]');
    await form.locator('input[name=label]').fill('Gérant E2E');
    await form.locator('input[name=email]').fill(newEmail);
    await form.locator('input[name=password]').fill('Abcdefghijk1x');
    await form.locator('input[name=password_confirm]').fill('Abcdefghijk1y');
    await form.locator('button[type=submit]').click();
    await expect(page.locator('.flash-error')).toContainText('pas identiques');
    await expect(form.locator('input[name=email]')).toHaveValue(newEmail);
    await expect(form.locator('input[name=password]')).toHaveValue('');

    await form.locator('input[name=password]').fill(newPassword);
    await form.locator('input[name=password_confirm]').fill(newPassword);
    await form.locator('button[type=submit]').click();
    await expect(page.locator('.flash-success')).toContainText(newEmail);
    await expect(page.locator('tr', { hasText: newEmail })).toContainText('Jamais');

    // Le même e-mail ne peut pas être ajouté deux fois.
    await form.locator('input[name=email]').fill(newEmail);
    await form.locator('input[name=password]').fill(newPassword);
    await form.locator('input[name=password_confirm]').fill(newPassword);
    await form.locator('button[type=submit]').click();
    await expect(page.locator('.flash-error')).toContainText('existe déjà');

    // Le nouvel admin se connecte dans un autre navigateur.
    const ctx = await browser.newContext();
    const other = await ctx.newPage();
    await other.goto('/admin/login');
    await other.fill('#username', newEmail);
    await other.fill('#password', newPassword);
    await other.click('button[type=submit]');
    await expect(other).toHaveURL(/\/admin$/);

    // Suppression : sa session est refusée immédiatement.
    page.once('dialog', (d) => d.accept());
    await page.locator('tr', { hasText: newEmail }).locator('button:has-text("Supprimer")').click();
    await expect(page.locator('.flash-success')).toContainText('supprimé');
    await expect(page.locator('tr', { hasText: newEmail })).toHaveCount(0);
    await other.goto('/admin/clients');
    await expect(other).toHaveURL(/\/admin\/login$/);
    await ctx.close();
  });
});
