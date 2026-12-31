import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test('registration logs in, reload restores the session, and logout ends it', async ({ page }) => {
  const username = 'e2e' + randomUUID().replaceAll('-', '').slice(0, 12)
  const profile = page.getByRole('link', { name: username, exact: true })
  const authPost = (endpoint: string) => page.waitForResponse(response =>
    response.url() === 'http://localhost:8000/api/v1/auth/' + endpoint &&
    response.request().method() === 'POST'
  )

  await page.goto('/register')
  await page.locator('input[type=email]').fill(username + '@example.com')
  await page.getByPlaceholder(/언더스코어/).fill(username)
  await page.locator('input[type=password]').fill('Browser42!Test')

  // The registration store calls login before routing to protected onboarding.
  const login = authPost('login')
  await page.locator('form button[type=submit]').click()
  expect((await login).status()).toBe(200)
  await expect(page).toHaveURL('/onboarding')
  await expect(profile).toBeVisible()

  const restore = authPost('refresh')
  await page.reload()
  const refreshed = await restore
  expect(refreshed.status()).toBe(200)
  expect(await refreshed.request().headerValue('cookie')).toContain('__Secure-refresh=')
  await expect(profile).toBeVisible()
  await expect(page).toHaveURL('/onboarding')

  // Local sign-out also happens on API errors, so verify the server response.
  const logout = authPost('logout')
  await page.getByRole('button', { name: '로그아웃' }).click()
  expect((await logout).ok()).toBe(true)
  await expect(page).toHaveURL('/login')

  // A full navigation triggers another credentialed bootstrap before the guard.
  const rejected = authPost('refresh')
  await page.goto('/profile')
  await expect(page).toHaveURL('/login')
  expect((await rejected).status()).toBe(401)
  await expect(profile).toHaveCount(0)
})
