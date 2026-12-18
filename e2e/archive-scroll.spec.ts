import { expect, test } from '@playwright/test'

test.use({
  viewport: { width: 360, height: 800 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
})

test('returns to the archive heading after a mobile category jump', async ({ page }) => {
  await page.goto('./#/archive')
  const heading = page.getByRole('heading', { name: '학습 아카이브', level: 1 })
  const top = page.getByRole('button', { name: '맨 위로', exact: true })
  await expect(heading).toBeVisible()
  await expect(top).toBeHidden()

  await page.getByRole('navigation', { name: '분야 바로가기' })
    .getByRole('button', { name: '지역사회보건', exact: true }).tap()
  await expect(page.getByRole('heading', { name: '지역사회보건', exact: true })).toBeFocused()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(360)
  await expect(top).toBeInViewport()

  await top.tap()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await expect(heading).toBeFocused()
  await expect(top).toBeHidden()
})
