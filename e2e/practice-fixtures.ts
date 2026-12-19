import questions from '../src/content/published-questions.json' with { type: 'json' }
import adult from '../src/content/expansion-adult.json' with { type: 'json' }
import family from '../src/content/expansion-family.json' with { type: 'json' }
import safety from '../src/content/expansion-safety.json' with { type: 'json' }
import pdf from '../src/content/expansion-pdf.json' with { type: 'json' }
import clinical from '../src/content/expansion-clinical.json' with { type: 'json' }
import systemsAdult from '../src/content/expansion-systems-adult.json' with { type: 'json' }
import systemsFamily from '../src/content/expansion-systems-family.json' with { type: 'json' }
import systemsPsychPharm from '../src/content/expansion-systems-psych-pharm.json' with { type: 'json' }
import systemsSafetyCare from '../src/content/expansion-systems-safety-care.json' with { type: 'json' }

export const newPractice = [...adult, ...family, ...safety, ...pdf, ...clinical,
  ...systemsAdult, ...systemsFamily, ...systemsPsychPharm, ...systemsSafetyCare]
export const practiceCount = questions.length + newPractice.length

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
