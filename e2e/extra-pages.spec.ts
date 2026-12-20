import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { practiceCount } from './practice-fixtures'

test.use({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })

test('opens the public review guide, changes topics and opens a sourced concept', async ({ page }) => {
  await page.goto('./#/pdf')
  await expect(page.getByRole('heading', { name: '시험 직전 정리', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: '감염 예방과 환자 안전', exact: true })).toBeVisible()
  await expect(page.getByText('장갑을 벗은 뒤에도 손위생을 합니다.')).toBeVisible()
  await expect(page.getByRole('link', { name: /^PDF 원본 .* 열기$/ })).toHaveCount(0)

  const pageSelector = page.getByRole('combobox', { name: '주제 이동' })
  await page.getByRole('link', { name: '다음 주제' }).tap()
  await expect(page.getByRole('heading', { name: '환자 변화와 가족 교육', exact: true })).toBeVisible()
  await expect(pageSelector).toHaveValue('2')
  await page.reload()
  await expect(pageSelector).toHaveValue('2')
  await pageSelector.selectOption('1')
  await expect(page.getByRole('heading', { name: '감염 예방과 환자 안전', exact: true })).toBeVisible()
  await page.getByRole('link', { name: '손위생과 장갑', exact: true }).tap()
  await expect(page.getByRole('heading', { name: '손위생과 장갑', level: 1 })).toBeVisible()
})

test('fits the mobile navigation and links the source status to both learning collections', async ({ page }) => {
  await page.goto('./#/sources')
  // The lazy page replaces its loading screen (and that screen's menu) once loaded.
  await expect(page.getByRole('heading', { name: '자료 현황', level: 1 })).toBeVisible()
  const menu = page.getByRole('navigation', { name: '학습 메뉴' })
  const more = menu.getByRole('button', { name: '더보기', exact: true })
  await expect(menu.getByRole('button')).toHaveCount(4)
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await more.tap()
  await expect(menu.getByRole('button')).toHaveCount(12)
  for (const name of ['문제 풀기', '개념 정리', '모의고사', '내 학습 분석', '기출 모음', '학습 지도', 'PDF 학습', '자료 현황', '새 문항 제작', '오늘 복습', '오답·북마크']) {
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

  await page.getByRole('combobox', { name: '개념 참고' }).selectOption('copd-assessment')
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
    concept: { id: 'copd-assessment', title: 'COPD 증상 사정' },
    question: { kind: 'multiple_select', stem, explanation },
  })
  expect(draft.question.options.map(({ text }: { text: string }) => text)).toEqual(options)
  const [first, second] = draft.question.options
  expect(draft.question.correctOptionIds).toEqual([first.id, second.id])
})

test('opens reviewed study groups and archive categories from the study map', async ({ page }) => {
  await page.goto('./#/study-map')
  await expect(page.getByRole('heading', { name: '학습 지도', level: 1 })).toBeVisible()
  await expect(page.getByText(new RegExp(`공개 개념 ${practiceCount}개`))).toBeVisible()
  const groups = page.getByRole('region', { name: '공개 개념으로 복습하기' })
  const categories = page.getByRole('region', { name: '분야별 공개 개념' })
  await expect(groups.getByRole('link')).toHaveCount(23)
  await expect(categories.getByRole('link')).toHaveCount(8)
  await categories.getByRole('link', { name: /기본간호/ }).tap()
  await expect(page.getByRole('combobox', { name: '분야', exact: true })).toHaveValue('cat-fund')
  await expect(page.getByRole('link', { name: '손위생과 장갑', exact: true })).toBeVisible()
  await page.goBack()
  await groups.getByRole('link', { name: '감염 예방과 환자 안전' }).tap()
  await expect(page.getByRole('heading', { name: '감염 예방과 환자 안전', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('opens a concept with a keyboard and starts its question from the filtered bank on a phone', async ({ page }) => {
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
  await browser.getByRole('link', { name: '관련 문제 1문항' }).tap()
  await expect(page.getByRole('status').filter({ hasText: '1문항' })).toBeVisible()
  await page.getByRole('button', { name: 'SBAR 인계 문제 풀기' }).tap()
  await expect(page.getByRole('heading', { name: 'SBAR 인계', level: 1 })).toBeVisible()
  const answer = page.getByRole('radio', { name: /다음 이동 전에 침상에서/ })
  await answer.check()
  await page.getByRole('button', { name: '답 제출' }).tap()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('keeps the local reference readers out of the public build', async ({ page }) => {
  await page.goto('./#/sources')
  await expect(page.getByRole('heading', { name: '자료 현황', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /로컬 문항|전범위 PDF 열람/ })).toHaveCount(0)
  await page.goto('./#/master-source')
  await expect(page.getByText('요청한 화면을 찾을 수 없어요.')).toBeVisible()
})

test('studies a newly published PDF topic and restores its answer on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('./#/pdf')
  await page.getByRole('combobox', { name: '주제 이동' }).selectOption({
    label: '시험 직전 PDF에서 확장한 개념',
  })
  await page.getByRole('link', { name: '골다공증과 골절 위험' }).tap()
  await expect(page.getByRole('heading', { name: '골다공증과 골절 위험', level: 1 })).toBeVisible()
  await page.getByRole('link', { name: '관련 문제 풀기' }).tap()
  await page.getByRole('button', { name: '골다공증과 골절 위험 문제 풀기' }).tap()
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
