/**
 * Small, warm notes for Jiwon. Shown after a wrong (or partly right) answer and at the end of a set.
 * Quotes are short, well-attributed lines; love notes are one sentence and one emoji, never more.
 */
export interface Quote { text: string; by: string }

export const quotes: readonly Quote[] = [
  { text: '천 리 길도 발밑에서 시작된다.', by: '노자, 『도덕경』' },
  { text: '배우고 때때로 익히면 또한 기쁘지 아니한가.', by: '공자, 『논어』' },
  { text: '잘못하고도 고치지 않는 것, 그것이 진짜 잘못이다.', by: '공자, 『논어』' },
  { text: '하늘이 큰일을 맡기려 할 때는 먼저 마음을 단련시킨다.', by: '맹자' },
  { text: '땅에서 별로 가는 길은 결코 평탄하지 않다.', by: '세네카' },
  { text: '나는 핑계를 대지도, 받아들이지도 않았다. 그것이 내 성공의 비결이다.', by: '플로렌스 나이팅게일' },
  { text: '다시 해 봐. 다시 실패해. 더 잘 실패해.', by: '사뮈엘 베케트' },
  { text: '실패는 더 현명하게 다시 시작할 기회일 뿐이다.', by: '헨리 포드' },
  { text: '일곱 번 넘어져도 여덟 번 일어난다.', by: '칠전팔기' },
  { text: '물방울이 바위를 뚫는 것은 힘이 아니라 꾸준함 때문이다.', by: '수적천석' },
]

export const loveNotes: readonly string[] = [
  '💗 지원아, 틀려도 괜찮아. 이 문제는 이제 지원이 거야.',
  '🌷 하나 더 배웠네. 지금 정말 잘하고 있어.',
  '☕ 잠깐 숨 고르고 가자. 늘 옆에서 응원할게.',
  '🍀 여기서 틀린 만큼 시험장에서는 덜 틀릴 거야.',
  '💌 지원이가 애쓰는 거, 내가 다 알고 있어.',
  '🤍 간호사 지원, 생각만 해도 멋져.',
  '✨ 헷갈린 건 해설 한 번이면 충분해. 화이팅!',
  '🫶 지원이라면 분명 해낼 거야. 언제나 네 편이야.',
  '🌸 조급해하지 마. 천천히, 꾸준히면 충분해.',
  '🌙 오늘 공부한 만큼 꿈에 한 걸음 더 가까워졌어.',
  '🐣 실수는 배우는 중이라는 증거야. 사랑해.',
  '🌈 이 문제 덕분에 지원이가 또 단단해졌어.',
]

export const endNotes: readonly string[] = [
  '💗 오늘도 수고했어, 지원아.',
  '🌷 한 세트 끝! 잠깐 쉬었다 가자.',
  '🫶 꾸준히 하는 지원이가 제일 멋져.',
  '☕ 고생했어. 물 한 잔 마시고 와.',
]

/** Stable for the same question on the same day, different across questions and days. */
export function pick<T>(list: readonly T[], seed: string, day = new Date().toDateString()): T {
  let hash = 0
  for (const char of `${seed}|${day}`) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return list[hash % list.length]
}
