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
import ocrAdultA from '../src/content/expansion-ocr-adult-a.json' with { type: 'json' }
import ocrAdultB from '../src/content/expansion-ocr-adult-b.json' with { type: 'json' }
import ocrMaternity from '../src/content/expansion-ocr-maternity.json' with { type: 'json' }
import ocrPediatrics from '../src/content/expansion-ocr-pediatrics.json' with { type: 'json' }
import ocrPharm from '../src/content/expansion-ocr-pharm.json' with { type: 'json' }
import ocrPsychMgmt from '../src/content/expansion-ocr-psych-mgmt.json' with { type: 'json' }
import ocrFundComm from '../src/content/expansion-ocr-fund-comm.json' with { type: 'json' }
import sourcedAdultFund from '../src/content/expansion-sourced-adult-fund.json' with { type: 'json' }
import sourcedFamilyPsych from '../src/content/expansion-sourced-family-psych.json' with { type: 'json' }
import recallTopics from '../src/content/expansion-recall-topics.json' with { type: 'json' }
import studyGaps from '../src/content/expansion-study-gaps.json' with { type: 'json' }
import naxlexGaps from '../src/content/expansion-naxlex-gaps.json' with { type: 'json' }
import gapAdult from '../src/content/expansion-gap-adult.json' with { type: 'json' }
import gapFamily from '../src/content/expansion-gap-family.json' with { type: 'json' }
import gapCare from '../src/content/expansion-gap-care.json' with { type: 'json' }
import highYield from '../src/content/expansion-high-yield.json' with { type: 'json' }
import moreAdult from '../src/content/expansion-more-adult.json' with { type: 'json' }
import moreMixed from '../src/content/expansion-more-mixed.json' with { type: 'json' }
import talkA from '../src/content/expansion-talk-a.json' with { type: 'json' }
import talkB from '../src/content/expansion-talk-b.json' with { type: 'json' }
import talkC from '../src/content/expansion-talk-c.json' with { type: 'json' }
import talkD from '../src/content/expansion-talk-d.json' with { type: 'json' }
import nextAdult from '../src/content/expansion-next-adult.json' with { type: 'json' }
import nextFamily from '../src/content/expansion-next-family.json' with { type: 'json' }
import nextCare from '../src/content/expansion-next-care.json' with { type: 'json' }
import nextPharm from '../src/content/expansion-next-pharm.json' with { type: 'json' }

export const newPractice = [...adult, ...family, ...safety, ...pdf, ...clinical,
  ...systemsAdult, ...systemsFamily, ...systemsPsychPharm, ...systemsSafetyCare,
  ...ocrAdultA, ...ocrAdultB, ...ocrMaternity, ...ocrPediatrics, ...ocrPharm, ...ocrPsychMgmt, ...ocrFundComm,
  ...sourcedAdultFund, ...sourcedFamilyPsych, ...recallTopics, ...studyGaps, ...naxlexGaps,
  ...gapAdult, ...gapFamily, ...gapCare, ...highYield, ...moreAdult, ...moreMixed, ...talkA, ...talkB, ...talkC, ...talkD,
  ...nextAdult, ...nextFamily, ...nextCare, ...nextPharm]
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
