import { modal, popup, esc, state } from '../ui/common.js'
import { avatar, icon } from '../ui/art.js'
import { frame, walking } from './lab.js'
import { silence } from './speech.js'

let current
export function disposeCoach() {
  current?.close()
  current = null
}
modal.addEventListener('close', () => {
  if (!modal.open) disposeCoach()
})
document.addEventListener('navigate', disposeCoach)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) current?.interrupt()
})

const units = {
  left: '分',
  right: '分',
  parallel: '分',
  meet: '分',
  salt: 'g',
  pour: 'g',
  base: '°',
  turn: '°',
  stack: '段',
  groups: '個',
  bars: '％',
}
function sketch(marks, f) {
  const shapes = marks.map(({ kind, x, y, x2, y2, text, color }, i) => {
    const k = Math.min(1, Math.max(0, f * marks.length - i))
    if (!k) return ''
    const ink = { green: '#09846a', orange: '#d66c24', blue: '#2870b5', ink: '#173e43' }[color]
    const u = x + (x2 - x) * k,
      v = y + (y2 - y) * k
    if (kind === 'label') {
      const bound = Math.min(190, text.length * 8)
      return `<text fill="${ink}" text-anchor="middle" x="${Math.max(bound, Math.min(400 - bound, x))}" y="${Math.max(18, Math.min(195, y))}" font-weight="bold" font-size="16">${esc(text.slice(0, Math.ceil(text.length * k)))}</text>`
    }
    if (kind === 'dot') return `<circle cx="${x}" cy="${y}" r="${k * 5}" fill="${ink}"/>`
    if (kind === 'box')
      return `<rect x="${Math.min(x, u)}" y="${Math.min(y, v)}" width="${Math.abs(x - u)}" height="${Math.abs(y - v)}" stroke="${ink}" stroke-width="2" fill="${ink}" fill-opacity=".15"/>`
    const arrow =
      kind === 'arrow'
        ? `<path d="M-10 -5 L0 0 L-10 5" transform="translate(${u} ${v}) rotate(${(Math.atan2(v - y, u - x) * 180) / Math.PI})"/>`
        : ''
    return `<g stroke="${ink}" stroke-width="3" stroke-linecap="round" fill="none"><path d="M${x} ${y} L${u} ${v}"/>${arrow}</g>`
  })
  return (
    '<svg viewBox="0 0 400 200" role="img" aria-label="先生の板書">' + shapes.join('') + '</svg>'
  )
}
function illustration(beat, amount, record, visual, progress = 1) {
  const { tool, note } = beat,
    first = record.scenes[0]
  if (tool === 'sketch') return sketch(beat.marks, progress)
  if (['meet', 'left', 'right', 'parallel'].includes(tool))
    return walking(first.diagram, tool, amount)
  if (['salt', 'pour'].includes(tool))
    return frame(first, tool === 'salt' ? 1 : 0, Math.round(amount), { hide: true })
  if (['base', 'turn', 'stack'].includes(tool))
    return frame(first, 0, tool === 'stack' ? 35 : amount, {
      layers:
        tool === 'stack' ? Math.max(1, Math.round(amount)) : tool === 'base' ? 1 : first.diagram[4],
    })
  if (tool === 'diagram') {
    const i = beat.amount - 1
    const s = record.scenes[i]
    if (s.diagram[0] === 'lab') return frame(s, i, s.to ?? 0, { hide: true })
    return visual({ step: i }, record, progress)
  }
  if (tool === 'board')
    return (
      '<div class="writing">' + esc(note.slice(0, Math.ceil(note.length * progress))) + '</div>'
    )
  const count = tool === 'groups' ? beat.amount : 100
  return (
    '<div class="tokens ' +
    tool +
    '">' +
    Array.from(
      { length: count },
      (_, i) => '<i class="' + (i < Math.round(amount) ? 'filled' : '') + '"></i>',
    ).join('') +
    '</div>'
  )
}
function encode(pcm) {
  let binary = ''
  for (let i = 0; i < pcm.length; i += 8192)
    binary += String.fromCharCode(...pcm.subarray(i, i + 8192))
  return btoa(binary)
}
async function asPCM(blob) {
  const decoder = new OfflineAudioContext(1, 16000, 16000)
  const data = await decoder.decodeAudioData(await blob.arrayBuffer())
  const samples = data.getChannelData(0).subarray(0, 240000)
  const pcm = Int16Array.from(samples, (x) => Math.min(1, Math.max(-1, x)) * 32767)
  return encode(new Uint8Array(pcm.buffer))
}
export async function coach(target, record, request, visual, study, question, preview = false) {
  disposeCoach()
  popup(
    preview ? '保護者の体験教室' : '森の教室',
    `<div class="tutor live">
    <div class="problem">${esc(record.question)}</div>
    <div class="courseBar"><b class="mode">準備中…</b><button type="button" class="study">${preview ? '問題を選び直す' : 'ステップで学ぶ →'}</button></div>
    <div class="sceneBody">
      <section class="canvas">
        <div class="paper"></div>
        <label class="scrub" hidden><span>動かす</span><input type="range" min="0" aria-label="教具を動かす"><output></output></label>
        <div class="notes"></div>
      </section>
      <section class="conversation">
        <div class="identity">${avatar}<b>もり先生</b><label><input type="checkbox" class="sound" checked> 音声</label></div>
        <div class="said"></div><div class="words" aria-live="polite"></div>
        <div class="controlRow"><button class="replay" type="button">${icon('repeat')} もう一度</button><button class="pause" type="button">止める</button><button class="advance" type="button">つぎへ</button></div>
        <div class="prompt" role="status"></div>
      </section>
    </div>
    <div class="answerArea">
      <div class="actions"><button type="button">別の見方で教えて</button><button type="button">どうして？</button><button type="button">図で見せて</button></div>
      <form data-form="coach"><button type="button" class="mic" aria-label="マイクで話す">話す</button><input maxlength="180" autocomplete="off" aria-label="先生への返事" placeholder="答えや質問を書く" required><button class="deep" type="submit">送る</button></form>
      <div role="status" class="status"></div><small class="disclosure"></small>
    </div>
    <div class="recap"></div><button type="button" class="gate" hidden>保護者の方へ · AI接続設定</button><details><summary>これまでのやりとり</summary><div class="past"></div></details>
  </div>`,
  )
  modal.scrollTop = 0
  const root = modal.querySelector('.live'),
    $ = (selector) => root.querySelector(selector)
  const status = $('.status'),
    input = $('form input'),
    mic = $('.mic'),
    sound = $('.sound')
  const range = $('.scrub input'),
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const lifetime = new AbortController()
  let data,
    online = false,
    playing = false,
    busy = false,
    epoch = 0,
    audio,
    raf,
    timer,
    position,
    part = 0,
    recorder,
    micTimer,
    stream,
    recording = false,
    requestId = 0
  const alive = () => modal.open && root.isConnected && !lifetime.signal.aborted
  const last = () => data?.history.at(-1)
  const api = (op, params = {}) => request(op, { target, ...params }, lifetime.signal)
  let speechRequest
  function stop() {
    epoch++
    speechRequest?.abort()
    cancelAnimationFrame(raf)
    clearTimeout(timer)
    audio?.pause()
    audio = null
    silence()
    playing = false
    root.classList.remove('speaking')
    $('.pause').disabled = true
    if (status.dataset.temp === '1') {
      status.textContent = ''
      status.dataset.temp = ''
    }
  }
  function endMic() {
    clearTimeout(micTimer)
    input.readOnly = false
    if (recorder?.state === 'recording') recorder.stop()
    stream?.getTracks().forEach((t) => t.stop())
    mic.textContent = '話す'
    mic.classList.remove('listening')
  }
  function interrupt() {
    stop()
    if (recording) {
      recording = false
      endMic()
      status.textContent = '録音を取り消したよ。'
    }
  }
  current = {
    interrupt,
    close() {
      lifetime.abort()
      if (preview) request('endPreview').catch(() => {})
      interrupt()
    },
  }
  function lock(value) {
    busy = value
    for (const el of root.querySelectorAll(
      'form button,.actions button,.study,.replay,.advance,.scrub input',
    ))
      el.disabled = value
    root.setAttribute('aria-busy', String(value))
    if (!value) controls()
  }
  function controls() {
    $('.advance').disabled = busy || !last() || part >= last().beats.length
    $('.pause').disabled = !playing
    $('.replay').disabled = busy || !last()
    $('.gate').disabled = busy
  }
  function renderBoard(beat, amount, f = 1) {
    if (beat.tool === 'stack' || beat.tool === 'groups') amount = Math.max(1, amount)
    if (beat.tool === 'diagram') amount = beat.amount
    position = amount
    const chalk = $('.notes .focus')
    if (chalk) chalk.style.setProperty('--line', Math.round(f * 100) + '%')
    $('.paper').innerHTML = illustration(beat, amount, record, visual, f)
    $('.scrub output').textContent = Number(amount.toFixed(2)) + ' ' + (units[beat.tool] || '')
    if (units[beat.tool]) range.value = amount
  }
  function display(i, f = 1) {
    const m = last()
    if (!m) return
    const question = i >= m.beats.length
    const which = Math.min(i, m.beats.length - 1)
    const beat = m.beats[which]
    const bar = $('.scrub')
    bar.hidden = !units[beat.tool]
    if (!bar.hidden) {
      range.min = ['groups', 'stack'].includes(beat.tool) ? 1 : 0
      range.max = beat.tool === 'groups' ? beat.amount : data.limits[beat.tool]
      range.step = units[beat.tool] === '分' ? 0.05 : 1
    }
    $('.said').textContent = m.text === '授業を始めよう' ? '' : 'きみ　' + m.text
    $('.words').textContent = beat.say
    $('.prompt').textContent = question
      ? m.ask
      : '説明 ' + (which + 1) + ' / ' + m.beats.length + '　途中で質問できるよ'
    $('.prompt').classList.toggle('waiting', question)
    $('.notes').innerHTML = m.beats
      .slice(0, which + 1)
      .map((b, j) =>
        b.note
          ? '<button type="button" data-part="' +
            j +
            '" class="' +
            (which === j ? 'focus' : '') +
            '">' +
            esc(b.note) +
            '</button>'
          : '',
      )
      .join('')
    renderBoard(beat, beat.amount * f, f)
    controls()
  }
  async function play(i = 0) {
    if (!alive() || !last() || busy || recording) return
    stop()
    const token = epoch
    playing = true
    root.classList.add('speaking')
    part = i
    const count = last().beats.length
    const beat = last().beats[i]
    display(i, reduced || !beat ? 1 : 0)
    let duration = Math.max(2400, (beat?.say || last().ask).length * 115)
    let spoken = false
    if (sound.checked) {
      status.dataset.temp = '1'
      status.textContent = '音声を準備中…'
      try {
        speechRequest = new AbortController()
        const response = await request(
          'coachVoice',
          { target, seq: data.seq, part: i },
          speechRequest.signal,
        )
        if (!alive() || token !== epoch) return
        if (response.mp3) {
          audio = new Audio('data:audio/mpeg;base64,' + response.mp3)
          await audio.play()
          if (!alive() || token !== epoch) return
          spoken = true
          status.textContent = ''
        } else throw Error()
      } catch {
        if (!alive() || token !== epoch) return
        audio = null
        status.textContent = '音声を使えないので、文字と図で進めるよ。'
      }
    }
    const start = performance.now()
    let previous = -1
    function tick(now) {
      if (!alive() || token !== epoch) return
      const f =
        spoken && audio?.duration && !audio.error
          ? audio.ended
            ? 1
            : audio.currentTime / audio.duration
          : (now - start) / duration
      const progress = Math.min(1, Math.max(0, f * 1.28))
      if (beat && !reduced && previous !== Math.round(progress * 90)) {
        previous = Math.round(progress * 90)
        const n = beat.amount * progress
        renderBoard(
          beat,
          units[beat.tool] === '分' ? Math.round(n * 20) / 20 : Math.round(n),
          progress,
        )
      }
      if (f >= 1 || now - start > Math.max(30000, duration * 3)) {
        if (beat) renderBoard(beat, beat.amount)
        if (i < count)
          timer = setTimeout(() => {
            if (token === epoch) play(i + 1)
          }, 240)
        else stop()
      } else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
  }
  function history() {
    const skills = Object.values(data.results)
    const matches = skills.reduce((sum, x) => sum + x.matches, 0)
    const missed = skills.filter((x) => x.misses).length
    $('.recap').textContent = skills.length
      ? 'この問題の練習　数や式が合った回数 ' +
        matches +
        ' 回　・　もう一度考えたところ ' +
        missed +
        ' か所'
      : ''
    $('.past').innerHTML = data.history
      .map(
        (m) =>
          '<p><b>' +
          esc(m.text) +
          '</b><br>' +
          esc(m.beats.map((b) => b.say).join(' ')) +
          '<br>' +
          esc(m.ask) +
          '</p>',
      )
      .join('')
  }
  function mode() {
    if (preview) {
      $('.gate').hidden = true
      $('.mode').textContent = 'ChatGPT · ' + record.model
      $('.disclosure').textContent =
        '保護者の体験　あと ' + data.remaining + ' 回　・　お子さまの学習記録には残りません。'
      return
    }
    if (data.enabled && !data.remaining && !online) {
      $('.gate').hidden = true
      $('.mode').textContent = '今日は端末で練習しよう'
      $('.disclosure').textContent = 'AI先生はまた明日。図や問題はこのまま使えるよ。'
      return
    }
    $('.gate').hidden = online || (data.enabled && !data.remaining)
    $('.mode').textContent = online ? 'AI先生 · １対１' : '端末内の練習 · AI未使用'
    $('.disclosure').textContent =
      (online
        ? !data.memory
          ? '問題・操作と直近の会話を送ります。過去の授業要約は使いません。'
          : '問題・図の操作・返事・直近のAI対話・授業の要約・単元別の結果・図と式ごとの正誤集計を許可済みのAIに送ります。AIの説明は採点に使いません。'
        : '端末内の教材で練習中。AIとの自由な対話には保護者の接続設定が必要です。') +
      ' 名前や連絡先は書かないでね。'
  }
  async function send(text) {
    if (busy || recording || !text.trim() || !alive()) return
    stop()
    if (preview && !data.remaining) {
      status.textContent = '本日の AI 利用上限に達しました。'
      return
    }
    if (online && !data.remaining) {
      online = false
      mode()
    }
    const prior = last()
    const view = prior
      ? { part: Math.min(part, prior.beats.length - 1), amount: position }
      : undefined
    lock(true)
    const id = ++requestId
    status.textContent = '考え中…'
    status.dataset.temp = ''
    input.value = ''
    $('.prompt').textContent = '「' + text + '」'
    try {
      data = await api('coachTurn', { seq: data.seq, online, text, view })
      if (!alive() || id !== requestId) return
      status.textContent = ''
      if (preview) mode()
      else if (state.kid) state.kid.ai.remaining = data.remaining
      history()
      lock(false)
      modal.scrollTop = 0
      play()
    } catch (e) {
      if (!alive()) return
      lock(false)
      if (!input.value) input.value = text
      status.textContent = e instanceof TypeError ? '通信を確認して、もう一度送ってね。' : e.message
      if (prior) {
        part = prior.beats.length
        display(part)
      }
      if (online && !preview) {
        const local = document.createElement('button')
        local.textContent = '端末内で練習する'
        local.onclick = () => {
          online = false
          mode()
          send(input.value)
        }
        status.append(local)
      }
    }
  }
  $('form').onsubmit = (e) => {
    e.preventDefault()
    send(input.value)
  }
  $('.actions').onclick = (e) => {
    if (e.target.matches('button')) send(e.target.textContent)
  }
  $('.notes').onclick = (e) => {
    if (e.target.dataset.part != null) play(+e.target.dataset.part)
  }
  $('.pause').onclick = stop
  $('.replay').onclick = () => play()
  $('.advance').onclick = () => play(part + 1)
  $('.gate').onclick = () => {
    disposeCoach()
    document.dispatchEvent(new CustomEvent('command', { detail: 'parent' }))
  }
  $('.study').onclick = async () => {
    interrupt()
    try {
      await study()
    } catch {
      status.textContent = '通信を確認してもう一度教室を開いてね。'
    }
  }
  sound.onchange = () => {
    if (playing) play(part)
  }
  input.oninput = stop
  input.onfocus = () => {
    if (playing) stop()
  }
  range.oninput = () => {
    stop()
    renderBoard(last().beats[Math.min(part, last().beats.length - 1)], +range.value)
  }
  mic.onclick = async () => {
    if (busy) return
    if (recording) {
      if (recorder?.state === 'recording') endMic()
      return
    }
    stop()
    recording = true
    input.readOnly = true
    status.dataset.temp = ''
    status.textContent = 'マイクを確認中…'
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive() || !recording) {
        endMic()
        return
      }
      const chunks = []
      recorder = new MediaRecorder(stream)
      recorder.ondataavailable = (e) => chunks.push(e.data)
      recorder.onstop = async () => {
        endMic()
        if (!alive() || !recording) return
        recording = false
        lock(true)
        status.textContent = '端末で文字に変換中…'
        try {
          const pcm = await asPCM(new Blob(chunks, { type: recorder.mimeType }))
          const out = await api('coachHear', { pcm })
          if (!alive()) return
          if (!out.text) throw Error()
          input.value = (input.value + out.text).slice(0, 180)
          status.textContent = '文字を確認してから「送る」を押してね。'
          input.focus()
        } catch {
          status.textContent = '聞き取れなかったよ。文字でも答えられるよ。'
        } finally {
          lock(false)
        }
      }
      recorder.start()
      mic.classList.add('listening')
      mic.textContent = '録音終了'
      status.textContent = '録音中 · 最長15秒。端末で文字に変換するよ。'
      micTimer = setTimeout(endMic, 15000)
    } catch {
      recording = false
      endMic()
      status.textContent = 'マイクが使えないよ。文字で答えてね。'
    }
  }
  lock(true)
  try {
    data = await api('coachOpen')
    if (!alive()) return
    online = preview || (data.enabled && data.remaining > 0)
    mic.hidden = !data.voice
    sound.checked = sound.checked && data.voice
    sound.parentElement.hidden = !data.voice
    mode()
    lock(false)
    history()
    if (question || !last() || last().online !== online) await send(question || '授業を始めよう')
    else {
      part = last().beats.length
      display(part)
    }
  } catch (e) {
    if (alive()) {
      status.textContent = e.message
      $('.study').disabled = false
    }
  }
}
