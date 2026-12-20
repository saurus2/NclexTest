import { expect, test } from '@playwright/test'
import { practiceCount } from './practice-fixtures'

test.use({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })

test('keeps the maintainer pages (PDF study, sources, question author) out of the public app', async ({ page }) => {
  for (const path of ['/pdf', '/sources', '/author', '/master-source']) {
    await page.goto(`./#${path}`)
    await expect(page.getByText('요청한 화면을 찾을 수 없어요.')).toBeVisible()
  }
})

test('fits the simplified mobile navigation', async ({ page }) => {
  await page.goto('./')
  const menu = page.getByRole('navigation', { name: '학습 메뉴' })
  const more = menu.getByRole('button', { name: '더보기', exact: true })
  await expect(menu.getByRole('button')).toHaveCount(4)
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await more.tap()
  await expect(menu.getByRole('button')).toHaveCount(9)
  for (const name of ['문제 풀기', '개념 정리', '모의고사', '오늘 복습', '오답·북마크', '내 학습 분석', '학습 지도', '기출 모음']) {
    await expect(menu.getByRole('button', { name, exact: true })).toBeInViewport()
  }
  for (const name of ['PDF 학습', '자료 현황', '새 문항 제작']) {
    await expect(menu.getByRole('button', { name, exact: true })).toHaveCount(0)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
  await expect(more).toHaveAttribute('aria-expanded', 'false')
})

test('starts a study-map group straight away and opens archive categories', async ({ page }) => {
  await page.goto('./#/study-map')
  await expect(page.getByRole('heading', { name: '학습 지도', level: 1 })).toBeVisible()
  await expect(page.getByText(new RegExp(`공개 개념 ${practiceCount}개`))).toBeVisible()
  const groups = page.getByRole('region', { name: '공개 개념으로 복습하기' })
  const categories = page.getByRole('region', { name: '분야별 공개 개념' })
  await expect(groups.getByRole('link')).toHaveCount(24)
  await expect(categories.getByRole('link')).toHaveCount(8)
  await categories.getByRole('link', { name: /기본간호/ }).tap()
  await expect(page.getByRole('combobox', { name: '분야', exact: true })).toHaveValue('cat-fund')
  await page.goBack()
  await groups.getByRole('link', { name: /감염 예방과 환자 안전/ }).tap()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('button', { name: '답 제출' })).toBeVisible()
  // The launcher replaced itself, so Back returns to the map instead of starting again.
  await page.goBack()
  await expect(page.getByRole('heading', { name: '학습 지도', level: 1 })).toBeVisible()
})

test('opens a concept with a keyboard and starts its related question directly on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.goto('./#/study-map')
  const browser = page.getByRole('region', { name: '개념 찾아보기' })
  await browser.getByRole('searchbox', { name: '개념 검색' }).fill('sbar handoff')
  await browser.getByRole('combobox', { name: '분야' }).selectOption('cat-mgmt')
  await expect(browser.getByRole('status')).toHaveText('1개 개념')
  const concept = browser.locator('summary').filter({ hasText: 'SBAR 인계' })
  await concept.focus()
  await page.keyboard.press('Space')
  await expect(browser.getByRole('heading', { name: '핵심 요약' })).toBeVisible()
  await browser.getByRole('link', { name: '관련 문제 풀기' }).tap()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('heading', { name: 'SBAR 인계', level: 1 })).toBeVisible()
  await page.getByRole('radio', { name: /다음 이동 전에 침상에서/ }).check()
  await page.getByRole('button', { name: '답 제출' }).tap()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('starts a concept card\'s question from the archive and restores its answer on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('./#/archive?scope=public&topic=osteoporosis-fracture-risk')
  await expect(page.getByRole('heading', { name: '골다공증과 골절 위험', level: 1 })).toBeVisible()
  await page.getByRole('link', { name: '관련 문제 풀기' }).tap()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await page.getByRole('radio', { name: /통증이 없어도 뼈가 약해져/ }).check()
  await page.getByRole('button', { name: '답 제출' }).tap()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'NIAMS · 골다공증' })).toHaveAttribute(
    'href', 'https://www.niams.nih.gov/health-topics/osteoporosis',
  )
  await page.reload()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})
