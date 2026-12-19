import adult from './expansion-adult.json'
import family from './expansion-family.json'
import safety from './expansion-safety.json'
import pdf from './expansion-pdf.json'
import clinical from './expansion-clinical.json'

const collections = [
  { title: '성인·약리·정신간호 추가 연습', entries: adult },
  { title: '모성·아동·간호관리 추가 연습', entries: family },
  { title: '기본간호와 지역사회 안전 추가 연습', entries: safety },
  { title: '시험 직전 PDF에서 확장한 개념', entries: pdf },
  { title: '고빈도 임상 판단 연습', entries: clinical },
]

export const expandedEntries = collections.flatMap(({ entries }) => entries)

export const expandedReviewGroups = collections.map(({ title, entries }) => ({
  title,
  topicIds: entries.map(({ concept }) => concept.id),
}))
