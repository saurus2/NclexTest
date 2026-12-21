import { expect, test } from '@playwright/test'

import { multiple, single } from './practice-fixtures'

test('studies two question formats and restores draft, feedback and result on reload', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('./')
  await expect(page.getByRole('heading', { name: '지원이의 NCLEX 연습장' })).toBeVisible()
  await page.getByRole('combobox', { name: '문제 수' }).selectOption('2')
  await expect(page.getByText(multiple.stem)).toBeVisible()
  await page.getByRole('button', { name: '연습 시작' }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('button', { name: '답 제출' })).toBeDisabled()

  await page.getByRole('radio', { name: single.correct, exact: true }).check()
  await expect(page.getByRole('button', { name: '답 제출' })).toBeEnabled()
  await page.reload()
  await expect(page.getByRole('radio', { name: single.correct, exact: true })).toBeChecked()

  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
  await expect(page.getByText(single.explanation)).toBeVisible()
  await page.reload()
  await expect(page.getByText(single.explanation)).toBeVisible()
  await page.getByRole('button', { name: '지원이의 공부방' }).click()
  await page.getByRole('button', { name: /이어 풀기/ }).click()
  await page.getByRole('button', { name: '다음 문제' }).click()
  await expect(page.getByText(multiple.stem)).toHaveAttribute('lang', 'ko')

  await page.getByRole('checkbox', { name: multiple.second, exact: true }).check()
  await expect(page.getByRole('button', { name: '답 제출' })).toBeEnabled()
  await page.getByRole('checkbox', { name: multiple.first, exact: true }).check()
  await expect(page.getByRole('button', { name: '답 제출' })).toBeEnabled()
  await page.reload()
  await expect(page.getByRole('checkbox', { name: multiple.second, exact: true })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: multiple.first, exact: true })).toBeChecked()
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByText(multiple.explanation)).toBeVisible()
  await page.getByRole('button', { name: '결과 보기' }).click()
  await expect(page).toHaveURL(/\/#\/results\//)
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: '연습 결과' })).toBeVisible()
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('concurrent submissions converge on one saved outcome', async ({ page, context }) => {
  await page.goto('./')
  await page.getByRole('button', { name: '연습 시작' }).click()
  await page.getByRole('radio', { name: single.wrong, exact: true }).check()
  const submit = page.getByRole('button', { name: '답 제출' })
  await expect(submit).toBeEnabled()
  const otherTab = await context.newPage()
  await otherTab.goto(page.url())
  const otherSubmit = otherTab.getByRole('button', { name: '답 제출' })
  await expect(otherSubmit).toBeEnabled()

  await Promise.all([submit.click(), otherSubmit.click()])
  for (const tab of [page, otherTab]) {
    await expect(tab.getByRole('heading', { name: '오답입니다' })).toBeVisible()
    await expect(tab.getByText(single.explanation)).toBeVisible()
  }

  const attempts = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('nclex-test-study')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      return await new Promise<number>((resolve, reject) => {
        const request = database.transaction('attempts').objectStore('attempts').count()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    } finally {
      database.close()
    }
  })
  expect(attempts).toBe(1)
})

test('a failed attempt write rolls back grading and can be retried', async ({ page }) => {
  await page.addInitScript(() => {
    const add = IDBObjectStore.prototype.add
    let shouldFail = true
    IDBObjectStore.prototype.add = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'attempts' && shouldFail) {
        shouldFail = false
        throw new DOMException('Simulated storage write failure', 'QuotaExceededError')
      }
      return add.call(this, value, key)
    }
  })
  await page.goto('./')
  await page.getByRole('button', { name: '연습 시작' }).click()
  await page.getByRole('radio', { name: single.correct, exact: true }).check()
  await page.getByRole('button', { name: '답 제출' }).click()

  await expect(page.getByText(/학습 기록을 저장하지 못했어요/)).toBeVisible()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toHaveCount(0)
  await expect(page.getByRole('radio', { name: single.correct, exact: true })).toBeChecked()
  await page.getByRole('button', { name: '다시 시도' }).click()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
})
