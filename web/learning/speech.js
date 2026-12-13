// Do not delegate Japanese text to a platform default voice.
let player,
  sequence = 0
export function silence() {
  sequence++
  if (player) {
    player.pause()
    player = null
  }
  window.speechSynthesis?.cancel()
}
export async function speak(l, notify) {
  silence()
  const ticket = sequence
  const sound = new Audio('/audio/' + l.id + '-' + l.v + '.mp3')
  player = sound
  try {
    await sound.play()
    return ticket === sequence
  } catch {
    if (ticket !== sequence) return false
    const synth = window.speechSynthesis
    if (synth && !synth.getVoices().length) await new Promise((resolve) => setTimeout(resolve, 350))
    if (ticket !== sequence) return false
    const voice = synth?.getVoices().find((v) => /^ja(?:[-_]JP)?$/i.test(v.lang) && v.localService)
    if (!voice) {
      notify('日本語の音声を再生できません。もう一度お試しください。')
      return false
    }
    const utterance = new SpeechSynthesisUtterance(
      l.question
        .replaceAll('㎡', '平方メートル')
        .replaceAll('mL', 'ミリリットル')
        .replaceAll('：', 'たい')
        .replace(/(\d+)\/(\d+)/g, '$2ぶんの$1'),
    )
    utterance.voice = voice
    utterance.lang = 'ja-JP'
    utterance.rate = 0.88
    utterance.onerror = () => {
      if (ticket === sequence) notify('日本語の音声を確認してください。')
    }
    synth.speak(utterance)
    return true
  }
}
