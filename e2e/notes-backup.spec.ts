import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { single } from './practice-fixtures'

test('keeps a wrong-answer note, lists it, and carries it through a backup into a fresh browser', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('searchbox', { name: '문제 검색' }).fill(single.query)
  await page.getByRole('button', { name: '연습 시작' }).click()
  await page.getByText(single.wrong, { exact: true }).click()
  await page.getByRole('button', { name: '답 제출' }).click()
  await expect(page.getByRole('heading', { name: '오답입니다' })).toBeVisible()
  // A small love note and quote appear after a miss.
  await expect(page.getByRole('complementary', { name: '응원 한마디' })).toContainText('—')

  // The note editor opens by itself after a wrong answer.
  const note = page.getByLabel('오답 노트 내용')
  await note.fill('호흡곤란은 평소와 비교하는 질문으로 사정')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('저장했어요.')).toBeVisible()
  await page.getByRole('button', { name: '결과 보기' }).click()

  await page.getByRole('button', { name: '오답·북마크', exact: true }).click()
  await expect(page.locator('.review-note-preview')).toContainText('평소와 비교하는 질문')
  await page.getByRole('button', { name: '오답 노트', exact: true }).click()
  await expect(page).toHaveURL(/tab=notes/)
  await expect(page.getByRole('list', { name: '오답 노트 문항' }).getByRole('listitem')).toHaveCount(1)
  await expect(page.getByLabel('내 메모 내용')).toHaveValue('호흡곤란은 평소와 비교하는 질문으로 사정')

  await page.getByRole('button', { name: '내 학습 분석', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '기록 내보내기 (JSON)' }).click()
  const file = await (await download).path()
  const backup = JSON.parse(await readFile(file, 'utf8'))
  expect(Object.values(backup.notes)).toHaveLength(1)

  // A new device: wipe this browser's records, then import the file.
  await page.evaluate(async () => {
    localStorage.clear()
    await new Promise((resolve) => { const request = indexedDB.deleteDatabase('nclex-test-study'); request.onsuccess = request.onerror = request.onblocked = resolve })
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: '아직 푼 문제가 없어요' })).toBeVisible()
  await page.getByLabel('기록 가져오기 (JSON)').setInputFiles(file)
  await expect(page.getByRole('status').filter({ hasText: '가져왔어요' })).toContainText('풀이 1개')
  await expect(page.getByRole('status').filter({ hasText: '가져왔어요' })).toContainText('메모 1개')
  await expect(page.getByRole('region', { name: '요약' })).toContainText('1')

  // Importing the same file again adds nothing.
  await page.getByLabel('기록 가져오기 (JSON)').setInputFiles(file)
  await expect(page.getByRole('status').filter({ hasText: '가져왔어요' })).toContainText('풀이 0개')
})

test('lets the learner turn recommendation reasons off or first and remembers it', async ({ page }) => {
  await page.goto('./#/stats')
  const recommend = page.getByRole('region', { name: '다음에 풀 문제 추천' })
  await recommend.getByText('추천 설정').click()
  await recommend.getByRole('radiogroup', { name: '복습 시기 비중' }).getByText('우선').click()
  await recommend.getByRole('combobox').selectOption('5')
  await expect(recommend).toContainText('8개 출제 영역 고루 5문항')
  await page.reload()
  await page.getByRole('region', { name: '다음에 풀 문제 추천' }).getByText('추천 설정').click()
  await expect(page.getByRole('radiogroup', { name: '복습 시기 비중' }).getByRole('radio', { name: '우선' })).toBeChecked()
  await expect(page.getByRole('region', { name: '다음에 풀 문제 추천' })).toContainText('5문항')
})
