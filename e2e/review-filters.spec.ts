import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { multiple, single } from './practice-fixtures'

// Hash-only page.goto does not re-route an open app, so move with the app's own buttons.
async function answerWrong(page: Page, query: string, option: string, feedback: RegExp) {
  if (!page.url().startsWith('http')) await page.goto('./')
  else await page.getByRole('button', { name: '지원이의 공부방' }).click()
  await page.getByRole('searchbox', { name: '문제 검색' }).fill(query)
  await page.getByRole('button', { name: '연습 시작' }).click()
  await page.getByText(option, { exact: true }).click()
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: feedback })).toBeVisible()
  await page.getByRole('button', { name: '결과 보기' }).click()
}

test('filters, groups and restarts a growing wrong-answer list', async ({ page }) => {
  await answerWrong(page, single.query, single.wrong, /오답/)
  await answerWrong(page, multiple.query, multiple.first, /부분|오답/)

  await page.getByRole('button', { name: '오답·북마크', exact: true }).click()
  const list = page.getByRole('list', { name: '남은 오답 문항' })
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list.getByText('오답', { exact: true }).first()).toBeVisible()
  await expect(page.locator('.review-summary')).toHaveText('2문항')
  await expect(page.getByRole('region', { name: '복습 요약' })).toContainText('2남은 틀린 문제')
  // A quick chip filters in one tap.
  await page.getByRole('group', { name: '빠른 필터' }).getByRole('button', { name: '복수 선택' }).click()
  await expect(page.locator('.review-summary')).toHaveText('2문항 중 1문항')
  await page.getByRole('group', { name: '빠른 필터' }).getByRole('button', { name: '복수 선택' }).click()
  await expect(page.locator('.review-summary')).toHaveText('2문항')

  await page.getByRole('searchbox', { name: '복습 목록 검색' }).fill('COPD')
  await expect(page.locator('.review-summary')).toHaveText('2문항 중 1문항')
  await expect(page).toHaveURL(/q=COPD/)
  await expect(page.getByRole('button', { name: /필터된 1문항 다시 풀기/ })).toBeVisible()
  await page.getByRole('button', { name: '모두 해제' }).click()
  await expect(page.locator('.review-summary')).toHaveText('2문항')

  await page.getByRole('button', { name: /^필터/ }).click()
  const panel = page.getByRole('region', { name: '필터' })
  await panel.getByRole('button', { name: /^부분 정답/ }).click()
  await expect(page.locator('.review-summary')).toHaveText('2문항 중 1문항')
  await expect(page.getByRole('heading', { name: multiple.topic })).toBeVisible()
  await panel.getByRole('button', { name: /^부분 정답/ }).click()
  await panel.getByRole('button', { name: '오늘', exact: true }).click()
  await expect(page.locator('.review-summary')).toHaveText('2문항')

  await page.locator('.review-group-tabs label', { hasText: '난이도' }).click()
  await expect(page).toHaveURL(/group=level/)
  await page.reload()
  const groups = page.locator('.review-group')
  await expect(groups.first()).toBeVisible()
  await groups.first().getByRole('button', { name: /이 묶음 풀기/ }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
})

test('today review keeps every missed question and can be grouped by reason', async ({ page }) => {
  await answerWrong(page, single.query, single.wrong, /오답/)
  await page.getByRole('button', { name: '오늘 복습', exact: true }).click()
  await expect(page.locator('.review-summary')).toHaveText('10문항')
  const summary = page.getByRole('region', { name: '오늘 복습 요약' })
  await expect(summary).toContainText('오늘 할 문항')
  await expect(summary.getByRole('listitem').nth(1)).toContainText('1틀린 문제')
  await page.getByRole('button', { name: /^필터·정렬/ }).click()
  await page.locator('.review-group-tabs label', { hasText: '이유' }).click()
  await expect(page.locator('.review-group summary').first()).toContainText('오답')
  await expect(page.locator('.review-group summary').nth(1)).toContainText('새 문항')
})
