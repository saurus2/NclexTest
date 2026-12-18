import { expect, test } from '@playwright/test'

const categories = [
  '성인간호',
  '아동간호',
  '모성간호',
  '정신간호',
  '기본간호 · 안전',
  '약리',
  '관리',
  '지역사회보건',
]

for (const width of [320, 360]) {
  test(`shows the complete archive overview at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('./#/archive')
    await expect(page.getByRole('heading', { name: '학습 아카이브', level: 1 })).toBeVisible()
    for (const category of categories) {
      await expect(page.getByRole('heading', { name: category, exact: true })).toBeVisible()
    }
    const contentWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(contentWidth).toBeLessThanOrEqual(width)
  })
}

test('finds Korean and English topics and preserves filters from a detail deep link', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('./#/archive')
  const search = page.getByRole('searchbox', { name: '아카이브 검색' })
  const category = page.getByRole('combobox', { name: '분야', exact: true })
  const date = page.getByRole('combobox', { name: '기록 날짜', exact: true })
  const adultTopic = page.getByRole('link', { name: /^건강 사정/ })
  const childTopic = page.getByRole('link', { name: /^가족 중심 돌봄/ })

  await search.fill('가족 중심')
  await expect(childTopic).toBeVisible()
  await expect(adultTopic).toHaveCount(0)
  await search.fill('hEaLtH aSsEsSmEnT')
  await expect(adultTopic).toBeVisible()
  await expect(childTopic).toHaveCount(0)

  await category.selectOption('cat-med')
  await date.selectOption('2026-06-12')
  await adultTopic.click()
  await expect(page).toHaveURL(/\/#\/archive\?[^#]*\btopic=demo-assessment\b/)
  await expect(page.getByRole('heading', { name: '건강 사정', level: 1 })).toBeVisible()
  await expect(page.getByText('관찰한 내용을 구체적으로 기록합니다.', { exact: false })).toBeVisible()
  await expect(page.getByRole('heading', { name: '자료에 기록된 날짜' })).toBeVisible()
  await expect(page.getByRole('region', { name: '자료 출처' }).getByText('합성 개념 예시')).toBeVisible()
  await expect(page.getByText('2026-06-12', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

  const directTab = await page.context().newPage()
  await directTab.goto(page.url())
  await expect(directTab.getByRole('heading', { name: '건강 사정', level: 1 })).toBeVisible()
  await directTab.reload()
  await expect(directTab.getByRole('heading', { name: '건강 사정', level: 1 })).toBeVisible()
  await directTab.close()

  await page.getByRole('link', { name: '목록으로', exact: true }).click()
  await expect(search).toHaveValue('hEaLtH aSsEsSmEnT')
  await expect(category).toHaveValue('cat-med')
  await expect(date).toHaveValue('2026-06-12')
  await expect(adultTopic).toBeVisible()
  await expect(childTopic).toHaveCount(0)
})

test('finds unknown dates and resets filters after an empty result at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('./#/archive')
  const search = page.getByRole('searchbox', { name: '아카이브 검색' })
  const date = page.getByRole('combobox', { name: '기록 날짜', exact: true })
  const childTopic = page.getByRole('link', { name: /^가족 중심 돌봄/ })
  await date.selectOption({ label: '날짜 미확인' })
  await expect(childTopic).toBeVisible()
  await expect(page.getByRole('link', { name: /^건강 사정/ })).toHaveCount(0)
  await childTopic.click()
  await expect(page.getByRole('heading', { name: '가족 중심 돌봄', level: 1 })).toBeVisible()
  await expect(page.getByText('날짜 미확인 예시', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: '목록으로', exact: true }).click()

  await search.fill('이름이 없는 예시')
  await expect(page.getByText('조건에 맞는 학습 주제가 없습니다.')).toBeVisible()
  await page.getByRole('button', { name: '필터 초기화', exact: true }).click()
  await expect(search).toHaveValue('')
  await expect(childTopic).toBeVisible()
  await expect(page.getByRole('link', { name: /^건강 사정/ })).toBeVisible()
})

test('finds practice from the archive and resumes an answer after visiting it again', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('./#/archive')
  const menu = page.getByRole('navigation', { name: '학습 메뉴' })

  await menu.getByRole('button', { name: '문제 풀기', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'NCLEX 연습 문제' })).toBeVisible()
  await page.getByRole('button', { name: '연습 시작' }).click()
  const answer = page.getByRole('radio', { name: '세모', exact: true })
  await answer.check()
  await expect(page.getByRole('button', { name: '답 제출' })).toBeEnabled()
  const sessionUrl = page.url()

  await menu.getByRole('button', { name: '개념 정리', exact: true }).click()
  await expect(page.getByRole('heading', { name: '학습 아카이브', level: 1 })).toBeVisible()
  await menu.getByRole('button', { name: '문제 풀기', exact: true }).click()
  await page.getByRole('button', { name: /이어 풀기/ }).click()
  await expect(page).toHaveURL(sessionUrl)
  await expect(answer).toBeChecked()
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
})
