import { test, expect } from '@playwright/test';

const secretCreateAccountPath = 'create-account-925e867b3f131dd970800516/';

test('secret create account page supports username and password without invite ID or email field', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  const submittedBodies: any[] = [];
  await page.route('**/functions/v1/invite-signup', async (route) => {
    submittedBodies.push(route.request().postDataJSON());
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, username: 'operator_one', learnerCode: 'SALEM-ABC12345' }),
    });
  });

  await page.goto(secretCreateAccountPath);

  await expect(page.getByRole('heading', { name: 'Create your Salem Study account' })).toBeVisible();
  await expect(page.getByLabel('Invite ID')).toHaveCount(0);
  await expect(page.getByLabel('Username')).toBeVisible();
  await expect(page.getByLabel('Username')).not.toHaveAttribute('pattern');
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.getByLabel(/Display name/)).toBeVisible();
  await expect(page.locator('#createAccountForm').getByLabel(/email/i)).toHaveCount(0);

  await page.getByLabel('Username').fill('operator_one');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: /Create account/i }).click();

  await expect.poll(() => submittedBodies.length).toBe(1);
  expect(submittedBodies[0]).toMatchObject({ username: 'operator_one', password: 'password123' });
  expect(submittedBodies[0]).not.toHaveProperty('inviteCode');
  expect(consoleErrors.filter((text) => /Pattern attribute value|Invalid regular expression/i.test(text))).toHaveLength(0);
});

test('login page uses username and password instead of email', async ({ page }) => {
  await page.goto('login/');

  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await expect(page.getByLabel('Username')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.locator('#loginForm').getByLabel(/email/i)).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Create account/i })).toHaveCount(0);
  const access = page.getByRole('main').getByRole('button', { name: 'Contact / Feedback form' });
  await expect(access.locator('..')).toContainText(/site administrator/i);
  await access.click();
  await expect(page.getByRole('dialog', { name: /Contact and feedback/i })).toBeVisible();
});

test('login preserves a safe next destination after successful username login', async ({ page }) => {
  await page.route('**/functions/v1/username-login', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        access_token: 'playwright-access-token',
        refresh_token: 'playwright-refresh-token',
        expires_in: 3600,
        token_type: 'bearer',
        user: {
          id: '00000000-0000-4000-8000-000000000001',
          username: 'operator_one',
          display_name: 'Operator One',
          role: 'learner',
        },
      }),
    });
  });

  await page.goto('login/?next=%2Fsalem-study-system%2Fhistory%2F');
  await page.getByLabel('Username').fill('operator_one');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: /^Log in$/i }).click();

  await expect(page).toHaveURL(/\/salem-study-system\/history\/?$/);
});
