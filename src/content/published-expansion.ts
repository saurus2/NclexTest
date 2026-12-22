import adult from './expansion-adult.json'
import family from './expansion-family.json'
import safety from './expansion-safety.json'
import pdf from './expansion-pdf.json'
import clinical from './expansion-clinical.json'
import systemsAdult from './expansion-systems-adult.json'
import systemsFamily from './expansion-systems-family.json'
import systemsPsychPharm from './expansion-systems-psych-pharm.json'
import systemsSafetyCare from './expansion-systems-safety-care.json'
import ocrAdultA from './expansion-ocr-adult-a.json'
import ocrAdultB from './expansion-ocr-adult-b.json'
import ocrMaternity from './expansion-ocr-maternity.json'
import ocrPediatrics from './expansion-ocr-pediatrics.json'
import ocrPharm from './expansion-ocr-pharm.json'
import ocrPsychMgmt from './expansion-ocr-psych-mgmt.json'
import ocrFundComm from './expansion-ocr-fund-comm.json'
import sourcedAdultFund from './expansion-sourced-adult-fund.json'
import sourcedFamilyPsych from './expansion-sourced-family-psych.json'
import recallTopics from './expansion-recall-topics.json'
import studyGaps from './expansion-study-gaps.json'
import naxlexGaps from './expansion-naxlex-gaps.json'
import highYield from './expansion-high-yield.json'
import gapCare from './expansion-gap-care.json'
import gapFamily from './expansion-gap-family.json'
import gapAdult from './expansion-gap-adult.json'
import moreAdult from './expansion-more-adult.json'
import moreMixed from './expansion-more-mixed.json'
import talkA from './expansion-talk-a.json'
import talkB from './expansion-talk-b.json'
import talkC from './expansion-talk-c.json'
import talkD from './expansion-talk-d.json'
import nextAdult from './expansion-next-adult.json'
import nextFamily from './expansion-next-family.json'
import nextCare from './expansion-next-care.json'
import nextPharm from './expansion-next-pharm.json'

const collections = [
  { title: '성인·약리·정신간호 추가 연습', entries: adult },
  { title: '모성·아동·간호관리 추가 연습', entries: family },
  { title: '기본간호와 지역사회 안전 추가 연습', entries: safety },
  { title: '시험 직전 PDF에서 확장한 개념', entries: pdf },
  { title: '고빈도 임상 판단 연습', entries: clinical },
  { title: '성인간호 계통별 핵심', entries: systemsAdult },
  { title: '아동·모성간호 핵심', entries: systemsFamily },
  { title: '정신간호·약리 고위험', entries: systemsPsychPharm },
  { title: '감염·관리·지역사회 핵심', entries: systemsSafetyCare },
  { title: '성인 심폐·소화·신장 보강', entries: ocrAdultA },
  { title: '성인 내분비·신경 보강', entries: ocrAdultB },
  { title: '모성간호 빈출 보강', entries: ocrMaternity },
  { title: '아동간호 빈출 보강', entries: ocrPediatrics },
  { title: '약리 빈출 보강', entries: ocrPharm },
  { title: '정신간호·관리 보강', entries: ocrPsychMgmt },
  { title: '기본간호·지역사회 보강', entries: ocrFundComm },
  { title: '성인·기본간호 추가', entries: sourcedAdultFund },
  { title: '모성·아동·정신 추가', entries: sourcedFamilyPsych },
  { title: '임상 주제 보강', entries: recallTopics },
  { title: '약리·계통 핵심 보강', entries: studyGaps },
  { title: '시술·감각기·모성·아동 보강', entries: naxlexGaps },
  { title: '성인 계통 심화', entries: gapAdult },
  { title: '모성·아동 심화', entries: gapFamily },
  { title: '정신·안전·관리 심화', entries: gapCare },
  { title: '자주 나오는 주제 모음', entries: highYield },
  { title: '빈출 성인·약리 추가', entries: moreAdult },
  { title: '빈출 모성·아동·관리 추가', entries: moreMixed },
  { title: '핵심 주제 보강 1', entries: talkA },
  { title: '핵심 주제 보강 2', entries: talkB },
  { title: '핵심 주제 보강 3', entries: talkC },
  { title: '핵심 주제 보강 4', entries: talkD },
  { title: '사정·환자 교육 추가 연습', entries: [...nextAdult, ...nextFamily, ...nextCare, ...nextPharm] },
]

export const expandedEntries = collections.flatMap(({ entries }) => entries)

export const expandedReviewGroups = collections.map(({ title, entries }) => ({
  title,
  topicIds: entries.map(({ concept }) => concept.id),
}))
