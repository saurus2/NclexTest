import { expect, test } from '@playwright/test'
import english from '../src/content/translations-en.json' with { type: 'json' }

import { multiple, single } from './practice-fixtures'

const copd = english['practice-copd-assessment']
const postoperative = english['practice-postoperative-breathing']

test('multiple select earns +/− partial points and shows them in the results', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('combobox', { name: '문제 수' }).selectOption('2')
  await page.getByRole('button', { name: '연습 시작' }).click()
  await page.getByRole('radio', { name: single.correct, exact: true }).check()
  await page.getByRole('button', { name: '답 제출' }).click()
  await page.getByRole('button', { name: '다음 문제' }).click()

  await expect(page.getByText('틀리게 고른 보기 −1점')).toBeVisible()
  await page.getByRole('checkbox', { name: multiple.first, exact: true }).check()
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: '부분 정답입니다' })).toBeVisible()
  await expect(page.getByText('1/2점')).toBeVisible()

  await page.getByRole('button', { name: '결과 보기' }).click()
  await expect(page.getByText('부분점수 2/3점 (67%)')).toBeVisible()
  await expect(page.getByText('부분 정답 1/2')).toBeVisible()
})

test('one right pick scores higher than one right plus one wrong pick', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('combobox', { name: '문제 수' }).selectOption('2')
  await page.getByRole('button', { name: '연습 시작' }).click()
  await page.getByRole('button', { name: '건너뛰기' }).click()
  await page.getByRole('checkbox', { name: multiple.first, exact: true }).check()
  const labels = await page.getByRole('checkbox').evaluateAll((boxes) => boxes.map((box) => box.closest('label')?.textContent ?? ''))
  const wrongIndex = labels.findIndex((label) => !label.includes(multiple.first) && !label.includes(multiple.second))
  await page.getByRole('checkbox').nth(wrongIndex).check()
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: '오답입니다' })).toBeVisible()
  await expect(page.getByText('0/2점')).toBeVisible()
})

test('questions can be answered in English and the choice is remembered', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByText(copd.stem)).toHaveAttribute('lang', 'en')
  await page.reload()
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('combobox', { name: '문제 수' }).selectOption('2')
  await page.getByRole('button', { name: '연습 시작' }).click()
  await expect(page.getByText('Select one answer.')).toBeVisible()
  await page.getByRole('radio', { name: copd.options.c, exact: true }).check()
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: '정답입니다' })).toBeVisible()
  await expect(page.getByText(copd.explanation)).toBeVisible()
  await page.getByRole('button', { name: '다음 문제' }).click()
  await expect(page.getByText(postoperative.stem)).toBeVisible()

  await page.getByRole('button', { name: '한국어' }).click()
  await expect(page.getByText(multiple.stem)).toHaveAttribute('lang', 'ko')
})

test('the request board shows open ☐ requests and resolved ✅ replies', async ({ page }) => {
  await page.goto('./#/requests')
  const done = page.getByRole('list', { name: '처리된 요청' })
  await expect(done.getByText('영어로 문제풀게 해주세요')).toBeVisible()
  await expect(done.getByLabel('처리됨').first()).toHaveText('✅')

  const input = page.getByLabel('요청 내용')
  await input.fill('점수 추이를 그래프로 보여 주세요')
  await page.getByRole('button', { name: '요청 남기기' }).click()
  const open = page.getByRole('list', { name: '열린 요청' })
  await expect(open.getByText('점수 추이를 그래프로 보여 주세요')).toBeVisible()
  await expect(open.getByLabel('열린 요청')).toHaveText('☐')
  await page.reload()
  await expect(open.getByText('점수 추이를 그래프로 보여 주세요')).toBeVisible()

  await input.fill('☐ 영어로 문제풀게 해주세요')
  await page.getByRole('button', { name: '요청 남기기' }).click()
  await expect(page.getByText('이미 처리된 요청이에요')).toBeVisible()
  await expect(open.getByRole('listitem')).toHaveCount(1)

  await open.getByRole('button', { name: /요청 삭제$/ }).click()
  await expect(page.getByText('열린 요청이 없습니다.')).toBeVisible()
})
