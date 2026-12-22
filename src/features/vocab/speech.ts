import { useEffect, useState } from 'react'

export function speak(text: string) {
  const synth = window.speechSynthesis
  if (!synth) return
  synth.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'
  utterance.rate = 0.9
  synth.speak(utterance)
}

/** Whether this browser has an English voice; the speaker buttons stay hidden without one. */
export function useEnglishVoice() {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
    if (!synth) return
    const check = () => setOk(synth.getVoices().some(({ lang }) => lang.toLowerCase().startsWith('en')))
    check()
    synth.addEventListener?.('voiceschanged', check)
    return () => synth.removeEventListener?.('voiceschanged', check)
  }, [])
  return ok
}
