import { expect, test } from '@playwright/test'
import english from '../src/content/translations-en.json' with { type: 'json' }
import { single } from './practice-fixtures'

const copd = english['practice-copd-assessment']

async function startEnglish(page: import('@playwright/test').Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByRole('combobox', { name: '문제 수' }).selectOption('2')
  await page.getByRole('button', { name: '연습 시작' }).click()
  await expect(page.getByText('Select one answer.')).toBeVisible()
}

test('a tapped English word shows its meaning, sentence meaning and examples, and saves to the word book', async ({ page }) => {
  await startEnglish(page)
  await page.locator('legend [data-w="dyspnea"]').click()
  const card = page.getByRole('dialog', { name: 'dyspnea 뜻' })
  await expect(card).toContainText('호흡곤란')
  await expect(card).toContainText('이 문장에서 · 질문')
  await card.getByRole('button', { name: '이 문장 뜻 보기' }).click()
  await expect(card).toContainText(single.stem)
  await expect(card).toContainText(/이 단어는 \d+문제에 나와요/)
  await card.getByRole('button', { name: /단어장에 저장/ }).click()
  await expect(card.getByRole('status')).toHaveText('단어장에 저장했어요')
  await expect(card.getByRole('button', { name: /단어장에 저장/ })).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(card).toBeHidden()
  await expect(page.locator('legend [data-w="dyspnea"]')).toHaveClass(/vw-saved/)

  await page.goto('./#/words')
  await expect(page.getByRole('heading', { level: 1, name: '단어장' })).toBeVisible()
  const list = page.getByRole('list', { name: '저장한 단어' })
  await expect(list).toContainText('dyspnea')
  await list.getByText('dyspnea', { exact: true }).click()
  await expect(list).toContainText(copd.stem)

  await page.getByRole('button', { name: /단어 카드 공부 시작/ }).click()
  const flash = page.getByRole('region', { name: '단어 카드' })
  await expect(flash.getByRole('heading', { name: 'dyspnea' })).toBeVisible()
  await flash.getByRole('button', { name: '뜻 보기' }).click()
  await expect(flash).toContainText('호흡곤란')
  await flash.getByRole('button', { name: '알아요' }).click()
  await expect(flash).toContainText('알아요 1')
  await flash.getByRole('button', { name: '공부 마치기' }).click()
  await page.getByRole('list', { name: '저장한 단어' }).getByText('dyspnea', { exact: true }).click()
  await page.getByRole('button', { name: 'dyspnea 단어장에서 빼기' }).click()
  await expect(page.getByText('아직 저장한 단어가 없어요')).toBeVisible()
})

test('Korean side by side, word mode for options, and the question word list', async ({ page }) => {
  await startEnglish(page)
  await page.getByRole('button', { name: '한국어 함께 보기' }).click()
  await expect(page.locator('legend')).toContainText(single.stem)

  // Option words open a card only in word mode, so a tap never picks an answer by accident.
  await expect(page.locator('.study-option-text [data-w]')).toHaveCount(0)
  await page.getByRole('button', { name: '단어 찾기' }).click()
  await expect(page.getByText('단어 찾기 중 · 답을 고르려면 끄세요')).toBeVisible()
  await page.locator('.study-option-text [data-w]').first().click()
  await expect(page.locator('.vw-card')).toBeVisible()
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: '이 문제 단어 보기' }).click()
  const words = page.getByRole('dialog', { name: '이 문제 단어' })
  await words.getByRole('button', { name: 'COPD 뜻 보기' }).click()
  await expect(page.getByRole('dialog', { name: 'COPD 뜻' })).toContainText('만성폐쇄성폐질환')
})

test('word help is off during a mock exam', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'English' }).click()
  await page.goto('./#/mock')
  await page.getByRole('button', { name: /미니 모의고사 시작/ }).click()
  await expect(page.getByRole('button', { name: '답 제출' }).or(page.getByRole('button', { name: /다음/ })).first()).toBeVisible()
  await expect(page.getByRole('button', { name: '한국어 함께 보기' })).toHaveCount(0)
  await expect(page.locator('[data-w]')).toHaveCount(0)
})
