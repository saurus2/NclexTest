/** One colour tone and icon per category, shared by every screen (기출 모음, 학습 지도, 복습, 개념 정리). */
export const categoryLook: Record<string, { icon: string; tone: string }> = {
  'cat-med': { icon: '🫀', tone: 'teal' },
  'cat-peds': { icon: '🧸', tone: 'pink' },
  'cat-mat': { icon: '🤰', tone: 'purple' },
  'cat-psych': { icon: '🧠', tone: 'blue' },
  'cat-fund': { icon: '🛡️', tone: 'green' },
  'cat-pharm': { icon: '💊', tone: 'amber' },
  'cat-mgmt': { icon: '📋', tone: 'orange' },
  'cat-comm': { icon: '🏘️', tone: 'cyan' },
}
export const look = (categoryId: string) => categoryLook[categoryId] ?? { icon: '📁', tone: 'slate' }
export const shortLabel = (label: string) => label.replace(/\s*\(.*\)$/, '')
