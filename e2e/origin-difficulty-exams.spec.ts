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

test('review-mode mock exam flags, moves back and submits everything after a final check', async ({ page }) => {
  await page.goto('./#/mock')
  await page.getByRole('checkbox', { name: /검토 허용/ }).check()
  await page.getByRole('button', { name: /미니 모의고사 시작/ }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('button', { name: '답 제출' })).toHaveCount(0)

  await page.locator('.study-answers input').first().check()
  await page.getByRole('button', { name: /표시$/ }).click()
  await expect(page.getByRole('button', { name: /표시 해제/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '다음 →' }).click()
  await expect(page.locator('.study-progress strong')).toHaveText('2')
  await page.getByRole('button', { name: '← 이전' }).click()
  await expect(page.locator('.study-progress strong')).toHaveText('1')
  await expect(page.locator('.study-answers input').first()).toBeChecked()

  await page.getByText(/문항 목록 · 답함 1\//).click()
  await page.getByRole('button', { name: '제출 전 검토로' }).click()
  await expect(page.getByRole('heading', { name: '제출 전 검토' })).toBeVisible()
  await expect(page.getByRole('button', { name: '1번 답함 표시함' })).toBeVisible()
  await page.getByRole('button', { name: '최종 제출' }).click()

  await expect(page).toHaveURL(/\/#\/results\//)
  await expect(page.getByRole('region', { name: 'NCSBN 출제 영역별 득점률 (낮은 순)' })).toBeVisible()
  await page.getByRole('button', { name: /약한 영역 집중 연습/ }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('button', { name: '답 제출' })).toBeVisible()
})

test('filters the bank by NCSBN client need area', async ({ page }) => {
  const pharmCount = all.filter(({ clientNeed }) => clientNeed === 'pharmacological').length
  await page.goto('./')
  await page.getByRole('combobox', { name: '출제 영역' }).selectOption('pharmacological')
  await expect(page).toHaveURL(/need=pharmacological/)
  await expect(page.getByRole('status').filter({ hasText: '문항' })).toHaveText(`${pharmCount}문항`)
})

test('study analytics splits volume and score by area and links to practice', async ({ page }) => {
  await page.goto('./#/stats')
  await expect(page.getByRole('heading', { name: '아직 푼 문제가 없어요' })).toBeVisible()

  await page.goto('./')
  await page.getByRole('combobox', { name: '출제 영역' }).selectOption('pharmacological')
  await page.getByRole('combobox', { name: '문제 수' }).selectOption('5')
  await page.getByRole('button', { name: '연습 시작' }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  for (let index = 0; index < 5; index++) {
    await expect(page.locator('.study-progress strong')).toHaveText(String(index + 1))
    await page.locator('.study-option input').first().check()
    await expect(page.getByRole('button', { name: '답 제출' })).toBeEnabled()
    await page.getByRole('button', { name: '답 제출' }).click()
    await page.getByRole('button', { name: index < 4 ? '다음 문제' : '결과 보기' }).click()
  }
  await expect(page).toHaveURL(/\/#\/results\//)

  await page.goto('./#/stats')
  await expect(page.getByRole('region', { name: '요약' })).toContainText('5')
  const rows = page.getByRole('list', { name: '출제 영역별 득점률' })
  const pharm = rows.getByRole('listitem').filter({ hasText: '약물·비경구 요법' })
  await expect(pharm).toContainText('푼 문항 5/')
  await expect(pharm.locator('.stats-verdict')).not.toContainText('아직 판단하기 일러요')
  await page.locator('.stats-tabs label', { hasText: '난이도' }).click()
  await expect(page.getByRole('radio', { name: '난이도' })).toBeChecked()
  await expect(page.getByRole('list', { name: '난이도별 득점률' }).getByRole('listitem')).toHaveCount(3)
  await page.getByRole('radio', { name: '최근 7일' }).check()
  await expect(page.getByRole('region', { name: '요약' })).toContainText('5')
  await page.locator('.stats-tabs label', { hasText: '출제 영역' }).click()
  await pharm.getByRole('button', { name: '연습' }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
})
