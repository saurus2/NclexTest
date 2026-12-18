import { expect, test } from '@playwright/test'

test('upgrades a v1 study database and indexes existing attempts for review', async ({ page }) => {
  await page.route('**/v1-storage-fixture', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>v1 storage fixture</title>' }),
  )
  await page.goto('./v1-storage-fixture')
  await page.evaluate(async () => {
    const sessionId = 'legacy-study'
    const startedAt = '2026-10-01T00:00:00.000Z'
    const submittedAt = '2026-10-01T00:00:30.000Z'
    const endedAt = '2026-10-01T00:01:00.000Z'
    const items = [
      { id: 'demo-single', optionOrder: ['triangle', 'circle'], draftOptionIds: ['circle'], outcome: 'incorrect' },
      { id: 'demo-multiple', optionOrder: ['two', 'three', 'four'], draftOptionIds: ['two', 'four'], outcome: 'correct' },
    ]

    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('nclex-test-study', 1)
      request.onupgradeneeded = () => {
        const db = request.result
        const sessions = db.createObjectStore('sessions', { keyPath: 'id' })
        const attempts = db.createObjectStore('attempts', { keyPath: ['sessionId', 'itemId'] })
        attempts.createIndex('by-session', 'sessionId')
        db.createObjectStore('metadata')

        sessions.add({
          id: sessionId,
          version: 6,
          bankVersion: 'demo-1',
          status: 'completed',
          currentItemId: 'demo-multiple',
          createdAt: startedAt,
          endedAt,
          items: items.map(({ id, optionOrder, draftOptionIds }) => ({
            id, questionId: id, questionRevision: 1, optionOrder, draftOptionIds, state: 'graded',
          })),
        })
        for (const { id, draftOptionIds, outcome } of items) {
          attempts.add({
            sessionId,
            itemId: id,
            questionId: id,
            questionRevision: 1,
            selectedOptionIds: draftOptionIds,
            outcome,
            submittedAt,
            scoringRuleVersion: 1,
          })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    database.close()
  })

  await page.goto('./#/results/legacy-study')
  await expect(page.getByRole('heading', { name: '연습 결과' })).toBeVisible()
  await expect(page.getByText('50%', { exact: true })).toBeVisible()

  await page.goto('./#/review?tab=incorrect')
  const wrongAnswers = page.getByRole('list', { name: '남은 오답 문항' })
  await expect(wrongAnswers.getByText('제시된 보기에서 세모를 고르세요.')).toBeVisible()
  await expect(wrongAnswers.getByRole('listitem')).toHaveCount(1)
})
