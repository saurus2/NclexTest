import { lazy, Suspense, useState } from 'react'
import { Route, Routes, useNavigate } from 'react-router'
import { BankPage } from './bank-page'
import { ReviewPage } from './review-page'
import { SessionRoute } from './session-page'
import { readStudyBank } from './study-bank'
import { Notice, Screen } from './study-screen'
import { PracticeRoute } from './practice-route'
import { TodayPage } from './today-page'
import { WordHelpProvider } from '../features/vocab/word-help'

const ArchivePage = lazy(() => import('../features/archive-page'))
// Maintainer tools: only in the local dev server, not in the public app.
const PdfStudyPage = import.meta.env.DEV ? lazy(() => import('../features/pdf-study-page')) : null
const SourcesPage = import.meta.env.DEV ? lazy(() => import('../features/sources-page')) : null
const StudyMapPage = lazy(() => import('../features/study-map-page'))
const MockPage = lazy(() => import('../features/mock-page'))
const PastExamsPage = lazy(() => import('../features/past-exams-page'))
const StatsPage = lazy(() => import('../features/stats-page'))
const WordsPage = lazy(() => import('../features/vocab/words-page'))
const QuestionAuthorPage = import.meta.env.DEV ? lazy(() => import('../features/question-author-page')) : null
const MasterStudyPage = import.meta.env.DEV ? lazy(() => import('../features/master-study-page')) : null

function loadBank() {
  try {
    return readStudyBank()
  } catch (error) {
    console.error('Question bank validation failed.', error)
    return null
  }
}

function MissingRoute() {
  const navigate = useNavigate()
  return <Screen view="bank"><Notice onBank={() => navigate('/')}>요청한 화면을 찾을 수 없어요.</Notice></Screen>
}

export function StudyApp() {
  const [bank, setBank] = useState(loadBank)

  if (!bank) {
    return (
      <Screen view="bank">
        <Notice onRetry={() => setBank(loadBank())}>문항 은행을 불러오지 못했어요.</Notice>
      </Screen>
    )
  }

  return (
    <WordHelpProvider questions={bank.practiceQuestions}>
    <Routes>
      <Route path="/" element={<BankPage bank={bank} />} />
      <Route path="/archive" element={(
        <Suspense fallback={<Screen view="archive"><Notice>개념 정리를 불러오는 중이에요.</Notice></Screen>}>
          <ArchivePage bank={bank} />
        </Suspense>
      )} />
      {PdfStudyPage && <Route path="/pdf" element={<Suspense fallback={<Screen view="pdf"><Notice>PDF 학습을 불러오는 중이에요.</Notice></Screen>}><PdfStudyPage /></Suspense>} />}
      <Route path="/study-map" element={<Suspense fallback={<Screen view="map"><Notice>학습 지도를 불러오는 중이에요.</Notice></Screen>}><StudyMapPage bank={bank} /></Suspense>} />
      {SourcesPage && <Route path="/sources" element={<Suspense fallback={<Screen view="sources"><Notice>자료 현황을 불러오는 중이에요.</Notice></Screen>}><SourcesPage /></Suspense>} />}
      {MasterStudyPage && (
        <Route path="/master-source" element={<Suspense fallback={<Screen view="sources"><Notice>로컬 문항 자료를 불러오는 중이에요.</Notice></Screen>}><MasterStudyPage /></Suspense>} />
      )}
      {QuestionAuthorPage && <Route path="/author" element={<Suspense fallback={<Screen view="author"><Notice>문항 제작을 불러오는 중이에요.</Notice></Screen>}><QuestionAuthorPage /></Suspense>} />}
      <Route path="/mock" element={<Suspense fallback={<Screen view="mock"><Notice>모의고사를 불러오는 중이에요.</Notice></Screen>}><MockPage bank={bank} /></Suspense>} />
      <Route path="/past-exams" element={<Suspense fallback={<Screen view="past"><Notice>기출 모음을 불러오는 중이에요.</Notice></Screen>}><PastExamsPage /></Suspense>} />
      <Route path="/stats" element={<Suspense fallback={<Screen view="stats"><Notice>학습 분석을 불러오는 중이에요.</Notice></Screen>}><StatsPage bank={bank} /></Suspense>} />
      <Route path="/quiz/:sessionId" element={<SessionRoute bank={bank} view="quiz" />} />
      <Route path="/results/:sessionId" element={<SessionRoute bank={bank} view="results" />} />
      <Route path="/review" element={<ReviewPage bank={bank} />} />
      <Route path="/today" element={<TodayPage bank={bank} />} />
      <Route path="/practice" element={<PracticeRoute bank={bank} />} />
      <Route path="/words" element={<Suspense fallback={<Screen view="words"><Notice>단어장을 불러오는 중이에요.</Notice></Screen>}><WordsPage bank={bank} /></Suspense>} />
      <Route path="*" element={<MissingRoute />} />
    </Routes>
    </WordHelpProvider>
  )
}
