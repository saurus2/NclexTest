import { readFile } from 'node:fs/promises'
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

const dvt = 'practice-heparin-warfarin-overlap-bridging'

test('a medical phrase opens as one card, with its words one tap away', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'English' }).click()
  await page.goto(`./#/practice?ids=${dvt}`)
  await page.locator('legend [data-w="vein"]').click()
  const card = page.getByRole('dialog', { name: 'deep vein thrombosis 뜻' })
  await expect(card).toContainText('심부정맥혈전증')
  await card.getByRole('button', { name: /단어장에 저장/ }).click()
  await card.getByRole('button', { name: 'vein', exact: true }).click()
  const word = page.getByRole('dialog', { name: 'vein 뜻', exact: true })
  await expect(word).toContainText('정맥')
  await expect(word.getByRole('button', { name: 'deep vein thrombosis' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('legend [data-w="deep"]')).toHaveClass(/vw-saved/)
})

test('dragging part of a sentence offers its meaning', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'English' }).click()
  await page.goto(`./#/practice?ids=${dvt}`)
  await expect(page.locator('legend .vw-known').first()).toBeVisible()
  await page.locator('legend').evaluate((legend) => {
    const word = (text: string) => legend.querySelector(`[data-w="${text}"]`)!
    const range = document.createRange()
    range.setStartBefore(word('deep'))
    range.setEndAfter(word('thrombosis'))
    // Safari and Chrome both start such a selection inside the text.
    getSelection()!.setBaseAndExtent(word('deep').firstChild!, 0, word('thrombosis').firstChild!, 10)
  })
  await page.getByRole('button', { name: '선택한 부분 뜻' }).click()
  const card = page.getByRole('dialog', { name: '선택한 부분 뜻' })
  await expect(card).toContainText('deep vein thrombosis')
  await expect(card).toContainText('심부정맥혈전증')
  await expect(card).toContainText('이 부분이 들어 있는 질문의 한국어')
})

test('answers given after looking at help are marked in the results, unaided ones are not', async ({ page }) => {
  await startEnglish(page)
  await page.locator('legend [data-w="dyspnea"]').click()
  await page.keyboard.press('Escape')
  await page.getByRole('radio', { name: copd.options.c, exact: true }).check()
  await page.getByRole('button', { name: '답 제출' }).click()
  await page.getByRole('button', { name: '다음 문제' }).click()
  await page.getByRole('checkbox').first().check()
  await page.getByRole('button', { name: '답 제출' }).click()
  // Help after grading does not count.
  await page.locator('legend [data-w="abdominal"]').click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '결과 보기' }).click()
  await expect(page.getByText('💡 도움 받음')).toHaveCount(1)
  await expect(page.getByText('보고 푼 문항이 1개예요')).toBeVisible()
  // The explanations in the results have word help too.
  await page.locator('.study-result-item summary').first().click()
  await page.locator('.study-result-item [data-w="dyspnea"]').first().click()
  await expect(page.getByRole('dialog', { name: 'dyspnea 뜻' })).toContainText('호흡곤란')
  await page.keyboard.press('Escape')
  await page.goto('./#/stats')
  await expect(page.getByText(/보고 답한 풀이 1회/)).toBeVisible()
})

test('reading in Korean lists the English names of the medical terms', async ({ page }) => {
  await page.goto(`./#/practice?ids=${dvt}`)
  const opener = page.getByRole('button', { name: '영어 용어 보기' })
  await opener.click()
  const list = page.getByRole('dialog', { name: '이 문제 영어 용어' })
  const term = list.getByRole('button', { name: 'deep vein thrombosis 뜻 보기' })
  await expect(term).toContainText('깊은정맥혈전증')
  await term.click()
  await expect(page.getByRole('dialog', { name: 'deep vein thrombosis 뜻' })).toBeVisible()
  // Escape closes the card first, then the list, and focus comes back each time.
  await page.keyboard.press('Escape')
  await expect(term).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(opener).toBeFocused()
})

test('word of the day, common words, card modes, memo and Anki file', async ({ page }) => {
  await page.goto('./')
  const today = page.getByRole('region', { name: '오늘의 단어' })
  const save = today.getByRole('button', { name: /단어장에 저장/ })
  await save.click()
  await expect(save).toHaveAttribute('aria-pressed', 'true')
  await save.click()
  await today.getByRole('link', { name: '자주 나오는 단어 100개 보기' }).click()
  await expect(page.getByRole('list', { name: '자주 나오는 단어' }).getByRole('listitem')).toHaveCount(100)
  await page.getByRole('button', { name: '다음 10개 한 번에 담기' }).click()
  await expect(page.getByText('10개를 단어장에 담았어요')).toBeVisible()
  await page.getByRole('button', { name: '내 단어장으로' }).click()
  const list = page.getByRole('list', { name: '저장한 단어' })
  await expect(list.locator('.vb-item')).toHaveCount(10)

  // A memo, then the file for Anki.
  await list.getByText('symptom', { exact: true }).click()
  await page.getByLabel('symptom 메모').fill('sign은 객관적, symptom은 주관적')
  await page.getByRole('button', { name: '메모 저장' }).filter({ visible: true }).click()
  await expect(page.getByText('메모를 저장했어요')).toBeVisible()
  await page.getByRole('searchbox', { name: '단어 검색' }).fill('symptom')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '보이는 단어 1개 Anki 파일로 받기' }).click()
  const text = await readFile(await (await download).path(), 'utf8')
  const lines = text.trim().split('\n')
  expect(lines).toHaveLength(4)
  expect(lines[0]).toBe('#separator:tab')
  expect(lines[3]).toContain('"symptom"\t"증상"')
  expect(lines[3]).toContain('sign은 객관적, symptom은 주관적')

  // From Korean to English.
  await page.getByRole('button', { name: '뜻 보고 영어' }).click()
  await page.getByRole('button', { name: /단어 카드 공부 시작/ }).click()
  const flash = page.getByRole('region', { name: '단어 카드' })
  await flash.getByRole('button', { name: '영어 보기' }).click()
  await flash.getByRole('button', { name: '알아요' }).click()
  await expect(flash).toContainText('2 / 10')
  await flash.getByRole('button', { name: '공부 마치기' }).click()

  // Writing it down.
  await page.getByRole('button', { name: '듣고 쓰기' }).click()
  await page.getByRole('button', { name: /단어 카드 공부 시작/ }).click()
  await flash.getByLabel('영어로 쓰기').fill('zzz')
  await flash.getByRole('button', { name: '확인' }).click()
  await expect(flash.getByRole('status')).toContainText('쓴 답: zzz')
  const word = await flash.getByRole('heading').innerText()
  await flash.getByRole('button', { name: '공부 마치기' }).click()
  await page.getByRole('button', { name: /단어 카드 공부 시작/ }).click()
  await flash.getByLabel('영어로 쓰기').fill(` ${word.toUpperCase()} `)
  await flash.getByLabel('영어로 쓰기').press('Enter')
  await expect(flash.getByRole('status')).toContainText('맞았어요')
})

test('drug words are grouped by class', async ({ page }) => {
  await page.goto('./#/words?mode=drugs')
  await page.getByText('항응고·항혈소판제').click()
  const row = page.getByRole('list', { name: '항응고·항혈소판제' }).getByRole('listitem').filter({ hasText: 'warfarin' })
  await expect(row).toContainText('와파린')
  await row.getByRole('button', { name: 'warfarin 단어장에 저장' }).click()
  await page.getByRole('button', { name: '내 단어장으로' }).click()
  await expect(page.getByRole('list', { name: '저장한 단어' })).toContainText('warfarin')
})
