import { expect, test } from '@playwright/test'
import { single } from './practice-fixtures'
import type { Page } from '@playwright/test'

test.use({ isMobile: true, hasTouch: true })

async function assertFits(page: Page, width: number, context: string) {
  const result = await page.evaluate(() => {
    const controls = [...document.querySelectorAll('header button, main button, main select, main textarea, main input:not([type=radio]):not([type=checkbox])')]
      .filter((element) => element.getClientRects().length > 0)
      .map((element) => ({
        name: element.getAttribute('aria-label') ?? element.textContent?.trim(),
        bounds: element.getBoundingClientRect(),
      }))
    const oversized = controls
      .filter(({ bounds }) => bounds.left < -1 || bounds.right > document.documentElement.clientWidth + 1)
      .map(({ name }) => name)
    return { width: document.documentElement.scrollWidth, oversized }
  })
  expect(result.oversized, context).toEqual([])
  expect(result.width, context).toBeLessThanOrEqual(width)
}

const screens = [
  { path: '/', heading: '지원이의 NCLEX 연습장' },
  { path: '/archive?view=overview', heading: '학습 아카이브' },
  { path: '/archive?topic=copd-assessment', heading: 'COPD 증상 사정' },
  { path: '/study-map', heading: '학습 지도' },
  { path: '/today', heading: '오늘 복습' },
  { path: '/review?tab=incorrect', heading: '복습' },
  { path: '/review?tab=bookmarked', heading: '복습' },
  { path: '/stats', heading: '내 학습 분석' },
  { path: '/mock', heading: '모의고사' },
  { path: '/past-exams', heading: '기출 모음' },
  { path: '/words', heading: '단어장' },
  { path: '/words?mode=common', heading: '단어장' },
  { path: '/words?mode=drugs', heading: '단어장' },
]

for (const width of [320, 360, 390]) {
  test(`keeps learning and editing screens in view at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })

    for (const { path, heading } of screens) {
      await page.goto(`./#${path}`)
      await expect(page.getByRole('heading', { name: heading, level: 1, exact: true })).toBeVisible()
      const more = page.getByRole('button', { name: '더보기', exact: true })
      await expect(more).toHaveAttribute('aria-expanded', 'false')
      expect((await more.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      await assertFits(page, width, path)
    }

    await page.goto('./#/')
    await page.getByRole('searchbox', { name: '문제 검색' }).fill(single.query)
    await page.getByRole('button', { name: '연습 시작' }).tap()
    await page.getByRole('radio', { name: single.correct, exact: true }).check()
    await expect(page.getByRole('button', { name: '답 제출' })).toBeEnabled()
    await assertFits(page, width, 'quiz with a selection')
    await page.getByRole('button', { name: '답 제출' }).tap()
    await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
    await assertFits(page, width, 'quiz feedback')
    const feedback = page.getByRole('region', { name: '채점 결과' })
    await expect(feedback.getByText(single.explanation)).toBeVisible()
    await expect(feedback.getByRole('link', { name: 'NHLBI · COPD의 증상' })).toHaveAttribute('href', 'https://www.nhlbi.nih.gov/health/copd/symptoms')
    await feedback.getByRole('link', { name: '개념 정리', exact: true }).tap()
    await expect(page.getByRole('heading', { name: single.topic, level: 1 })).toBeVisible()
    await page.goBack()
    await expect(feedback.getByText(single.explanation)).toBeVisible()
    await page.getByRole('button', { name: '결과 보기' }).tap()
    await expect(page.getByRole('heading', { name: '연습 결과', level: 1 })).toBeVisible()
    await assertFits(page, width, 'results')
  })
}

test('switches from full desktop navigation to the compact menu at tablet width', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 })
  await page.goto('./#/review?tab=incorrect')
  const menu = page.getByRole('navigation', { name: '학습 메뉴' })
  const more = menu.getByRole('button', { name: '더보기' })
  await expect(menu.getByRole('button')).toHaveCount(9)
  await expect(more).toBeHidden()

  await page.setViewportSize({ width: 768, height: 800 })
  await expect(menu.getByRole('button')).toHaveCount(4)
  await more.tap()
  await expect(menu.getByRole('button', { name: '오답·북마크' })).toHaveAttribute('aria-current', 'page')
  await assertFits(page, 768, 'tablet menu expanded')

  await page.setViewportSize({ width: 1024, height: 800 })
  await expect(menu.getByRole('button')).toHaveCount(9)
  await assertFits(page, 1024, 'desktop menu restored')
})

test('a saved word list, its cards and the word sheet fit a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('./#/words?mode=common')
  await page.getByRole('button', { name: '다음 10개 한 번에 담기' }).tap()
  await page.goto('./#/words')
  await page.getByRole('list', { name: '저장한 단어' }).getByText('symptom', { exact: true }).tap()
  await assertFits(page, 320, 'word book')
  await page.getByRole('button', { name: '듣고 쓰기' }).tap()
  await page.getByRole('button', { name: /단어 카드 공부 시작/ }).tap()
  await assertFits(page, 320, 'spelling card')

  await page.goto('./')
  await page.getByRole('button', { name: 'English' }).tap()
  await page.getByRole('searchbox', { name: '문제 검색' }).fill(single.query)
  await page.getByRole('button', { name: '연습 시작' }).tap()
  const word = page.locator('legend [data-w="dyspnea"]')
  await word.tap()
  const card = page.getByRole('dialog', { name: 'dyspnea 뜻' })
  await expect(card).toContainText('호흡곤란')
  await assertFits(page, 320, 'word sheet')
  // The tapped word stays readable above the sheet, also after the dictionary fills it.
  await expect.poll(async () => (await card.boundingBox())!.y - (await word.boundingBox())!.y - (await word.boundingBox())!.height).toBeGreaterThanOrEqual(0)
})
