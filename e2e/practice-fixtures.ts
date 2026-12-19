import questions from '../src/content/published-questions.json' with { type: 'json' }

const [copd, postoperative] = questions

export const single = {
  topic: 'COPD 증상 사정',
  query: 'COPD symptom',
  stem: copd.stem,
  explanation: copd.explanation,
  correct: copd.options[2].text,
  wrong: copd.options[0].text,
}

export const multiple = {
  topic: '수술 후 호흡 관리',
  query: 'postoperative breathing',
  stem: postoperative.stem,
  explanation: postoperative.explanation,
  first: postoperative.options[0].text,
  second: postoperative.options[3].text,
}
