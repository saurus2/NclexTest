import { expect, test } from '@playwright/test'

import questions from '../src/content/published-questions.json' with { type: 'json' }
import { newPractice } from './practice-fixtures'

const all = [...questions, ...newPractice.map(({ question }) => question)]
const hardCount = all.filter(({ difficulty }) => difficulty === 3).length

test('shows origin and difficulty on questions and filters by difficulty', async ({ page }) => {
  await page.goto('./')
  const list = page.locator('.study-question-list')
  await expect(list.getByLabel('출처 웹 검색').first()).toBeVisible()
  await expect(page.getByRole('combobox', { name: '출처' })).toHaveCount(0)

  await page.getByRole('combobox', { name: '난이도' }).selectOption('3')
  await expect(page).toHaveURL(/level=3/)
  await expect(page.getByRole('status').filter({ hasText: '문항' })).toHaveText(`${hardCount}문항`)
  await expect(list.getByLabel('난이도 어려움')).toHaveCount(hardCount)
  await expect(list.getByLabel('난이도 쉬움')).toHaveCount(0)
})

test('runs a timed mock exam without feedback, resumes it and reports after time runs out', async ({ page }) => {
  await page.clock.install()
  await page.goto('./#/mock')
  await expect(page.getByRole('heading', { name: '모의고사', level: 1 })).toBeVisible()
  await expect(page.getByText('아직 끝낸 모의고사가 없어요.')).toBeVisible()
  await page.getByRole('radio', { name: /미니/ }).check()
  await page.getByRole('button', { name: /미니 모의고사 시작/ }).click()

  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('timer', { name: '남은 시간' })).toContainText('35:00')
  await expect(page.getByText('1', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: '건너뛰기' })).toHaveCount(0)
  await expect(page.getByLabel(/^난이도 /)).toHaveCount(0)

  await page.locator('.study-answers input').first().check()
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: /입니다$/ })).toHaveCount(0)
  await expect(page.locator('.study-progress strong')).toHaveText('2')

  await page.reload()
  await expect(page.locator('.study-progress strong')).toHaveText('2')
  await page.clock.fastForward('36:00')

  await expect(page).toHaveURL(/\/#\/results\//)
  await expect(page.getByRole('heading', { name: /모의고사 리포트/ })).toBeVisible()
  await expect(page.getByText('합격 예측이 아닙니다', { exact: false })).toBeVisible()
  await expect(page.getByRole('region', { name: '분야별 득점률 (낮은 순)' })).toBeVisible()
  await expect(page.getByRole('region', { name: '난이도별 득점률' })).toBeVisible()

  await page.goto('./#/mock')
  await expect(page.getByRole('heading', { name: '지난 모의고사' })).toBeVisible()
  await expect(page.locator('.mock-history li')).toHaveCount(1)
})

test('keeps the recalled-exam collection out of the public build', async ({ page }) => {
  await page.goto('./#/past-exams')
  await expect(page.getByRole('heading', { name: '로컬 전용 화면이에요' })).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/20\d\d-\d\d-\d\d|20\d\d년 \d+월/)
  await expect(page.getByRole('link', { name: '모의고사' })).toBeVisible()
})
