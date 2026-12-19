import { expandedEntries, expandedReviewGroups } from './published-expansion'

export interface PublishedConcept {
  id: string
  categoryId: string
  title: string
  englishTitle: string
  tag: string
  summary: string
  notes: string[]
  reference: { label: string; url: string }
}

export const publishedCategories = [
  { id: 'cat-med', label: '성인간호' },
  { id: 'cat-peds', label: '아동간호' },
  { id: 'cat-mat', label: '모성간호' },
  { id: 'cat-psych', label: '정신간호' },
  { id: 'cat-fund', label: '기본간호 · 안전' },
  { id: 'cat-pharm', label: '약리' },
  { id: 'cat-mgmt', label: '관리' },
  { id: 'cat-comm', label: '지역사회보건' },
]

const coreConcepts: PublishedConcept[] = [
  {
    id: 'copd-assessment', categoryId: 'cat-med', title: 'COPD 증상 사정', englishTitle: 'COPD symptom assessment', tag: '호흡',
    summary: '호흡곤란, 기침, 가래의 평소 양상과 달라진 점을 구분합니다.',
    notes: ['지속적인 기침, 가래, 쌕쌕거림, 활동 시 호흡곤란은 COPD에서 나타날 수 있습니다.', '사정 내용을 정리할 때 증상 자체와 일상 활동에 미치는 영향을 나누면, 평소 상태와 새 변화를 비교하기 쉽습니다.'],
    reference: { label: 'NHLBI · COPD의 증상', url: 'https://www.nhlbi.nih.gov/health/copd/symptoms' },
  },
  {
    id: 'postoperative-breathing', categoryId: 'cat-med', title: '수술 후 호흡 관리', englishTitle: 'Postoperative breathing', tag: '수술 후 간호',
    summary: '수술 뒤 심호흡과 기침 교육이 필요한 이유를 설명할 수 있습니다.',
    notes: ['수술 후에는 통증이나 움직임 감소로 깊게 숨쉬기 어려울 수 있습니다. 심호흡과 기침은 폐를 펴고 분비물을 배출하는 데 도움이 됩니다.', '학습할 때는 심호흡의 목적과 기침의 목적을 각각 한 문장으로 설명해 봅니다.'],
    reference: { label: 'NHS · 수술 후 심호흡과 기침', url: 'https://www.cht.nhs.uk/services/clinical-services/enhanced-recovery-after-surgery/deep-breathing-exercises' },
  },
  {
    id: 'child-milestones', categoryId: 'cat-peds', title: '15개월 발달 관찰', englishTitle: '15-month developmental milestones', tag: '성장·발달',
    summary: '발달을 사회성, 언어, 인지, 움직임으로 나누어 관찰합니다.',
    notes: ['혼자 몇 걸음 걷기와 손가락으로 음식을 집어 먹기는 CDC의 15개월 움직임 관찰 항목에 포함됩니다.', '발달 이정표 체크리스트는 발달을 관찰하는 도구입니다. 정식 발달 선별검사를 대신하지 않습니다.'],
    reference: { label: 'CDC · 15개월 발달 이정표', url: 'https://www.cdc.gov/act-early/milestones/15-months.html' },
  },
  {
    id: 'child-medication-safety', categoryId: 'cat-peds', title: '가정 내 어린이 약물 안전', englishTitle: 'Medication storage and child safety', tag: '가정 안전',
    summary: '어린이의 손과 시야가 닿지 않는 약 보관 위치를 확인합니다.',
    notes: ['약과 비타민은 사용 후마다 어린이가 보거나 닿을 수 없는 곳에 보관합니다.', '보호자 교육에는 가방에 든 약, 방문객이 가져온 약처럼 놓치기 쉬운 상황도 포함할 수 있습니다.'],
    reference: { label: 'CDC · 어린이의 우발적 약물 노출 예방', url: 'https://www.cdc.gov/medication-safety/php/toolkit/index.html' },
  },
  {
    id: 'postpartum-warning-signs', categoryId: 'cat-mat', title: '산후 위험 신호', englishTitle: 'Urgent postpartum warning signs', tag: '산후 간호',
    summary: '산후에 즉시 확인이 필요한 위험 신호를 알아둡니다.',
    notes: ['CDC는 산후 과다출혈, 가슴통증이나 호흡곤란, 지속되거나 심해지는 두통 등을 긴급 경고 신호로 안내합니다.', '퇴원 교육을 정리할 때 위험 신호의 예와 증상이 나타날 때 어디에 도움을 요청할지를 함께 설명합니다.'],
    reference: { label: 'CDC · 임신·산후 긴급 경고 신호', url: 'https://www.cdc.gov/hearher/maternal-warning-signs/index.html' },
  },
  {
    id: 'breastfeeding-support', categoryId: 'cat-mat', title: '모유수유 지원', englishTitle: 'Breastfeeding support', tag: '부모 교육',
    summary: '수유 교육에는 어려움을 말할 수 있는 기회와 지원 연결이 포함됩니다.',
    notes: ['수유에 관한 보호자의 목표와 현재 겪는 어려움을 먼저 묻습니다.', '학습 시에는 출산 전 교육, 출산 직후 지원, 퇴원 후 상담 연결을 구분해 정리합니다.'],
    reference: { label: 'CDC · 모유수유 지원', url: 'https://www.cdc.gov/infant-toddler-nutrition/breastfeeding/what-to-expect-while-breastfeeding.html' },
  },
  {
    id: 'therapeutic-communication', categoryId: 'cat-psych', title: '치료적 의사소통', englishTitle: 'Therapeutic communication', tag: '면담',
    summary: '개방형 질문, 경청, 바꾸어 말하기의 역할을 구분합니다.',
    notes: ['개방형 질문은 환자가 자기 말로 상황을 설명하도록 돕습니다. 바꾸어 말하기는 간호사가 이해한 내용이 맞는지 확인하는 방법입니다.', '답변을 연습할 때는 성급한 조언보다 감정과 걱정을 들을 수 있는 응답을 만들어 봅니다.'],
    reference: { label: 'Open RN · 치료적 의사소통 기법', url: 'https://wtcs.pressbooks.pub/nursingfundamentals/chapter/2-3-communicating-with-patients/' },
  },
  {
    id: 'hand-hygiene', categoryId: 'cat-fund', title: '손위생과 장갑', englishTitle: 'Hand hygiene and gloves', tag: '감염 예방',
    summary: '장갑을 벗은 뒤에도 손위생을 합니다.',
    notes: ['의료 현장에서는 손이 눈에 띄게 더럽지 않다면 대부분의 임상 상황에서 알코올 손소독제를 우선 사용하고, 눈에 띄게 오염된 손은 비누와 물로 씻습니다.', '학습할 때 장갑의 사용 시점과 손위생 시점을 따로 확인합니다. 장갑 사용으로 손위생을 생략할 수 없습니다.'],
    reference: { label: 'CDC · 의료종사자 손위생', url: 'https://www.cdc.gov/clean-hands/hcp/clinical-safety/' },
  },
  {
    id: 'transmission-precautions', categoryId: 'cat-fund', title: '표준주의와 전파경로별 주의', englishTitle: 'Standard and transmission-based precautions', tag: '격리',
    summary: '표준주의를 기본으로 두고 감염의 전파경로에 따른 조치를 더합니다.',
    notes: ['표준주의는 모든 환자 돌봄에 적용합니다. 전파경로별 주의는 필요한 경우 표준주의에 추가합니다.', '접촉·비말·공기주의를 비교할 때 보호구, 환자 배치, 이동 시 고려사항이라는 기준으로 정리합니다.'],
    reference: { label: 'CDC · 전파경로별 주의', url: 'https://www.cdc.gov/infection-control/hcp/basics/transmission-based-precautions.html' },
  },
  {
    id: 'fall-risk', categoryId: 'cat-fund', title: '낙상 위험 확인', englishTitle: 'Fall risk assessment', tag: '환자 안전',
    summary: '낙상 위험을 먼저 확인하고 발견한 위험요인에 맞춰 대응합니다.',
    notes: ['CDC STEADI는 노인 낙상 예방을 위험 선별, 위험요인 사정, 중재의 흐름으로 구성합니다.', '이전 낙상, 보행과 균형, 복용 약물 등 사정 항목을 나누어 정리하면 중재의 근거를 설명하기 쉽습니다.'],
    reference: { label: 'CDC · STEADI 낙상 예방 자료', url: 'https://www.cdc.gov/steadi/hcp/clinical-resources/index.html' },
  },
  {
    id: 'medication-reconciliation', categoryId: 'cat-pharm', title: '약물 목록 대조', englishTitle: 'Medication reconciliation', tag: '투약 안전',
    summary: '환자의 실제 복용 목록과 진료 전환 시 처방을 비교합니다.',
    notes: ['입원·전동·퇴원처럼 진료 장소나 팀이 바뀔 때 기존 복용 정보와 새 처방을 대조합니다.', '누락, 중복, 용량 차이를 발견하면 처방 의도를 확인하고 정리한 목록을 다음 팀이나 환자에게 전달하는 과정을 학습합니다.'],
    reference: { label: 'AHRQ · 약물 목록 대조 도구', url: 'https://www.ahrq.gov/patient-safety/settings/hospital/match/chapter-3.html' },
  },
  {
    id: 'sbar-handoff', categoryId: 'cat-mgmt', title: 'SBAR 인계', englishTitle: 'SBAR handoff', tag: '인계',
    summary: '상황, 배경, 평가, 요청 순서로 중요한 정보를 전달합니다.',
    notes: ['상황에는 현재 연락하는 이유를, 배경에는 그 상황을 이해하는 데 필요한 정보를 담습니다.', '평가와 요청을 구분합니다. 무엇을 관찰하고 판단했는지 말한 뒤, 상대에게 확인 또는 조치해 달라는 내용을 명확하게 전합니다.'],
    reference: { label: 'AHRQ · TeamSTEPPS SBAR', url: 'https://www.ahrq.gov/teamstepps-program/curriculum/communication/tools/sbar.html' },
  },
  {
    id: 'nursing-delegation', categoryId: 'cat-mgmt', title: '간호 업무 위임', englishTitle: 'Nursing delegation', tag: '업무 분담',
    summary: '업무와 상황, 맡을 사람, 전달 방법, 감독과 평가를 함께 확인합니다.',
    notes: ['위임 여부를 판단할 때는 환자 상태와 업무의 성격, 수행자의 역량을 함께 고려합니다.', '위임하고 나면 무엇을 해야 하는지와 언제 보고해야 하는지를 전달하고 결과를 확인합니다. 실제 범위는 관할 규정과 기관 정책에 따릅니다.'],
    reference: { label: 'NCSBN · 간호 업무 위임', url: 'https://www.ncsbn.org/nursing-regulation/practice/delegation.page' },
  },
  {
    id: 'community-preparedness', categoryId: 'cat-comm', title: '지역사회 재난 대비', englishTitle: 'Community emergency preparedness', tag: '재난 교육',
    summary: '재난 대비 물품과 개인별 건강·접근성 필요를 함께 계획합니다.',
    notes: ['재난 대비 교육에서는 기본 물품뿐 아니라 평소 쓰는 약, 의료정보, 보조기기처럼 사람마다 다른 필요를 확인합니다.', '누가 어떤 지원을 제공할 수 있는지도 미리 정리하면 교육 내용이 더 구체적이 됩니다.'],
    reference: { label: 'CDC · 개인별 비상 물품과 준비', url: 'https://www.cdc.gov/disability-emergency-preparedness/people-with-disabilities/build-a-kit.html' },
  },
  {
    id: 'heart-failure-tracking', categoryId: 'cat-med', title: '심부전 증상 추적', englishTitle: 'Heart failure symptom tracking', tag: '심혈관',
    summary: '체중과 발목 부종, 호흡의 변화를 평소 상태와 비교합니다.',
    notes: ['체중은 같은 저울로 비슷한 조건에서 재고 흐름을 기록하면 비교하기 쉽습니다.', '체중이 갑자기 늘거나 다리와 발목이 더 붓는 등 새 변화가 있으면 진료팀에 지체 없이 알립니다. 체중을 어느 정도 보고할지는 진료팀과 미리 정합니다.'],
    reference: { label: 'AHA · 심부전 환자가 보고할 변화', url: 'https://www.heart.org/en/health-topics/heart-failure/living-with-heart-failure-and-managing-advanced-hf/physical-changes-to-report-for-heart-failure' },
  },
  {
    id: 'stroke-warning-signs', categoryId: 'cat-med', title: '뇌졸중 경고 신호', englishTitle: 'Stroke warning signs', tag: '신경계',
    summary: '갑자기 얼굴이 처지거나 한쪽 팔이 약해지고 말이 어눌해지면 응급 상황으로 봅니다.',
    notes: ['갑작스러운 균형이나 시야 변화도 경고 신호입니다. 증상이 잠시 뒤 사라져도 즉시 응급 평가가 필요합니다.', '응급 도움을 요청하고 증상이 처음 나타난 시각을 의료진에게 전달합니다.'],
    reference: { label: 'CDC · 뇌졸중 증상과 응급 대응', url: 'https://www.cdc.gov/stroke/signs-symptoms/index.html' },
  },
  {
    id: 'orthostatic-assessment', categoryId: 'cat-med', title: '기립성 혈압 사정', englishTitle: 'Orthostatic blood pressure assessment', tag: '순환 사정',
    summary: '누웠을 때와 일어선 뒤의 혈압·맥박 및 증상을 함께 비교합니다.',
    notes: ['CDC STEADI의 사정 예시는 누워서 5분 쉰 뒤의 측정값과 일어선 뒤 1분 및 3분에 다시 잰 값을 비교합니다.', '자세와 측정 시점 외에 어지러움이나 휘청거림 같은 증상도 기록합니다.'],
    reference: { label: 'CDC STEADI · 기립성 혈압 측정', url: 'https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-measuringbp-508.pdf' },
  },
  {
    id: 'sleep-habits', categoryId: 'cat-psych', title: '수면 습관 교육', englishTitle: 'Healthy sleep habits', tag: '수면',
    summary: '일정한 취침·기상 시간을 유지하고 오후와 저녁의 카페인을 피합니다.',
    notes: ['매일 비슷한 시각에 자고 일어나며, 잠자리를 조용하고 편안하게 유지합니다.', '오후와 저녁의 카페인 섭취가 수면을 방해할 수 있습니다. 수면 문제가 반복되면 의료진과 상의합니다.'],
    reference: { label: 'CDC · 건강한 수면 습관', url: 'https://www.cdc.gov/sleep/about/index.html' },
  },
]

export const publishedConcepts: PublishedConcept[] = [
  ...coreConcepts,
  ...expandedEntries.map(({ concept }) => concept),
]

export const publishedReviewGroups = [
  { title: '감염 예방과 환자 안전', topicIds: ['hand-hygiene', 'transmission-precautions', 'fall-risk', 'child-medication-safety'] },
  { title: '환자 변화와 가족 교육', topicIds: ['copd-assessment', 'postoperative-breathing', 'child-milestones', 'postpartum-warning-signs', 'breastfeeding-support', 'heart-failure-tracking', 'stroke-warning-signs', 'orthostatic-assessment'] },
  { title: '의사소통과 안전한 돌봄 전환', topicIds: ['therapeutic-communication', 'medication-reconciliation', 'sbar-handoff', 'nursing-delegation', 'community-preparedness', 'sleep-habits'] },
  ...expandedReviewGroups,
]
