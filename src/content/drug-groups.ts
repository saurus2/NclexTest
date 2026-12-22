/** Drug names grouped by class for the word book; every name must be a glossary entry (checked by a test). */
export const drugGroups: readonly { id: string; label: string; hint: string; words: readonly string[] }[] = [
  { id: 'bp', label: '혈압약', hint: '투여 전 혈압·심박수 확인, 천천히 일어나기', words: ['metoprolol', 'propranolol', 'lisinopril', 'losartan', 'nifedipine', 'clonidine', 'doxazosin'] },
  { id: 'heart', label: '심장·승압제', hint: '모니터로 리듬과 혈압 관찰', words: ['digoxin', 'nitroglycerin', 'nitroprusside', 'amiodarone', 'adenosine', 'atropine', 'epinephrine', 'norepinephrine', 'dopamine'] },
  { id: 'diuretic', label: '이뇨제', hint: '칼륨 수치와 체중 확인', words: ['furosemide', 'hydrochlorothiazide', 'spironolactone', 'thiazide'] },
  { id: 'clot', label: '항응고·항혈소판제', hint: '출혈 징후 관찰', words: ['heparin', 'enoxaparin', 'warfarin', 'rivaroxaban', 'clopidogrel', 'aspirin'] },
  { id: 'diabetes', label: '당뇨약', hint: '저혈당 증상과 대처', words: ['insulin', 'metformin', 'glimepiride', 'glipizide', 'acarbose', 'semaglutide', 'empagliflozin'] },
  { id: 'antibiotic', label: '항생·항바이러스·결핵약', hint: '알레르기 확인, 끝까지 복용', words: ['amoxicillin', 'penicillin', 'ceftriaxone', 'vancomycin', 'levofloxacin', 'metronidazole', 'erythromycin', 'gentamicin', 'acyclovir', 'fluconazole', 'isoniazid', 'rifampin', 'ethambutol'] },
  { id: 'mental', label: '정신과 약', hint: '항우울제는 효과까지 몇 주, 자살 위험 관찰', words: ['lithium', 'sertraline', 'amitriptyline', 'phenelzine', 'haloperidol', 'olanzapine', 'clozapine', 'buspirone', 'lorazepam', 'methylphenidate'] },
  { id: 'nerve', label: '항경련·신경계 약', hint: '갑자기 끊지 않기', words: ['phenytoin', 'carbamazepine', 'valproate', 'lamotrigine', 'topiramate', 'levodopa', 'pyridostigmine', 'sumatriptan'] },
  { id: 'pain', label: '진통제·해독제', hint: '호흡수와 진정 정도 확인', words: ['morphine', 'fentanyl', 'meperidine', 'methadone', 'buprenorphine', 'naloxone', 'acetaminophen', 'acetylcysteine', 'ibuprofen'] },
  { id: 'hormone', label: '스테로이드·갑상선 약', hint: '스테로이드는 서서히 줄이기', words: ['prednisone', 'prednisolone', 'methylprednisolone', 'levothyroxine', 'methimazole'] },
  { id: 'breath', label: '호흡기 약', hint: '속효성 기관지확장제를 먼저', words: ['albuterol', 'beclomethasone', 'theophylline'] },
  { id: 'birth', label: '산과 약', hint: '자궁 수축과 태아 심박수 관찰', words: ['oxytocin', 'misoprostol', 'methylergonovine', 'terbutaline', 'magnesium sulfate'] },
]
