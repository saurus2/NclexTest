import { expect, test } from '@playwright/test'

import { single, multiple, newPractice, practiceCount } from './practice-fixtures'

test('shows practice questions in all eight published categories on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('./')

  const category = page.getByRole('combobox', { name: '분야', exact: true })
  const count = page.getByRole('status').filter({ hasText: /\d문항/ })
  const start = page.getByRole('button', { name: '연습 시작' })
  for (const [id, size] of [
    ['cat-med', 5], ['cat-peds', 2], ['cat-mat', 2], ['cat-psych', 2],
    ['cat-fund', 3], ['cat-pharm', 1], ['cat-mgmt', 2], ['cat-comm', 1],
  ] as const) {
    await category.selectOption(id)
    const added = newPractice.filter(({ concept }) => concept.categoryId === id).length
    await expect(count).toHaveText(`${size + added}문항`)
    await expect(start).toBeEnabled()
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('filters practice questions by Korean and English text and category', async ({ page }) => {
  await page.goto('./')

  const search = page.getByRole('searchbox', { name: '문제 검색' })
  const category = page.getByRole('combobox', { name: '분야', exact: true })
  const size = page.getByRole('combobox', { name: '문제 수' })
  const count = page.getByRole('status').filter({ hasText: /\d문항/ })
  await expect(count).toHaveText(`${practiceCount}문항`)
  await size.selectOption('2')

  await search.fill('평소와 달라졌는지')
  await expect(count).toHaveText('1문항')
  await expect(page.getByText(single.stem)).toBeVisible()
  await expect(page.getByText(multiple.stem)).toHaveCount(0)

  await search.fill('Postoperative BREATHING')
  await expect(count).toHaveText('1문항')
  await expect(page.getByText(multiple.stem)).toBeVisible()
  await expect(page.getByText(single.stem)).toHaveCount(0)

  await category.selectOption('cat-peds')
  await expect(count).toHaveText('0문항')
  await expect(page.getByText('조건에 맞는 문제가 없습니다.')).toBeVisible()
  await expect(page.getByText(multiple.stem)).toHaveCount(0)
  await expect(page.getByRole('button', { name: '연습 시작' })).toBeDisabled()
  await expect(size).toBeDisabled()

  await category.selectOption('cat-med')
  await expect(count).toHaveText('1문항')
  await expect(page.getByText(multiple.stem)).toBeVisible()
  await expect(size).toHaveValue('1')
  await page.getByRole('button', { name: '연습 시작' }).click()
  await expect(page.getByText(multiple.stem)).toBeVisible()
  await expect(page.getByRole('progressbar', { name: '현재 문항 위치' })).toHaveAttribute('max', '1')
})

test('correcting a wrong answer removes it from review and preserves the original result', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('searchbox').fill(single.query)
  await page.getByRole('button', { name: '연습 시작' }).click()
  await page.getByRole('radio', { name: single.wrong, exact: true }).check()
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: '오답입니다' })).toBeVisible()
  await page.getByRole('button', { name: '결과 보기' }).click()
  await expect(page.getByRole('heading', { name: '연습 결과' })).toBeVisible()
  await expect(page.getByText('0%', { exact: true })).toBeVisible()
  const originalResult = page.url()

  await page.getByRole('button', { name: '오답·북마크', exact: true }).click()
  await expect(page.getByText(single.stem)).toBeVisible()
  await page.getByRole('list', { name: '남은 오답 문항' })
    .getByRole('button', { name: /다시 풀기$/ }).click()
  await expect(page.getByText(single.stem)).toBeVisible()
  await page.getByRole('radio', { name: single.correct, exact: true }).check()
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
  await page.getByRole('button', { name: '결과 보기' }).click()
  await expect(page.getByText('100%', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: '오답·북마크', exact: true }).click()
  await expect(page.getByText('다시 풀 오답이 없습니다.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('다시 풀 오답이 없습니다.')).toBeVisible()

  await page.goto(originalResult)
  await expect(page.getByRole('heading', { name: '연습 결과' })).toBeVisible()
  await expect(page.getByText('0%', { exact: true })).toBeVisible()
})

test('restores a bookmark after reload and removes it from review', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: '연습 시작' }).click()
  const bookmark = page.getByRole('button', { name: '북마크', exact: true })
  await expect(bookmark).toHaveAttribute('aria-pressed', 'false')
  await bookmark.click()
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: '오답·북마크', exact: true }).click()
  await page.getByRole('button', { name: '북마크', exact: true }).click()
  await expect(page.getByText(single.stem)).toBeVisible()
  await page.reload()
  await expect(page.getByText(single.stem)).toBeVisible()
  await page.getByRole('button', { name: /북마크 제거$/ }).click()
  await expect(page.getByText('저장한 북마크가 없습니다.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('저장한 북마크가 없습니다.')).toBeVisible()
})

test('reports a skipped question without lowering the answer accuracy', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('combobox', { name: '문제 수' }).selectOption('2')
  await page.getByRole('button', { name: '연습 시작' }).click()
  await expect(page.getByText(single.stem)).toBeVisible()
  await page.getByRole('button', { name: '건너뛰기' }).click()
  await expect(page.getByText(multiple.stem)).toBeVisible()
  await page.getByRole('checkbox', { name: multiple.first, exact: true }).check()
  await page.getByRole('checkbox', { name: multiple.second, exact: true }).check()
  await page.getByRole('button', { name: '답 제출' }).click()
  await page.getByRole('button', { name: '결과 보기' }).click()

  await expect(page.getByText('미응답', { exact: true }).locator('..')).toHaveText(/미응답\s*1/)
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('미응답', { exact: true }).locator('..')).toHaveText(/미응답\s*1/)
  await expect(page.getByText('100%', { exact: true })).toBeVisible()
})

test('confirms replacing an active session and keeps its submitted result', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: '연습 시작' }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  const previousSession = page.url()
  await page.getByRole('radio', { name: single.wrong, exact: true }).press('Space')
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: '오답입니다' })).toBeVisible()
  await page.getByRole('button', { name: '지원이의 공부방' }).click()

  const newSession = page.getByRole('button', { name: '새 세션 시작' })
  await newSession.click()
  const confirmation = page.getByRole('dialog', { name: '새 연습을 시작할까요?' })
  await expect(confirmation).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(confirmation).toBeHidden()
  await expect(page.getByRole('button', { name: /이어 풀기/ })).toBeVisible()

  await newSession.click()
  await confirmation.getByRole('button', { name: '종료하고 시작' }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('radio', { name: single.wrong, exact: true })).not.toBeChecked()
  expect(page.url()).not.toBe(previousSession)

  await page.goto(previousSession.replace('/quiz/', '/results/'))
  await expect(page.getByRole('heading', { name: '연습 결과' })).toBeVisible()
  await expect(page.getByText('0%', { exact: true })).toBeVisible()
  await expect(page.getByText('미응답', { exact: true }).locator('..')).toHaveText(/미응답\s*9/)
})

test('starts a practice session with the chosen question format', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('combobox', { name: '분야', exact: true }).selectOption('cat-med')
  await page.getByRole('combobox', { name: '문항 형식' }).selectOption('multiple_select')
  const added = newPractice.filter(({ concept, question }) =>
    concept.categoryId === 'cat-med' && question.kind === 'multiple_select').length
  await expect(page.getByText(`${2 + added}문항`, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '연습 시작' }).click()
  await expect(page.getByRole('checkbox', { name: multiple.first, exact: true })).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
})
