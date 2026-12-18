import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

test.use({ timezoneId: 'America/Los_Angeles' })

const shapes = '기본 도형'
const numbers = '짝수와 홀수'
const unseen = '아직 풀지 않은 문제'
const wrong = '최근 풀이에서 오답'
const dueDecember11 = '복습 예정일 도달 · 12월 11일'
const dueDecember12 = '복습 예정일 도달 · 12월 12일'

async function openToday(page: Page) {
  await page.getByRole('button', { name: '오늘 복습', exact: true }).click()
  await expect(page.getByRole('heading', { name: '오늘 복습', exact: true })).toBeVisible()
}

async function startSingleQuestion(page: Page, query: string) {
  await page.getByRole('button', { name: '간호 문제은행' }).click()
  await page.getByRole('searchbox', { name: '문제 검색' }).fill(query)
  await page.getByRole('button', { name: '연습 시작' }).click()
}

async function submitAndFinish(page: Page, feedback: string) {
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: feedback })).toBeVisible()
  await page.getByRole('button', { name: '결과 보기' }).click()
  await expect(page.getByRole('heading', { name: '연습 결과' })).toBeVisible()
}

test('recommends both demo items to a new learner and starts the whole queue', async ({ page }) => {
  await page.goto('./')
  await openToday(page)

  const list = page.getByRole('list', { name: '오늘의 추천 문항' })
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list.getByText(unseen, { exact: true })).toHaveCount(2)
  await expect(list.getByRole('heading', { name: shapes })).toBeVisible()
  await expect(list.getByRole('heading', { name: numbers })).toBeVisible()

  await page.getByRole('button', { name: '오늘 복습 시작' }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('progressbar', { name: '현재 문항 위치' })).toHaveAttribute('max', '2')
})

test('prioritizes wrong over due over new work and schedules corrected items for the next local day', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T23:55:00-08:00'))
  await page.goto('./')
  await startSingleQuestion(page, 'even numbers')
  await page.getByRole('checkbox', { name: '2', exact: true }).check()
  await page.getByRole('checkbox', { name: '4', exact: true }).check()
  await submitAndFinish(page, '정답입니다')

  const list = page.getByRole('list', { name: '오늘의 추천 문항' })
  const headings = list.getByRole('heading', { level: 2 })
  const shapeCard = list.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: shapes, exact: true }),
  })
  const numberCard = list.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: numbers, exact: true }),
  })
  await openToday(page)
  await expect(headings).toHaveText([shapes])
  await expect(shapeCard.getByText(unseen, { exact: true })).toBeVisible()

  await page.clock.setFixedTime(new Date('2026-12-11T00:05:00-08:00'))
  await page.reload()
  await expect(headings).toHaveText([numbers, shapes])
  await expect(numberCard.getByText(dueDecember11, { exact: true })).toBeVisible()
  await expect(shapeCard.getByText(unseen, { exact: true })).toBeVisible()

  await startSingleQuestion(page, '세모')
  await page.getByRole('radio', { name: '동그라미', exact: true }).check()
  await submitAndFinish(page, '오답입니다')
  await openToday(page)
  await expect(headings).toHaveText([shapes, numbers])
  await expect(shapeCard.getByText(wrong, { exact: true })).toBeVisible()
  await expect(numberCard.getByText(dueDecember11, { exact: true })).toBeVisible()

  await shapeCard.getByRole('button', { name: `${shapes} 다시 풀기` }).click()
  await expect(page.getByRole('progressbar', { name: '현재 문항 위치' })).toHaveAttribute('max', '1')
  await page.getByRole('radio', { name: '세모', exact: true }).check()
  await submitAndFinish(page, '정답입니다')
  await openToday(page)
  await expect(headings).toHaveText([numbers])
  await expect(list.getByText(wrong, { exact: true })).toHaveCount(0)

  await page.clock.setFixedTime(new Date('2026-12-12T00:05:00-08:00'))
  await page.reload()
  await expect(headings).toHaveText([numbers, shapes])
  await expect(numberCard.getByText(dueDecember11, { exact: true })).toBeVisible()
  await expect(shapeCard.getByText(dueDecember12, { exact: true })).toBeVisible()
})
