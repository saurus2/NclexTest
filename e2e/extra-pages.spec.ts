import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })

test('opens the synthetic PDF learning page directly and navigates between pages', async ({ page }) => {
  await page.goto('./#/pdf')
  await expect(page.getByRole('heading', { name: '시험 직전 정리', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: '1쪽', exact: true })).toBeVisible()
  await expect(page.getByText('시험 직전 학습 자료의 화면 예시입니다.')).toBeVisible()
  await expect(page.getByRole('link', { name: /^PDF 원본 .* 열기$/ })).toHaveCount(0)

  const pageSelector = page.getByRole('combobox', { name: '페이지 이동' })
  await page.getByRole('link', { name: '다음 쪽' }).tap()
  await expect(page.getByRole('heading', { name: '2쪽', exact: true })).toBeVisible()
  await expect(pageSelector).toHaveValue('2')
  await page.reload()
  await expect(pageSelector).toHaveValue('2')
  await pageSelector.selectOption('1')
  await expect(page.getByRole('heading', { name: '1쪽', exact: true })).toBeVisible()
})

test('fits the mobile navigation and links the source status to both learning collections', async ({ page }) => {
  await page.goto('./#/sources')
  const menu = page.getByRole('navigation', { name: '학습 메뉴' })
  const more = menu.getByRole('button', { name: '더보기', exact: true })
  await expect(menu.getByRole('button')).toHaveCount(3)
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await more.tap()
  await expect(menu.getByRole('button')).toHaveCount(8)
  for (const name of ['문제 풀기', '개념 정리', 'PDF 학습', '자료 현황', '새 문항 제작', '오늘 복습', '오답·북마크']) {
    await expect(menu.getByRole('button', { name, exact: true })).toBeInViewport()
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  expect(await menu.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
    await menu.evaluate((element) => element.clientWidth),
  )

  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('heading', { name: '자료 현황', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: '자료 목록' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '자료에 기록된 날짜' })).toBeVisible()
  await expect(page.getByRole('link', { name: /2026-06-12/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /날짜 미확인/ })).toBeVisible()

  await page.getByRole('link', { name: '개념 정리 보기', exact: true }).tap()
  await expect(page).toHaveURL(/\/#\/archive(?:\?|$)/)
  await expect(page.getByRole('heading', { name: '학습 아카이브', level: 1 })).toBeVisible()
  await more.tap()
  await menu.getByRole('button', { name: '자료 현황', exact: true }).tap()
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('link', { name: 'PDF 학습 보기', exact: true }).tap()
  await expect(page).toHaveURL(/\/#\/pdf(?:\?|$)/)
  await expect(page.getByRole('heading', { name: '시험 직전 정리', level: 1 })).toBeVisible()
})

test('references a concept and exports an original multiple-select draft for review', async ({ page }) => {
  await page.goto('./')
  const menu = page.getByRole('navigation', { name: '학습 메뉴' })
  await menu.getByRole('button', { name: '더보기', exact: true }).tap()
  await menu.getByRole('button', { name: '새 문항 제작', exact: true }).tap()
  await expect(page.getByRole('heading', { name: '새 문항 제작', level: 1 })).toBeVisible()

  await page.getByRole('combobox', { name: '개념 참고' }).selectOption('demo-assessment')
  await page.getByRole('button', { name: '초안 틀 만들기' }).tap()
  await expect(page.getByLabel('문제 본문', { exact: true })).toHaveValue('')
  await page.getByRole('combobox', { name: '문항 유형' }).selectOption({ label: '복수 선택' })
  const stem = '연습 기록에 넣을 두 가지 정보를 고르세요.'
  const options = ['관찰 시각', '관찰 내용', '관련 없는 추측']
  const explanation = '실제로 확인한 내용과 시각을 남기는 연습입니다.'
  await page.getByLabel('문제 본문', { exact: true }).fill(stem)
  await page.getByRole('button', { name: '선택지 추가', exact: true }).tap()
  for (const [index, text] of options.entries()) {
    await page.getByLabel(`선택지 ${index + 1}`, { exact: true }).fill(text)
  }
  await page.getByRole('checkbox', { name: '선택지 1 정답', exact: true }).check()
  await page.getByRole('checkbox', { name: '선택지 2 정답', exact: true }).check()
  await page.getByLabel('해설', { exact: true }).fill(explanation)
  await page.getByRole('button', { name: '미리보기', exact: true }).tap()
  await expect(page.getByRole('region', { name: '문항 미리보기' }).getByText(stem, { exact: true })).toBeVisible()

  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: '초안 JSON 다운로드' }).tap()
  const download = await downloadEvent
  expect(download.suggestedFilename()).toBe('nclex-question-draft.json')
  const draft = JSON.parse(await readFile(await download.path(), 'utf8'))
  expect(draft).toMatchObject({
    draftSchemaVersion: 1,
    status: 'needs_review',
    concept: { id: 'demo-assessment', title: '건강 사정' },
    question: { kind: 'multiple_select', stem, explanation },
  })
  expect(draft.question.options.map(({ text }: { text: string }) => text)).toEqual(options)
  const [first, second] = draft.question.options
  expect(draft.question.correctOptionIds).toEqual([first.id, second.id])
})
