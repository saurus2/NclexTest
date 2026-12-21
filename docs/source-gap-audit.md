# 학습 자료 대비 문제은행 공백 점검

2026년 12월 20일 기준이며, 커밋 `7d98e64` 시점의 공개 문제은행 381문항을 대상으로 했다. 작업 폴더의 로컬 학습 자료 가운데 아직 문항 주제 선정에 쓰지 않은 자료가 있는지 확인했다. 이어서 그 자료에서 중요하게 다루는데 공개 문제은행에 문항이 없는 주제를 골랐다.

- 이 문서에는 **주제 이름만** 적는다. 자료의 문장, 문항, 보기, 해설은 옮기지 않았다.
- 실제 시험 복기 내용, 응시 날짜, 응시 장소, 시판 교재 이름은 적지 않는다. 자료는 아래의 일반 명칭(로컬 자료 A~L)으로만 부른다.
- 새 문항은 지금까지처럼 공개 출처를 근거로 새로 쓰고 `origin: "web"`으로 기록한다. 이 목록은 주제를 고르는 데만 쓴다.

## 점검 방법

1. 커밋 기록과 README에서 이전 회차마다 주제 선정에 쓴 자료를 확인했다.
2. 텍스트가 있는 PDF는 추출된 텍스트를 읽었다. 이미지로만 된 PDF는 몇 쪽만 맥 내장 OCR로 확인했다(외부 전송 없음).
3. 공개 문제은행 JSON 전체(개념, 문항, 해설, 영어 번역)를 한·영 용어로 검색해, 주제마다 다루는 문항이 있는지 확인했다. 다른 주제의 해설에 한 줄 언급만 있는 경우는 공백으로 봤다.
4. 여러 자료에 반복해서 나오거나, 응시 후기 모음에서 여러 달에 걸쳐 나온 주제를 **높음**으로 표시했다.

## 자료별 처리 현황

| 자료 | 형태 | 상태 | 근거 |
|---|---|---|---|
| 로컬 자료 A · 주제 카드 아카이브 HTML (276카드) | HTML | 처리됨 | `extract_archive.py`로 로컬 개념 정리 화면에 연결, `7f25c94`에서 공백 주제 66개 공개 |
| 로컬 자료 B · 종합 문항 은행 HTML (218문항) | HTML | 처리됨 | 로컬 자료 현황 화면에서 218문항 확인, `7f25c94` 공백 주제 선정에 사용 |
| 로컬 자료 C · 전범위 강의 PDF (1,337쪽) | 스캔 PDF | 처리됨 | 전 쪽 OCR 후 `9cc1300`에서 113개 개념 공개 |
| 로컬 자료 D · 시험 직전 요약 PDF 2종 (각 10쪽) | 텍스트 PDF | 처리됨 | 표시 있는 판은 `extract_pdf_study.swift`로 PDF 학습 화면에 연결. 표시 없는 판도 본문이 같다(텍스트 일치 확인) |
| 로컬 자료 E · 강의 통합본 PDF (382쪽) | 텍스트 PDF | 처리됨 | `e0e6c76` 공백 주제 선정에 사용 |
| 로컬 자료 F · 응시 후기 주제 모음 PDF (198쪽) | 텍스트 PDF | 일부 처리 | `e0e6c76`에서 여러 달 반복 주제를 우선 반영했다. 로컬 전용 기출 모음 화면에도 들어 있다. 2개월 이상 나온 주제 중 아래 공백이 남아 있다 |
| 로컬 자료 G · 약리 요약 PDF 4종 | 텍스트 PDF | 처리됨 | `e0e6c76` 약리 26문항 |
| 로컬 자료 H · 회차별 문제 정리 PDF 2종 | 텍스트 PDF | 처리됨 | `e8e28ce` 주제 573개 대조 후 31문항 |
| 로컬 자료 I · 분야별 문항 HTML 3종 (731문항, 같은 파일 1개 중복) | HTML | **처리 안 됨** | 이전 회차 어디에도 쓰이지 않았다. 목차의 주제 731개를 이번에 대조했다 |
| 로컬 자료 J · 시험 전날 총정리 PDF (420주제, 197쪽) | 대부분 이미지 PDF | **처리 안 됨** | 텍스트가 있는 쪽은 30쪽(27개 주제)뿐이고 169쪽은 이미지다. 이전 회차에서 "대부분 이미지"로 보고 제외했다. 이번에는 9쪽만 OCR로 확인했다 |
| 로컬 자료 K · 개인 응시 후기 글과 짧은 후기 PDF | 텍스트 | 일부 처리 | `14ca1ab`에서 17문항 공개. 후기 주제 대부분은 은행에 있다. 4개 주제가 남아 있다(아래 관리·성인 표) |
| 로컬 자료 L · 출제 경향 화면 캡처 이미지 2장 | 이미지 | 주제 목록 아님 | 다른 서비스의 화면 캡처다. 주제 몇 개(유방암, 윤리 원칙, 수두 등)만 보여 근거로 함께 표시했다 |

정리하면 13종 가운데 9종은 이미 처리됐고(일부 처리 2종 포함), **로컬 자료 I와 J는 처리되지 않았다**. J를 제대로 쓰려면 이미지 169쪽을 OCR해야 한다.

## 공백 주제 40개

우선순위: **높음** = 여러 자료에 반복되고, 처리 안 된 자료(I·J)나 응시 후기 모음(F·K·L)에도 나오는 주제. **중간** = 세 곳 이상에 나오는 핵심 주제. **낮음** = 범위가 좁은 주제.

### 성인 (12)

| # | 주제 (한 / 영) | 근거 자료 | 우선순위 |
|---|---|---|---|
| 1 | 급성 관상동맥증후군 감별(불안정형 협심증·NSTEMI·STEMI)과 초기 처치 / Differentiating ACS and initial treatment | B·C·D·F·H·I·J | 높음 |
| 2 | 동맥·정맥 질환 감별(말초동맥질환 vs 심부정맥혈전증 vs 만성 정맥부전·하지정맥류) / PAD vs DVT vs chronic venous insufficiency | A·B·C·F·I·J | 높음 |
| 3 | 상심실성 빈맥, 아데노신, 동기화 심율동전환 / SVT, adenosine and synchronized cardioversion | A·B·C·D·E·F·G·H·I | 높음 |
| 4 | 갑상선절제술 후 기도·출혈 관찰, 방사성 요오드 치료와 섭취 검사 / Post-thyroidectomy airway and RAI therapy and uptake test | A·C·D·E·F·H·I | 높음 |
| 5 | 삼차신경 운동 기능(저작근) 사정과 뇌신경 검사, 벨마비 / Trigeminal motor and cranial nerve assessment, Bell palsy | B·C·D·F·H·I·J·K | 높음 |
| 6 | 치매의 일몰 증후군과 배회, donepezil / Sundowning, wandering and donepezil in dementia | A·B·C·F·I | 높음 |
| 7 | 과민성 대장증후군 / Irritable bowel syndrome | C·E·F·H·J | 높음 |
| 8 | 근무력증 위기 vs 콜린성 위기, pyridostigmine 투여 시간과 피할 약 / Myasthenic vs cholinergic crisis | A·B·C·F·I·J | 중간 |
| 9 | 좌심부전 vs 우심부전, 급성 폐부종 응급 간호 / Left vs right heart failure, acute pulmonary edema | B·C·D·F·I | 중간 |
| 10 | 흡입 손상과 Parkland 수액 공식 / Inhalation injury and the Parkland formula | B·C·D·F·I | 중간 |
| 11 | 위식도역류질환·열공탈장 식이와 체위 / GERD and hiatal hernia diet and positioning | A·C·D·E·F·G·H | 중간 |
| 12 | 회장도관(요루) 관리 / Ileal conduit (urostomy) care | C·F·J | 중간 |

### 모성 (6)

| # | 주제 (한 / 영) | 근거 자료 | 우선순위 |
|---|---|---|---|
| 13 | 유방암 위험요인, 유방절제·보존술·재건술 후 간호, tamoxifen / Breast cancer risk, mastectomy and reconstruction care, tamoxifen | A·B·C·D·F·H·I·J·L | 높음 |
| 14 | 폐경 증상과 교육, 중년 무월경의 임신 가능성 감별 / Menopause teaching and amenorrhea in midlife | A·B·C·F·I·J | 높음 |
| 15 | 자궁수축제 금기(carboprost와 천식, misoprostol) / Uterotonic contraindications | A·B·C·D·F·G·H·I | 중간 |
| 16 | 융모막 융모 생검과 수축자극검사 해석 / Chorionic villus sampling and contraction stress test | A·B·C·F·H·I | 중간 |
| 17 | 자궁 파열 징후와 산후 자궁내막염 / Uterine rupture and postpartum endometritis | A·B·C·E·F·G·H·I | 중간 |
| 18 | 모유수유 금기(HIV 등)와 모유·분유 보관 / Breastfeeding contraindications and milk storage | F·I | 중간 |

### 아동 (4)

| # | 주제 (한 / 영) | 근거 자료 | 우선순위 |
|---|---|---|---|
| 19 | 구순열 수술 후 간호(봉합선 보호, 팔꿈치 보호대) / Care after cleft lip repair | B·C·D·F·H·I | 높음 |
| 20 | 수두 등 소아 전염병의 등교·격리 해제 기준, 볼거리 / Return to school after chickenpox; mumps | C·F·I·L | 높음 |
| 21 | 아프가 점수와 신생아 광선요법 간호 / Apgar score and neonatal phototherapy | A·B·C·F·H·I | 중간 |
| 22 | 영유아 발달 이정표, 배변 훈련 준비, 카시트 안전 / Milestones, toilet-training readiness, car seats | A·B·C·F·H·I | 중간 |

### 정신 (3)

| # | 주제 (한 / 영) | 근거 자료 | 우선순위 |
|---|---|---|---|
| 23 | 조현병의 망상·관계사고 대응과 안전, 청소년 조현병 vs 물질 유발 정신병 / Delusions and safety in schizophrenia; substance-induced psychosis | A·C·D·E·F·H·I·J | 높음 |
| 24 | 방어기제 구분(승화·합리화·투사 등) / Defense mechanisms | A·C·D·F·I·J | 높음 |
| 25 | 신체증상장애·전환장애·작위성장애 / Somatic symptom, conversion and factitious disorders | A·C·I | 중간 |

### 기본·안전 (5)

| # | 주제 (한 / 영) | 근거 자료 | 우선순위 |
|---|---|---|---|
| 26 | 라텍스와 과일(바나나·키위·아보카도) 교차 알레르기 / Latex–fruit cross-allergy | A·B·C·D·E·F·G·H·I | 높음 |
| 27 | 말초정맥 합병증: 침윤·일혈·정맥염 / Peripheral IV infiltration, extravasation, phlebitis | A·C·D·E·F·I·J | 중간 |
| 28 | 귀약 투여(연령별 귓바퀴 방향)와 안약 점안·눈 세척 / Ear drops by age and eye drops or irrigation | A·C·E·H·I | 중간 |
| 29 | 분쇄하면 안 되는 약(서방·장용)과 경피 패치 관리 / Do-not-crush drugs and transdermal patches | A·B·C·E·F·G·H·I·J | 중간 |
| 30 | 고칼슘혈증 증상과 간호 / Hypercalcemia | C·E·F·G·I | 중간 |

### 약리 (3)

| # | 주제 (한 / 영) | 근거 자료 | 우선순위 |
|---|---|---|---|
| 31 | 셀레길린(MAO-B 억제제)과 파킨슨병 약 복용법·상호작용 / Selegiline and Parkinson drug interactions | F·G·I | 높음 |
| 32 | 항혈소판제(clopidogrel) vs 항응고제 vs 혈전용해제 구분 / Antiplatelets vs anticoagulants vs thrombolytics | A·B·C·D·F·G·H·I·J | 중간 |
| 33 | 티아지드 이뇨제 / Thiazide diuretics | B·C·D·E·F·G·H·I | 중간 |

### 관리 (5)

| # | 주제 (한 / 영) | 근거 자료 | 우선순위 |
|---|---|---|---|
| 34 | 윤리 원칙(자율·선행·무해·정의·진실성), 보호자가 진단 비공개를 요청할 때 / Ethical principles and veracity | A·C·D·F·H·I·K·L | 높음 |
| 35 | 사전의료지시서와 호스피스(자격, 직원 교육) / Advance directives and hospice | A·C·D·F·I·K | 높음 |
| 36 | 사회복지사·사례관리자 의뢰가 필요한 환자 / Social worker and case manager referral | A·C·F·H·I | 중간 |
| 37 | 질 향상(QI) 첫 단계와 근거 수준 / Quality improvement and levels of evidence | A·C·F·H·I·L | 중간 |
| 38 | 가정간호 방문 우선순위 / Prioritizing home health visits | C·D·F·J | 중간 |

### 지역사회 (2)

| # | 주제 (한 / 영) | 근거 자료 | 우선순위 |
|---|---|---|---|
| 39 | RSV 접촉주의와 담당 간호사 배정 / RSV contact precautions and staff assignment | A·C·D·E·F·H | 높음 |
| 40 | C형 간염 전파 경로와 병실 배정 / Hepatitis C transmission and room assignment | A·C·F·H·I·J | 중간 |

## 다음 작업 제안

1. **높음** 18개 주제부터 공개 출처를 찾아 문항을 쓴다. 성인 7, 모성 2, 아동 2, 정신 2, 기본·안전 1, 약리 1, 관리 2, 지역사회 1이다.
2. 로컬 자료 J의 이미지 169쪽을 로컬 OCR로 읽어 주제 목록을 만든 뒤 다시 대조한다. 이번에 확인한 9쪽만으로도 위 표에 없는 공백 후보가 더 보였다.
3. 로컬 자료 I의 731개 주제는 기본간호 술기(정맥 주입, 멸균, 투약 경로)와 내분비·신경 세부 주제의 비중이 크다. 이 영역은 위 40개 다음 순서로 추가 후보를 검토할 만하다.

## 반영 현황 (2026-12-20)

위 40개 주제를 모두 공개 출처(MSD 매뉴얼, CDC, NIDDK, DailyMed, Open RN, OpenStax, NHS, Cleveland Clinic, healthychildren.org 등)를 근거로 새로 써서 반영했다. 넓은 주제는 두 개념으로 나눴다. 성인 20, 모성·아동 20, 정신·안전·관리 25개다. 이와 별도로 공개 시험 범위와 공개 학습 자료에서 자주 다루는데 은행에 없던 주제 24개를 더했다. 공개 문제은행은 470문항이 되었다.

이어서 남은 후보 16개(저마그네슘혈증, 루푸스, 근위축성 측삭경화증, 메니에르병, 글래스고 혼수 척도, 파종성 혈관내 응고, 니트로프루시드, 시술 진정, 레오폴드 촉진법, 장기 기증 의뢰, 티치백, 항암제 취급과 유출, 내반족 석고 교정, 다운증후군 환축추 불안정, 에릭슨 발달 단계, 근거 수준 위계)도 같은 방식으로 반영했다. 공개 문제은행은 486문항이다.
