import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { single, multiple } from './practice-fixtures'

test.use({ timezoneId: 'America/Los_Angeles' })

const unseen = '아직 풀지 않은 문제'
const wrong = '최근 풀이에서 오답'
const dueDecember11 = '복습 예정일 도달 · 12월 11일'
const dueDecember12 = '복습 예정일 도달 · 12월 12일'

async function openToday(page: Page) {
  await page.getByRole('button', { name: '오늘 복습', exact: true }).click()
  await expect(page.getByRole('heading', { name: '오늘 복습', exact: true })).toBeVisible()
}

async function startSingleQuestion(page: Page, query: string) {
  await page.getByRole('button', { name: '지원이의 공부방' }).click()
  await page.getByRole('searchbox', { name: '문제 검색' }).fill(query)
  await page.getByRole('button', { name: '연습 시작' }).click()
}

async function submitAndFinish(page: Page, feedback: string) {
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: feedback })).toBeVisible()
  await page.getByRole('button', { name: '결과 보기' }).click()
  await expect(page.getByRole('heading', { name: '연습 결과' })).toBeVisible()
}

test('recommends published practice questions to a new learner and starts the whole queue', async ({ page }) => {
  await page.goto('./')
  await openToday(page)

  const list = page.getByRole('list', { name: '오늘의 추천 문항' })
  await expect(list.getByRole('listitem')).toHaveCount(10)
  await expect(list.getByText(unseen, { exact: true })).toHaveCount(10)
  await expect(list.getByRole('heading', { name: single.topic })).toBeVisible()
  await expect(list.getByRole('heading', { name: multiple.topic })).toBeVisible()

  await page.getByRole('button', { name: '오늘 복습 시작' }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('progressbar', { name: '현재 문항 위치' })).toHaveAttribute('max', '10')
})

test('prioritizes wrong over due over new work and schedules corrected items for the next local day', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T23:55:00-08:00'))
  await page.goto('./')
  await startSingleQuestion(page, multiple.query)
  await page.getByRole('checkbox', { name: multiple.first, exact: true }).check()
  await page.getByRole('checkbox', { name: multiple.second, exact: true }).check()
  await submitAndFinish(page, '정답입니다')

  const list = page.getByRole('list', { name: '오늘의 추천 문항' })
  const headings = list.getByRole('heading', { level: 2 })
  const singleCard = list.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: single.topic, exact: true }),
  })
  const multipleCard = list.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: multiple.topic, exact: true }),
  })
  await openToday(page)
  await expect(headings.first()).toHaveText(single.topic)
  await expect(singleCard.getByText(unseen, { exact: true })).toBeVisible()

  await page.clock.setFixedTime(new Date('2026-12-11T00:05:00-08:00'))
  await page.reload()
  await expect(headings.first()).toHaveText(multiple.topic)
  await expect(headings.nth(1)).toHaveText(single.topic)
  await expect(multipleCard.getByText(dueDecember11, { exact: true })).toBeVisible()
  await expect(singleCard.getByText(unseen, { exact: true })).toBeVisible()

  await startSingleQuestion(page, single.query)
  await page.getByRole('radio', { name: single.wrong, exact: true }).check()
  await submitAndFinish(page, '오답입니다')
  await openToday(page)
  await expect(headings.first()).toHaveText(single.topic)
  await expect(headings.nth(1)).toHaveText(multiple.topic)
  await expect(singleCard.getByText(wrong, { exact: true })).toBeVisible()
  await expect(multipleCard.getByText(dueDecember11, { exact: true })).toBeVisible()

  await singleCard.getByRole('button', { name: `${single.topic} 다시 풀기` }).click()
  await expect(page.getByRole('progressbar', { name: '현재 문항 위치' })).toHaveAttribute('max', '1')
  await page.getByRole('radio', { name: single.correct, exact: true }).check()
  await submitAndFinish(page, '정답입니다')
  await openToday(page)
  await expect(headings.first()).toHaveText(multiple.topic)
  await expect(list.getByText(wrong, { exact: true })).toHaveCount(0)

  await page.clock.setFixedTime(new Date('2026-12-12T00:05:00-08:00'))
  await page.reload()
  await expect(headings.first()).toHaveText(multiple.topic)
  await expect(headings.nth(1)).toHaveText(single.topic)
  await expect(multipleCard.getByText(dueDecember11, { exact: true })).toBeVisible()
  await expect(singleCard.getByText(dueDecember12, { exact: true })).toBeVisible()
})
