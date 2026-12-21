/**
 * Small, warm notes for Jiwon after a wrong (or partly right) answer and at the end of a set.
 * Love notes are put together from parts (emoji · opener · comfort · closer), so there are tens of
 * thousands of them; each miss draws a fresh one at random and never the one shown just before.
 * Quotes are short lines with a well-known source only.
 */
export interface Quote { text: string; by: string }

export const quotes: readonly Quote[] = [
  { text: '천 리 길도 발밑에서 시작된다.', by: '노자, 『도덕경』' },
  { text: '배우고 때때로 익히면 또한 기쁘지 아니한가.', by: '공자, 『논어』' },
  { text: '잘못하고도 고치지 않는 것, 그것이 진짜 잘못이다.', by: '공자, 『논어』' },
  { text: '하늘이 큰일을 맡기려 할 때는 먼저 마음을 단련시킨다.', by: '맹자' },
  { text: '땅에서 별로 가는 길은 결코 평탄하지 않다.', by: '세네카' },
  { text: '나는 핑계를 대지도, 받아들이지도 않았다. 그것이 내 성공의 비결이다.', by: '플로렌스 나이팅게일' },
  { text: '간호는 하나의 예술이다.', by: '플로렌스 나이팅게일' },
  { text: '다시 해 봐. 다시 실패해. 더 잘 실패해.', by: '사뮈엘 베케트' },
  { text: '가장 큰 영광은 넘어지지 않는 데 있지 않고, 넘어질 때마다 일어나는 데 있다.', by: '올리버 골드스미스' },
  { text: '실패는 더 현명하게 다시 시작할 기회일 뿐이다.', by: '헨리 포드' },
  { text: '일곱 번 넘어져도 여덟 번 일어난다.', by: '칠전팔기' },
  { text: '물방울이 바위를 뚫는 것은 힘이 아니라 꾸준함 때문이다.', by: '수적천석' },
  { text: '도끼를 갈면 바늘도 만들 수 있다.', by: '마부작침' },
  { text: '꾸준히 하면 산도 옮긴다.', by: '우공이산' },
  { text: '고생 끝에 낙이 온다.', by: '고진감래' },
  { text: '느린 것을 두려워 말고, 멈추는 것을 두려워하라.', by: '중국 속담' },
]

const emojis = ['💗', '🌷', '☕', '🍀', '💌', '🤍', '✨', '🫶', '🌸', '🌙', '🐣', '🌈', '🧸', '🍓', '🌼']
const openers = [
  '지원아,', '우리 지원이,', '사랑하는 지원아,', '지원아 토닥토닥,', '예쁜 지원아,', '지원아 있잖아,',
  '우리 예비 간호사님,', '지원아 걱정 마,', '지원아 기억해,', '멋진 지원아,', '지원아 힘내,', '고생하는 지원아,',
]
const comforts = [
  '틀려도 괜찮아.', '이 문제는 이제 네 거야.', '실수는 배우는 중이라는 증거야.', '여기서 틀린 건 시험장에서 안 틀려.',
  '헷갈린 만큼 더 단단해지고 있어.', '하나 더 배웠으니 오늘도 이득이야.', '지금 틀린 건 연습이라 다행이야.',
  '천천히 가도 정말 잘하고 있어.', '해설 한 번이면 금방 네 것이 될 거야.', '이 정도 실수는 귀여운 편이야.',
  '어려운 문제였어, 고민한 것만으로 멋져.', '어제보다 분명 더 많이 알고 있어.', '한 문제 틀렸다고 달라지는 건 없어.',
  '이렇게 쌓이는 게 실력이야.', '틀린 문제가 제일 좋은 선생님이야.', '포기하지 않는 게 제일 중요해.',
  '조급해하지 않아도 돼.', '모르는 걸 찾았으니 오히려 좋아.', '꿈에 한 걸음 더 가까워졌어.', '지금 이 노력, 꼭 보답받을 거야.',
]
const closers = [
  '늘 응원해.', '언제나 네 편이야.', '사랑해.', '내가 옆에 있을게.', '잠깐 쉬었다 가자.', '물 한 잔 마시고 하자.',
  '오늘도 고마워.', '정말 자랑스러워.', '끝까지 함께할게.', '힘내, 사랑해.', '넌 해낼 거야.', '지금도 충분해.',
  '같이 가자.', '고생 많았어.', '꼭 안아 주고 싶다.',
]

export const loveNoteCount = emojis.length * openers.length * comforts.length * closers.length

export const endNotes: readonly string[] = [
  '💗 오늘도 수고했어, 지원아.', '🌷 한 세트 끝! 잠깐 쉬었다 가자.', '🫶 꾸준히 하는 지원이가 제일 멋져.',
  '☕ 고생했어. 물 한 잔 마시고 와.', '🌙 오늘 한 만큼 꿈이 가까워졌어.', '🍓 다 풀었다! 지원이 최고야.',
  '🧸 수고했어. 꼭 안아 주고 싶다.', '✨ 오늘의 지원이도 정말 멋졌어.',
]

type Random = () => number
const any = <T,>(list: readonly T[], random: Random) => list[Math.floor(random() * list.length) % list.length]

export function composeLoveNote(random: Random = Math.random) {
  return `${any(emojis, random)} ${any(openers, random)} ${any(comforts, random)} ${any(closers, random)}`
}

let last = { note: '', quote: '', end: '' }

/** A fresh note and quote, never the same as the last ones shown. */
export function randomCheer(random: Random = Math.random): { note: string; quote: Quote } {
  let note = composeLoveNote(random)
  for (let tries = 0; note === last.note && tries < 10; tries += 1) note = composeLoveNote(random)
  let quote = any(quotes, random)
  for (let tries = 0; quote.text === last.quote && tries < 10; tries += 1) quote = any(quotes, random)
  last = { ...last, note, quote: quote.text }
  return { note, quote }
}

export function randomEndNote(random: Random = Math.random) {
  let note = any(endNotes, random)
  for (let tries = 0; note === last.end && tries < 10; tries += 1) note = any(endNotes, random)
  last = { ...last, end: note }
  return note
}
