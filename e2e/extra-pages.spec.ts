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
  await expect(menu.getByRole('button')).toHaveCount(10)
  for (const name of ['문제 풀기', '개념 정리', '모의고사', '오늘 복습', '오답·북마크', '단어장', '내 학습 분석', '학습 지도', '기출 모음']) {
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

test('study map shows the difficulty tree, a lesson path and starts the suggested lesson', async ({ page }) => {
  await page.goto('./#/study-map')
  await expect(page.getByRole('heading', { name: '학습 지도', level: 1 })).toBeVisible()
  const tree = page.getByRole('list', { name: '분야별 단계' })
  await expect(tree.getByRole('button')).toHaveCount(8)
  await expect(page.getByRole('list', { name: '학습 지도 요약' })).toContainText(`0/${practiceCount}`)

  // Picking a category opens its path; every lesson holds at most ten questions.
  await tree.getByRole('button', { name: /^기본간호/ }).click()
  await expect(page.getByRole('heading', { name: /기본간호 · 안전 경로/ })).toBeVisible()
  await expect(page).toHaveURL(/path=cat-fund/)
  const easy = page.getByRole('list', { name: '쉬움 레슨' })
  await easy.getByRole('button').first().click()
  await expect(page.getByRole('region', { name: '고른 레슨' })).toContainText('쉬움 · 레슨 1')

  // The one big button starts the guide's next lesson; Back returns to the map.
  await page.getByRole('button', { name: /이어서 풀기 ·/ }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('button', { name: '답 제출' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: '학습 지도', level: 1 })).toBeVisible()

  const themes = page.locator('details.sm-themes')
  await themes.locator('summary').click()
  await expect(themes.getByRole('link')).toHaveCount(35)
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

test('concept dashboard counts a concept marked as read', async ({ page }) => {
  await page.goto('./#/archive?scope=public')
  const board = page.getByRole('region', { name: '개념 학습 현황' })
  await expect(board.getByRole('list', { name: '분야별 진행' }).getByRole('button').first()).toBeVisible()
  const tiles = board.getByRole('list', { name: '상태별로 보기' })
  await expect(tiles.getByRole('button', { name: /^0\s*익힘$/ })).toBeVisible()
  await page.locator('.archive-card h3 a').first().click()
  await page.getByRole('button', { name: '다 읽었어요' }).click()
  await expect(page.getByRole('button', { name: '✓ 다 읽었어요' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: /목록으로/ }).click()
  await tiles.getByRole('button', { name: /익힘/ }).first().click()
  await expect(page).toHaveURL(/status=/)
  await expect(page.getByRole('status').filter({ hasText: '개 학습 주제' })).toHaveText(/^[1-9]\d*개 학습 주제$/)
})

test('concept dashboard starts practice on unseen concepts', async ({ page }) => {
  await page.goto('./#/archive?scope=public')
  await page.getByRole('link', { name: /^안 본 개념 10개 문제로 풀기/ }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
})

test('opens new medication teaching from its concept and retains feedback at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('./#/archive?scope=public&topic=nystatin-oral-suspension-contact')
  await expect(page.getByRole('heading', { name: '니스타틴 구강 현탁액 사용법', level: 1 })).toBeVisible()
  await page.getByRole('link', { name: '관련 문제 풀기' }).tap()
  await page.getByRole('button', { name: 'English' }).tap()
  await page.getByRole('radio', { name: 'Shake and measure the suspension, then hold it in the mouth before swallowing.' }).check()
  await page.getByRole('button', { name: '답 제출' }).tap()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'NHS · 니스타틴' })).toHaveAttribute('href', 'https://www.nhs.uk/medicines/nystatin/')
  await page.reload()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})
