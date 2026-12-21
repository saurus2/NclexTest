import { randomBytes, webcrypto } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { expect, test } from '@playwright/test'

import questions from '../src/content/published-questions.json' with { type: 'json' }
import { newPractice } from './practice-fixtures'

const all = [...questions, ...newPractice.map(({ question }) => question)]
const hardCount = all.filter(({ difficulty }) => difficulty === 3).length

test('shows origin and difficulty on questions and filters by difficulty', async ({ page }) => {
  await page.goto('./')
  const list = page.locator('.study-question-list')
  await expect(list.getByLabel('출처 웹 검색').first()).toBeVisible()
  await expect(page.getByRole('combobox', { name: '출처' })).toHaveCount(0)

  await page.getByRole('combobox', { name: '난이도' }).selectOption('3')
  await expect(page).toHaveURL(/level=3/)
  await expect(page.getByRole('status').filter({ hasText: '문항' })).toHaveText(`${hardCount}문항`)
  await expect(list.getByLabel('난이도 어려움')).toHaveCount(hardCount)
  await expect(list.getByLabel('난이도 쉬움')).toHaveCount(0)
})

test('runs a timed mock exam without feedback, resumes it and reports after time runs out', async ({ page }) => {
  await page.clock.install()
  await page.goto('./#/mock')
  await expect(page.getByRole('heading', { name: '모의고사', level: 1 })).toBeVisible()
  await expect(page.getByText('아직 끝낸 모의고사가 없어요.')).toBeVisible()
  await page.getByRole('radio', { name: /미니/ }).check()
  await page.getByRole('button', { name: /미니 모의고사 시작/ }).click()

  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('timer', { name: '남은 시간' })).toContainText('35:00')
  await expect(page.getByText('1', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: '건너뛰기' })).toHaveCount(0)
  await expect(page.getByLabel(/^난이도 /)).toHaveCount(0)

  await page.locator('.study-answers input').first().check()
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: /입니다$/ })).toHaveCount(0)
  await expect(page.locator('.study-progress strong')).toHaveText('2')

  await page.reload()
  await expect(page.locator('.study-progress strong')).toHaveText('2')
  await page.clock.fastForward('36:00')

  await expect(page).toHaveURL(/\/#\/results\//)
  await expect(page.getByRole('heading', { name: /모의고사 리포트/ })).toBeVisible()
  await expect(page.getByText('합격 예측이 아닙니다', { exact: false })).toBeVisible()
  await expect(page.getByRole('img', { name: /부분점수 득점률/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: '문항 확인', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: '연습 결과' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'NCSBN 출제 영역별 득점률 (낮은 순)' })).toBeVisible()
  await page.locator('.study-mock-tabs label', { hasText: '분야' }).click()
  await expect(page.getByRole('region', { name: '분야별 득점률 (낮은 순)' })).toBeVisible()
  await page.locator('.study-mock-tabs label', { hasText: '난이도' }).click()
  await expect(page.getByRole('region', { name: '난이도별 득점률' })).toBeVisible()

  await page.goto('./#/mock')
  await expect(page.getByRole('heading', { name: '지난 모의고사' })).toBeVisible()
  await expect(page.locator('.mock-history li')).toHaveCount(1)
})

async function vaultFixture(password: string, compression: 'gzip' | 'none' = 'none') {
  const payload = {
    version: 1, builtAt: '2026-12-20T00:00:00.000Z',
    categories: [{ id: 'cat-x', label: '테스트 분야' }],
    topics: [
      { id: 't1', categoryId: 'cat-x', title: '가상 주제 하나', englishTitle: 'Fixture One', summary: '요약', occurrences: [{ raw: 'x', date: '2030-01-05' }] },
      { id: 't2', categoryId: 'cat-x', title: '가상 주제 둘', englishTitle: 'Fixture Two', summary: '', occurrences: [] },
    ],
    recalls: [{ id: 'r1', source: '테스트 복기', date: '2030-01-05', place: null, title: '가상 복기 항목', category: '기타' }],
  }
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const iterations = 1000
  const base = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  const key = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const plain = compression === 'gzip' ? gzipSync(JSON.stringify(payload)) : new TextEncoder().encode(JSON.stringify(payload))
  const data = new Uint8Array(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain))
  return JSON.stringify({ v: 1, compression, iterations, salt: salt.toString('base64'), iv: iv.toString('base64'), data: Buffer.from(data).toString('base64') })
}

test('locks the past-exam collection behind a password and opens it only in memory', async ({ page }) => {
  const body = await vaultFixture('fixture-pass-2030')
  await page.route('**/past-exams.enc.json', (route) => route.fulfill({ contentType: 'application/json', body }))
  await page.goto('./#/past-exams')
  await expect(page.getByRole('heading', { name: /비밀번호로 잠겨 있어요/ })).toBeVisible()
  await expect(page.locator('main')).not.toContainText('가상 주제')

  await page.locator('#past-password').fill('wrong-password')
  await page.getByRole('button', { name: '열기' }).click()
  await expect(page.getByRole('alert')).toContainText('비밀번호가 맞지 않아요')

  await page.locator('#past-password').fill('fixture-pass-2030')
  await page.getByRole('button', { name: '열기' }).click()
  await expect(page.getByRole('region', { name: '2030년 1월', exact: true })).toBeVisible()
  await expect(page.getByText('가상 주제 하나')).toBeVisible()
  // Calendar: the latest record day is picked; year view and the date picker move around.
  await expect(page.getByRole('heading', { name: /2030년 1월 5일/ })).toBeVisible()
  await page.getByRole('radiogroup', { name: '달력 단위' }).getByText('년').click()
  await expect(page.getByRole('region', { name: '2030년', exact: true })).toContainText('1월')
  await page.getByRole('button', { name: /1월 5일 · 주제 1개 · 복기 1개/ }).click()
  await expect(page.getByRole('heading', { name: /2030년 1월 5일/ })).toBeVisible()
  await page.getByLabel('날짜 고르기').fill('2030-02-10')
  await expect(page.getByText('이 날은 기록이 없어요.')).toBeVisible()
  await page.getByRole('button', { name: '최근 기록일' }).click()
  await expect(page.getByText('가상 복기 항목')).toBeVisible()
  await page.locator('.past-view-tabs label', { hasText: '분야별' }).click()
  await expect(page.getByRole('region', { name: '테스트 분야' })).toContainText('가상 주제 둘')
  await page.locator('.past-view-tabs label', { hasText: '달력' }).click()
  await page.getByPlaceholder(/주제·약물·질환 검색/).fill('둘')
  await expect(page.getByText('가상 주제 하나')).toHaveCount(0)
  await expect(page.getByText('가상 주제 둘')).toBeVisible()
  await page.locator('.past-view-tabs label', { hasText: '복기 글' }).click()
  await page.getByPlaceholder(/주제·약물·질환 검색/).fill('')
  await expect(page.getByText('가상 복기 항목')).toBeVisible()

  // Nothing is stored: reloading asks again.
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).not.toContain('가상')
  await page.reload()
  await expect(page.getByRole('heading', { name: /비밀번호로 잠겨 있어요/ })).toBeVisible()

  // Files encrypted by the first version (gzip inside) still open.
  const gzipped = await vaultFixture('fixture-pass-2030', 'gzip')
  await page.unroute('**/past-exams.enc.json')
  await page.route('**/past-exams.enc.json', (route) => route.fulfill({ contentType: 'application/json', body: gzipped }))
  await page.locator('#past-password').fill('fixture-pass-2030')
  await page.getByRole('button', { name: '열기' }).click()
  // The view in the URL (복기 글) is kept across the reload.
  await expect(page.getByText('가상 복기 항목')).toBeVisible()
})

test('review-mode mock exam flags, moves back and submits everything after a final check', async ({ page }) => {
  await page.goto('./#/mock')
  await page.getByRole('radio', { name: /검토 모드/ }).check()
  await page.getByRole('button', { name: /미니 모의고사 시작/ }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('button', { name: '답 제출' })).toHaveCount(0)

  await page.locator('.study-answers input').first().check()
  await page.getByRole('button', { name: /표시$/ }).click()
  await expect(page.getByRole('button', { name: /표시 해제/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '다음 →' }).click()
  await expect(page.locator('.study-progress strong')).toHaveText('2')
  await page.getByRole('button', { name: '← 이전' }).click()
  await expect(page.locator('.study-progress strong')).toHaveText('1')
  await expect(page.locator('.study-answers input').first()).toBeChecked()

  await page.getByRole('button', { name: /문항 목록 · 답함 1\// }).click()
  await page.getByRole('button', { name: '제출 전 검토로' }).click()
  await expect(page.getByRole('heading', { name: '제출 전 검토' })).toBeVisible()
  await expect(page.getByRole('button', { name: '1번 답함 표시함' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: '아직 풀지 않았어요' })).toBeVisible()
  await page.getByRole('button', { name: '안 푼 문항으로' }).click()
  await expect(page.locator('.study-progress strong')).toHaveText('2')
  await page.getByRole('button', { name: /문항 목록/ }).click()
  await page.getByRole('button', { name: '제출 전 검토로' }).click()
  await page.getByRole('button', { name: '최종 제출' }).click()
  await expect(page.getByRole('alert')).toContainText('0점 처리돼요')
  await page.getByRole('button', { name: '그래도 최종 제출' }).click()

  await expect(page).toHaveURL(/\/#\/results\//)
  await expect(page.getByRole('region', { name: 'NCSBN 출제 영역별 득점률 (낮은 순)' })).toBeVisible()
  await page.getByRole('button', { name: /약한 영역 집중 연습/ }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  await expect(page.getByRole('button', { name: '답 제출' })).toBeVisible()
})

test('filters the bank by NCSBN client need area', async ({ page }) => {
  const pharmCount = all.filter(({ clientNeed }) => clientNeed === 'pharmacological').length
  await page.goto('./')
  await page.getByRole('combobox', { name: '출제 영역' }).selectOption('pharmacological')
  await expect(page).toHaveURL(/need=pharmacological/)
  await expect(page.getByRole('status').filter({ hasText: '문항' })).toHaveText(`${pharmCount}문항`)
})

test('study analytics splits volume and score by area and links to practice', async ({ page }) => {
  await page.goto('./#/stats')
  await expect(page.getByRole('heading', { name: '아직 푼 문제가 없어요' })).toBeVisible()
  const recommend = page.getByRole('region', { name: '다음에 풀 문제 추천' })
  await expect(recommend).toContainText('8개 출제 영역 고루 10문항')

  await page.goto('./')
  await page.getByRole('combobox', { name: '출제 영역' }).selectOption('pharmacological')
  await page.getByRole('combobox', { name: '문제 수' }).selectOption('5')
  await page.getByRole('button', { name: '연습 시작' }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
  for (let index = 0; index < 5; index++) {
    await expect(page.locator('.study-progress strong')).toHaveText(String(index + 1))
    await page.locator('.study-option input').first().check()
    await expect(page.getByRole('button', { name: '답 제출' })).toBeEnabled()
    await page.getByRole('button', { name: '답 제출' }).click()
    await page.getByRole('button', { name: index < 4 ? '다음 문제' : '결과 보기' }).click()
  }
  await expect(page).toHaveURL(/\/#\/results\//)

  await page.goto('./#/stats')
  await expect(page.getByRole('region', { name: '요약' })).toContainText('5')
  await expect(page.getByRole('img', { name: /문항별 최근 결과/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /출제 영역별 푼 문항/ })).toHaveAttribute('aria-label', /약물·비경구 요법 5/)
  await expect(recommend.getByRole('listitem').first()).toBeVisible()
  const rows = page.getByRole('list', { name: '출제 영역별 득점률' })
  const pharm = rows.getByRole('listitem').filter({ hasText: '약물·비경구 요법' })
  await expect(pharm).toContainText('푼 문항 5/')
  await expect(pharm.locator('.stats-verdict')).not.toContainText('아직 판단하기 일러요')
  await page.locator('.stats-tabs label', { hasText: '난이도' }).click()
  await expect(page.getByRole('radio', { name: '난이도' })).toBeChecked()
  await expect(page.getByRole('list', { name: '난이도별 득점률' }).getByRole('listitem')).toHaveCount(3)
  await page.getByRole('radio', { name: '최근 7일' }).check()
  await expect(page.getByRole('region', { name: '요약' })).toContainText('5')
  await page.locator('.stats-tabs label', { hasText: '출제 영역' }).click()
  await pharm.getByRole('button', { name: '연습' }).click()
  await expect(page).toHaveURL(/\/#\/quiz\//)
})
