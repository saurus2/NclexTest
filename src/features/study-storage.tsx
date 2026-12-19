import { useEffect, useState } from 'react'

type StorageStatus = 'checking' | 'available' | 'requesting' | 'persistent' | 'denied' | 'unsupported' | 'error'

const messages: Record<StorageStatus, string> = {
  checking: '저장 상태를 확인하고 있어요.',
  available: '기록을 자동 정리에서 보호하도록 브라우저에 요청할 수 있어요.',
  requesting: '브라우저에 기록 보호를 요청하고 있어요.',
  persistent: '브라우저에서 자동 정리로부터 기록을 보호하도록 설정했어요.',
  denied: '브라우저가 기록 보호를 허용하지 않았어요. 기본 저장은 계속돼요.',
  unsupported: '이 브라우저에서는 기록 보호를 요청할 수 없어요.',
  error: '기록 보호 상태를 확인하지 못했어요. 다시 요청할 수 있어요.',
}

export function StudyStorage() {
  const [status, setStatus] = useState<StorageStatus>('checking')

  useEffect(() => {
    let current = true
    const storage = navigator.storage
    if (!storage?.persisted || !storage.persist) {
      setStatus('unsupported')
      return
    }
    void storage.persisted().then(
      (persistent) => { if (current) setStatus(persistent ? 'persistent' : 'available') },
      () => { if (current) setStatus('error') },
    )
    return () => { current = false }
  }, [])

  async function protectRecords() {
    setStatus('requesting')
    try {
      const persistent = await navigator.storage.persist()
      setStatus(persistent ? 'persistent' : 'denied')
    } catch {
      setStatus('error')
    }
  }

  const canRequest = status === 'available' || status === 'requesting' || status === 'denied' || status === 'error'
  return (
    <section className="study-record-storage" aria-labelledby="study-record-storage-heading">
      <h2 id="study-record-storage-heading">기기 학습 기록</h2>
      <p>답안, 풀이 결과, 북마크는 현재 기기의 이 브라우저에 저장됩니다. 브라우저에서 사이트 데이터를 직접 지우면 기록도 삭제됩니다.</p>
      <p role="status">{messages[status]}</p>
      {canRequest && (
        <button
          className="study-button study-button-secondary"
          type="button"
          disabled={status === 'requesting'}
          onClick={() => { void protectRecords() }}
        >기록 보호 요청</button>
      )}
    </section>
  )
}
