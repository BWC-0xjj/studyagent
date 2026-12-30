import { esc, modal, screenName, state, api, show } from '../ui/common.js'
import { avatar, icon } from '../ui/art.js'
import { frame, bindLab } from './lab.js'
import { silence } from './speech.js'

const action = (key, label, style = '') =>
  `<button type="button" data-class="${key}" class="${style}">${label}</button>`

// One controller owns all playback for a single open tutor. Nothing survives navigation.
let active
export function pauseClass() {
  active?.stop()
}
export function stopClass() {
  active?.stop()
  active = undefined
}
export function currentClass() {
  return active?.snapshot() || {}
}
modal.addEventListener('close', () => {
  if (!modal.open) stopClass()
})
document.addEventListener('navigate', stopClass)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) active?.stop()
})

export function teach(room, t, request, visual, initial) {
  const { scenes } = t
  const root = room.closest('.tutor')
  const resume = scenes.findIndex((s) => !s.check?.correct)
  let index = initial.scene ?? (resume < 0 ? scenes.length - 1 : resume)
  if (!scenes[index]) index = 0
  let raf,
    audio,
    running = false,
    elapsed = 0,
    position = initial.position
  let pending = false,
    generation = 0,
    replyUrl
  let spokenReply = false
  const find = (key) => room.querySelector('[data-class="' + key + '"]')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const last = t.messages.at(-1)
  const turn = t.messages.length
  function stop() {
    generation++
    running = false
    cancelAnimationFrame(raf)
    audio?.pause()
    const status = room.querySelector('.soundNote')
    if (status?.textContent === '音声を準備中…') status.textContent = ''
    silence()
    const play = find('play')
    if (play) play.textContent = elapsed > 0 && elapsed < 1 ? 'つづきから' : '授業を再生'
    const other = room.querySelector('.lab .play')
    if (other?.textContent === '停止') other.click()
  }
  active = { stop }
  function render(showReply = false, cue = 'stay') {
    stop()
    audio = null
    spokenReply = false
    elapsed = 0
    const s = scenes[index]
    root.querySelector('.context b').textContent = s.transfer ? '力だめし　' + s.ask : t.question
    root.classList.toggle('transfer', s.transfer)
    const [, id, a, b, c] = s.diagram
    const special = s.equation != null
    const check = s.check
    const complete = scenes.every((x) => x.check?.correct)
    const unit = { 25: 'g', 26: '分', 28: '°' }[id]
    const label = { 25: '加えた水', 26: '時間', 28: '回転' }[id]
    const max = { 25: a, 26: c, 28: 360 }[id]
    const display = (x) => x + ' ' + unit
    const note = showReply && last && (last.scene == null || last.scene === index)
    const selected = s.choices.indexOf(check?.choice)
    const feedback = check?.correct
      ? 'できたね！ ' + (s.equation ? s.equation + ' ＝ ' : '') + check.choice + s.unit
      : check
        ? s.hint
        : ''
    const interactive = special
      ? `<div class="frame"></div>
      <label class="control">${label}<output></output><input type="range" min="0" max="${max}" step="${id === 26 ? 0.05 : 1}" aria-label="${label}"></label>
      ${id === 28 ? '<label class="control">段の数<output></output><input type="range" aria-label="段の数" min="1" max="' + c + '" value="' + (index ? c : 1) + '"></label>' : ''}`
      : visual({ step: index }, t)
    room.innerHTML = `<nav aria-label="授業のステップ">${scenes
      .map((part, i) =>
        action(
          'step' + i,
          (part.check?.correct ? '✓ ' : '') +
            (part.transfer ? '力だめし' : i + 1 + ' · ' + esc(part.title)),
          i === index ? 'selected' : '',
        ),
      )
      .join('')}</nav>
      <section class="teacherTalk">
        <header>${avatar}<b>もり先生</b>${action('ask', '質問する', 'questionLink')}<span>${index + 1} / ${scenes.length}</span></header>
        ${
          note
            ? `<div class="answerNote" role="status"><b>${last.action === 'ai' ? 'AI先生 · 採点には使いません' : '算数ガイド'}</b>
          <small>${esc(last.text)}</small>${esc(last.reply)}${last.revision ? '<strong>正解の訂正　' + esc(last.revision.to) + '</strong>' : ''}
          ${last.action === 'ai' ? action('read', icon('sound') + '返事をきく') : ''}</div>`
            : ''
        }
        <div class="script">${esc(s.line)}</div>
        <div class="transport">${action('play', icon('sound') + '授業を再生', 'deep')}${action('reset', '最初から', 'soft')}</div>
        ${root.querySelector('[value=ai]') ? '<label class="autoVoice"><input type="checkbox"> AIの返事を自動で読み上げる</label>' : ''}
        <div class="track"><i></i></div><small role="status" class="soundNote"></small>
      </section>
      <section class="classBoard" aria-label="黒板">
        ${interactive}
        ${
          special
            ? `<div class="chalk">${s.equation
                .split(' ')
                .map((w) => '<span>' + esc(w) + '</span>')
                .join(' ')} ＝ <b>${check?.correct ? esc(check.choice) : '？'}</b></div>`
            : ''
        }
      </section>
      <section class="quickCheck">
        <b>${s.transfer ? '力だめし · 新しい問題' : 'わかったかな？'}</b>
        <h3>${esc(s.ask)}</h3>
        <div class="responses">${s.choices.map((x, i) => action('pick' + i, esc(x + s.unit), selected === i ? (check.correct ? 'yes' : 'retry') : '')).join('')}</div>
        <div class="response" role="status">${esc(feedback)}</div>
        <footer>${action('hint', 'ヒント', 'soft')}
          ${action('next', complete ? 'ふりかえり' : '次のステップ →', 'deep')}</footer>
      </section>`
    find('step' + index).setAttribute('aria-current', 'step')
    const auto = room.querySelector('.autoVoice input')
    if (auto) {
      auto.checked = !!initial.autoVoice
      auto.onchange = () => {
        initial.autoVoice = auto.checked
        if (!auto.checked) stop()
      }
    }
    find('ask').onclick = () => {
      stop()
      root.querySelector('form input').focus()
    }
    const sliders = room.querySelectorAll('.control input')
    const [range, layers] = sliders
    let previousFrame = -1
    const moving = ['move', 'grid', 'strip'].includes(s.diagram[0])
    const bar = room.querySelector('.track i')
    const status = room.querySelector('.soundNote')
    const chips = room.querySelectorAll('.chalk span')
    function draw() {
      if (!range) return
      position = +range.value
      range.previousElementSibling.textContent = display(position)
      if (layers) layers.previousElementSibling.textContent = layers.value + ' 段'
      room.querySelector('.frame').innerHTML = frame(s, index, position, {
        hide: !check?.correct,
        layers: layers ? +layers.value : undefined,
      })
    }
    if (range) {
      range.value = position ?? s.from
      if (layers && initial.layers && initial.scene === index) layers.value = initial.layers
      for (const input of sliders)
        input.oninput = () => {
          stop()
          elapsed = 0
          audio = null
          spokenReply = false
          bar.style.width = '0%'
          find('play').textContent = '授業を再生'
          draw()
        }
      draw()
    } else {
      const tool = room.querySelector('.lab')
      if (tool) bindLab(s, index, tool)
    }
    function paint(f) {
      bar.style.width = 100 * f + '%'
      const progress = reduced ? 1 : Math.min(1, f / 0.69)
      if (range) {
        range.value = s.from + (s.to - s.from) * progress
        if (layers) layers.value = index ? 1 + Math.round((c - 1) * progress) : 1
        draw()
      } else if (moving && previousFrame !== Math.round(progress * 36)) {
        previousFrame = Math.round(progress * 36)
        room.querySelector('.classBoard').innerHTML = visual({ step: index }, t, progress)
      }
      chips.forEach((chip, i) => chip.classList.toggle('inked', i <= progress * chips.length))
      room.querySelector('.quickCheck').classList.toggle('waiting', f >= 0.72)
    }
    function play(spoken) {
      if (running) return stop()
      stop()
      running = true
      if (elapsed >= 1) {
        elapsed = 0
        audio = null
        spokenReply = false
      }
      find('play').textContent = '一時停止'
      const start = performance.now()
      const offset = elapsed
      const track = spoken ? (audio ??= new Audio('/audio/class-' + s.clip + '.mp3')) : null
      if (track) {
        track.onended = () => {
          if (running && audio === track) {
            if (!spokenReply || last?.cue === 'demo') paint(1)
            bar.style.width = '100%'
            elapsed = 1
            stop()
          }
        }
        track.play().catch(() => {
          if (!running || audio !== track) return
          status.textContent = '音声を再生できないので、文字と図で進めるよ。'
          stop()
          audio = null
          play(false)
        })
      }
      function tick(now) {
        if (!running || !room.isConnected || !modal.open) return stop()
        elapsed = track
          ? track.duration
            ? track.currentTime / track.duration
            : 0
          : Math.min(1, offset + (now - start) / 3800)
        if (!spokenReply || last?.cue === 'demo') paint(elapsed)
        else bar.style.width = elapsed * 100 + '%'
        if (elapsed >= 1) return stop()
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }
    find('play').onclick = () => play(true)
    find('reset').onclick = () => {
      stop()
      audio = null
      spokenReply = false
      elapsed = 0
      if (!reduced) paint(0)
      play(true)
    }
    if (find('read'))
      find('read').onclick = async () => {
        stop()
        const ticket = generation
        status.textContent = '音声を準備中…'
        try {
          if (!replyUrl) {
            const { mp3 } = await request('classVoice', { target: root.dataset.target, turn })
            if (mp3) replyUrl = 'data:audio/mpeg;base64,' + mp3
          }
        } catch {}
        if (ticket !== generation || !modal.open || !room.isConnected) return
        status.textContent = ''
        if (replyUrl) {
          elapsed = 0
          audio = new Audio(replyUrl)
          spokenReply = true
          play(true)
          return
        }
        const voice = window.speechSynthesis
          ?.getVoices()
          .find((v) => /^ja([-_]JP)?$/i.test(v.lang) && v.localService)
        if (!voice) {
          status.textContent = '端末に日本語の声がないよ。「授業を再生」で先生の解説をきいてね。'
          return
        }
        const u = new SpeechSynthesisUtterance(last.reply)
        u.voice = voice
        u.lang = 'ja-JP'
        u.rate = 0.9
        window.speechSynthesis.speak(u)
      }
    function go(i) {
      if (pending) return
      position = undefined
      initial = { autoVoice: initial.autoVoice }
      index = i
      render()
      modal.scrollTop = 0
      find('step' + index).focus({ preventScroll: true })
    }
    scenes.forEach((_, i) => {
      find('step' + i).onclick = () => go(i)
    })
    const response = room.querySelector('.response')
    find('hint').onclick = () => {
      response.textContent = s.hint
      chips.forEach((chip) => chip.classList.add('inked'))
    }
    find('next').onclick = () => {
      if (complete) {
        stop()
        const again = scenes.findIndex((x) => x.check.tries > 1)
        const draft = state.kid.draft
        const canFinish =
          screenName === 'session' &&
          draft?.phase === 'guide' &&
          root.dataset.target === 'l.' + draft.key
        room.querySelector('.quickCheck').innerHTML = `<b>全ステップをクリア！</b>
          <h3>１回でできたのは ${scenes.filter((x) => x.check.tries === 1).length} / ${scenes.length} 問</h3>
          <p>教室での練習だよ。最初の答えはそのままだよ。</p>
          <footer>${action('review', again < 0 ? '最初から見る' : '迷ったところを見る', 'soft')}${action('exit', canFinish ? 'まとめに進む' : '問題にもどる', 'deep')}</footer>`
        find('review').onclick = () => go(Math.max(0, again))
        find('exit').onclick = async () => {
          if (!canFinish) return modal.close()
          root.inert = true
          try {
            await api('draft', {
              draft: {
                ...draft,
                phase: 'sum',
                index: scenes.length - 1 - Number(scenes.at(-1).transfer),
              },
            })
            if (root.isConnected && screenName === 'session') show('session')
          } catch {
            modal.querySelector('.error').textContent = '保存できなかったよ。もう一度試してね。'
          } finally {
            root.inert = false
          }
        }
      } else go(index + 1 < scenes.length ? index + 1 : scenes.findIndex((x) => !x.check?.correct))
    }
    s.choices.forEach((choice, i) => {
      const button = find('pick' + i)
      button.disabled = !!check?.correct
      button.onclick = async () => {
        if (pending || document.body.hasAttribute('aria-busy')) return
        stop()
        pending = true
        root.inert = true
        try {
          s.check = await request('classCheck', {
            target: root.dataset.target,
            turn,
            index,
            choice,
            tries: check?.tries || 0,
          })
          if (!room.isConnected || !modal.open) return
          root.inert = false
          if (layers) {
            initial.scene = index
            initial.layers = +layers.value
          }
          render(showReply)
          find(s.check.correct ? 'next' : 'pick' + i).focus({ preventScroll: true })
        } catch (e) {
          response.textContent =
            e instanceof TypeError ? '通信を確認して、もう一度選んでね。' : e.message
        } finally {
          pending = false
          root.inert = false
        }
      }
    })
    if (initial.fresh && auto?.checked && find('read')) find('read').click()
    else if (cue === 'demo' && note && (special || moving) && !reduced) play(false)
    initial.fresh = false
    if (cue === 'formula') chips.forEach((chip) => chip.classList.add('inked'))
  }
  active.snapshot = () => ({
    scene: index,
    position,
    autoVoice: initial.autoVoice,
    layers: +room.querySelector('[aria-label="段の数"]')?.value || undefined,
  })
  render(!!initial.reply, initial.reply && last?.action === 'ai' ? last.cue : 'stay')
}
