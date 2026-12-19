import { expect, test } from '@playwright/test'

for (const granted of [true, false]) {
  test(`reflects browser storage protection when the request is ${granted ? 'granted' : 'denied'}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.addInitScript((allow) => {
      Object.defineProperties(navigator.storage, {
        persisted: { value: async () => sessionStorage.getItem('test-storage-persistent') === 'yes' },
        persist: { value: async () => {
          if (allow) sessionStorage.setItem('test-storage-persistent', 'yes')
          return allow
        } },
      })
    }, granted)

    await page.goto('./#/review?tab=incorrect')
    const storage = page.getByRole('region', { name: '기기 학습 기록' })
    const status = storage.getByRole('status')
    await storage.getByRole('button', { name: '기록 보호 요청' }).click()
    if (granted) {
      await expect(status).toContainText('보호하도록 설정했어요')
      await page.reload()
      await expect(status).toContainText('보호하도록 설정했어요')
    } else {
      await expect(status).toContainText('기본 저장은 계속돼요')
      await expect(storage.getByRole('button', { name: '기록 보호 요청' })).toBeEnabled()
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
}
