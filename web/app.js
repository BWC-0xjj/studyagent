import {
  settings,
  connect,
  callback,
  testConnection,
  testTeacher,
  unlink,
} from './pages/connections.js'
import { tool, pageDialog, scanSheet, saveSheet } from './pages/worksheet.js'
import { dialogue, ask, readMath, previewPicker, startPreview } from './learning/tutor.js'
import { notebook, openSource } from './pages/notebook.js'
import { welcome, gradeOptions } from './pages/welcome.js'
import { silence } from './learning/speech.js'
import { icon } from './ui/art.js'
import {
  state,
  esc,
  screenName,
  setScreen,
  show,
  api,
  app,
  modal,
  notice,
  popup,
  btn,
  header,
  foot,
} from './ui/common.js'
import { homePage, libraryPage, recordsPage, donePage } from './pages/student.js'
import {
  teacherPage,
  parentPage,
  adultGate,
  planDialog,
  photoDialog,
  form,
  field,
} from './pages/adults.js'
import { startLesson, renderSession, lessonAction } from './learning/session.js'
import { familyAction, familySubmit, childLogin } from './pages/family.js'
let busy = false
function navigate(name = 'home') {
  modal.close()
  modal.replaceChildren()
  silence()
  setScreen(name)
  if (state.role === 'teacher') setScreen('teacher')
  if (state.role === 'parent') setScreen('parent')
  if (
    state.role === 'child' &&
    !state.kid.hasFamily &&
    (name === 'choose' || name === 'welcome' || !state.kid.schoolGrade)
  ) {
    app.innerHTML = welcome(name === 'choose')
    window.scrollTo(0, 0)
    return
  }
  if (screenName === 'session') renderSession()
  else {
    const content = {
      home: homePage,
      notebook,
      library: libraryPage,
      records: recordsPage,
      teacher: teacherPage,
      parent: parentPage,
      done: donePage,
    }[screenName]()
    app.innerHTML =
      header() +
      '<main class="wrap">' +
      content +
      '</main>' +
      (state.role === 'child' ? foot() : '')
  }
  window.scrollTo(0, 0)
}

document.addEventListener('navigate', (e) => navigate(e.detail))
document.addEventListener('command', (e) => dispatch(e.detail))
async function guard(action) {
  if (busy) return
  busy = true
  document.body.setAttribute('aria-busy', 'true')
  try {
    await action()
  } catch (e) {
    console.error(e)
    const msg = e instanceof TypeError ? '通信に失敗しました。もう一度お試しください。' : e.message
    if (modal.open) modal.querySelector('.error').textContent = msg
    else notice(msg)
  } finally {
    busy = false
    document.body.removeAttribute('aria-busy')
  }
}
async function handle(action, button) {
  const [op, x, y, z] = action.split(':')
  if (op.startsWith('family')) return familyAction(op, x)
  if (op === 'choose' && state.kid.hasFamily)
    return popup('学年をえらぶ', '<div class="gradeChoices">' + gradeOptions() + '</div>')
  if (op === 'choose' || op === 'welcome') return show(op)
  if (op === 'enrol') {
    await api('enrol', { grade: +x })
    return show()
  }
  if (op === 'logout')
    return popup(
      'ログアウト',
      (state.room || state.parent || state.kid.hasFamily
        ? '<p>再ログイン用の ID と暗証番号を確認してください。</p><p>' +
          (state.room
            ? '教室 ID　' + state.room
            : state.parent
              ? '保護者 ID　' + state.parent.id
              : '子ども ID　' + state.kid.id) +
          '</p>'
        : '<p>ログアウトすると、この体験の記録には戻れません。</p>') +
        btn('exitNow', 'ログアウトする', 'deep'),
    )
  if (op === 'exitNow') {
    await api('logout')
    show('welcome')
    if (state.revokeWarning)
      popup(
        'ログアウトしました',
        '<p>ChatGPT 側の解除は確認できませんでした。ChatGPT の設定を確認してください。</p>',
      )
    return
  }
  if (op === 'silence') return silence()
  if (op === 'camera') {
    await api('camera', { enabled: x === 'on' })
    return show()
  }
  if (op === 'notebook') {
    await api('state')
    return show('notebook')
  }
  if (op === 'houseSettings' || op === 'connections') return settings()
  if (op === 'studyGPT')
    return popup(
      '保護者の方へ',
      '<p>連携済みの ChatGPT で保護者ご本人が認証し、学習する子どもを選んでください。個人プランの利用枠は使いません。</p>' +
        (state.hosted
          ? ''
          : field('guardian', '保護者 ID', 'text', 'maxlength="10" autocomplete="off"')) +
        btn('startStudyGPT', 'Continue with ChatGPT', 'gpt'),
    )
  if (op === 'startStudyGPT')
    return connect(
      button,
      modal.querySelector('[name=guardian]')?.value.trim().toLowerCase(),
      undefined,
      true,
    )
  if (op === 'enterStudy') {
    const ticket = modal.querySelector('[data-ticket]').dataset.ticket
    await api('enterStudy', { ticket, id: x })
    return show()
  }
  if (op === 'unlinkIdentity') {
    await api('unlinkIdentity')
    show()
    return settings()
  }
  if (op === 'connectGPT') return connect(button)
  if (op === 'loginGPT') return connect(button, '')
  if (op === 'selectGPT') return connect(button, '', x)
  if (op === 'restoreGPT')
    return connect(button, modal.querySelector('input[name=id]').value.trim())
  if (op === 'platformConfirm')
    return popup(
      '家庭の AI を切り替えますか？',
      '<p>保存した教室用のキーを削除し、全員の許可をリセットします。</p>' +
        btn('platformAI', '切り替える', 'deep'),
    )
  if (op === 'platformAI') {
    await api(op)
    return show()
  }
  if (op === 'stopClassroom') {
    await api('childClassroom', { enabled: false })
    show()
    return settings()
  }
  if (op === 'previewPicker') return previewPicker()
  if (op === 'testTeacher') return testTeacher()
  if (op === 'testCurrent') return testConnection({ useCurrent: true })
  if (op === 'unlinkAI')
    return popup(
      'AI 連携を解除しますか？',
      '<p>この端末から保存したキーや ChatGPT 連携を削除します。学習記録は残ります。</p>' +
        btn('unlinkNow', '解除する', 'deep'),
    )
  if (op === 'unlinkNow') return unlink()
  if (op === 'consentAI') {
    await api('consentAI', { enabled: x === 'on', provider: state.kid.ai.provider })
    return show()
  }
  if (op === 'tool') return tool(x)
  if (op === 'wholePage') return pageDialog()
  if (op === 'scanSheet') return scanSheet()
  if (op === 'capture') return photoDialog(true)
  if (op === 'classroom' || op === 'study') {
    if (state.kid.draft.phase === 'solo') await lessonAction('hint')
    return dialogue('l.' + state.kid.draft.key, undefined, op)
  }
  if (op === 'talk') return dialogue(x)
  if (op === 'ask') return ask(x)
  if (op === 'readMath') return readMath(x)
  if (op === 'evidence') return photoDialog(true, x)
  if (op === 'addEvidence') {
    await api('supplement', {
      source: x,
      photo: modal.querySelector('canvas').toDataURL('image/jpeg', 0.82),
    })
    return readMath(x, true)
  }
  if (op === 'sendCapture' || op === 'sendScan') {
    const known = new Set(state.kid.sources.map((s) => s.id))
    await api('capture', { photo: modal.querySelector('canvas').toDataURL('image/jpeg', 0.82) })
    show('notebook')
    if (op === 'sendScan') return readMath(state.kid.sources.find((s) => !known.has(s.id)).id)
    return
  }
  if (op === 'variant') {
    const old = new Set(state.kid.sources.map((s) => s.id))
    await api('variant', { source: x })
    show('notebook')
    return openSource(
      'solve',
      state.kid.sources.find((s) => !old.has(s.id) && s.info?.parent === x).id,
    )
  }
  if (op === 'similar')
    return startLesson(state.kid.sources.find((s) => s.id === x).topic, 'similar', false, x)
  if (['solve', 'image', 'checkSource', 'correctReference'].includes(op)) return openSource(op, x)
  if (op === 'eraseSource')
    return popup(
      'この問題を削除しますか？',
      '<p>要約、ドリル、練習記録も消えます。同じページの別の問題がある間はページ写真が残ります。</p>' +
        btn('removeSource:' + x, '削除する', 'deep'),
    )
  if (['rejectSource', 'removeSource'].includes(op)) {
    await api(op, { source: x })
    return show()
  }
  if (op === 'close') return modal.close()
  if (op === 'account')
    return popup(
      'アカウント',
      '<p>' +
        (state.nickname ? esc(state.nickname) + '　' : '') +
        (state.kid.schoolGrade ? state.kid.schoolGrade + '年生　' : '学年未設定　') +
        (state.kid.hasFamily ? '子ども ID ' + state.kid.id : '体験中') +
        '</p><div class="stack">' +
        btn('choose', '在籍学年を変更', 'soft') +
        btn('familyLogin', 'こどもログイン', 'link') +
        btn('logout', 'ログアウト', 'link') +
        btn('parent', icon('user') + '保護者の方', 'soft') +
        btn('teacher', icon('book') + '先生の方', 'soft') +
        '</div>',
    )
  if (['home', 'records', 'library'].includes(op)) {
    window.speechSynthesis?.cancel()
    return show(op)
  }
  if (['teacher', 'parent', 'restore', 'create'].includes(op)) return adultGate(op)
  if (op === 'grade') {
    await api('grade', { grade: +x })
    return show(screenName)
  }
  if (op === 'resume') return show('session')
  if (op === 'start' || op === 'review' || op === 'replace')
    return startLesson(+x, y || op, op === 'replace', z || null)
  if (op === 'refresh' || op === 'child' || op === 'invite') {
    await api(op === 'refresh' ? 'state' : op)
    return show()
  }
  if (op === 'assign') return planDialog(x)
  if (op === 'decide')
    return popup(
      '指導の記録',
      form(
        'decision',
        '<input type="hidden" name="id" value="' +
          x +
          '"><select name="status"><option>採用</option><option>グループ変更</option><option>見送り</option><option>紙で確認・正解</option><option>紙で確認・再指導</option></select>' +
          field('memo', '理由・次のアクション', 'text', 'required maxlength="75"'),
        '保存',
      ),
    )
  if (op === 'leave' || op === 'clear')
    return popup(
      '記録を削除しますか？',
      '<p>課題、学習記録、画像が消え、教室との連携が解除されます。元には戻せません。</p>' +
        btn('erase:' + op, '削除する', 'deep'),
    )
  if (op === 'erase') {
    await api(x)
    return show()
  }
  if (op === 'photo') return photoDialog()
  if (op === 'page' || op === 'deletePage') {
    await api('page', {
      slot: +x,
      photo: op === 'page' ? modal.querySelector('canvas').toDataURL('image/jpeg', 0.82) : null,
    })
    return show()
  }
  if (screenName === 'session') return lessonAction(op, x)
}
function dispatch(action, button) {
  return guard(() => handle(action, button))
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-do]')
  if (b?.dataset.do === 'close' && modal.querySelector('.tutor')) return modal.close()
  if (b && !b.disabled) dispatch(b.dataset.do, b)
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  if (e.target.dataset.form === 'coach') return
  const data = new FormData(e.target),
    p = Object.fromEntries(data),
    op = e.target.dataset.form
  guard(async () => {
    if (op?.startsWith('family')) return familySubmit(op, p)
    if (op === 'startPreview') return startPreview(p)
    if (op === 'childClassroom') {
      await api(op, { ...p, consent: p.consent === 'on', enabled: true })
      show()
      return settings()
    }
    if (op === 'finishChatGPT') {
      await api(op, p)
      show()
      settings()
      return
    }
    if (op === 'saveConnection' && e.submitter?.value === 'test') return testConnection(p)
    if (op === 'saveConnection' || op === 'chooseGPT') {
      await api(op, p)
      show()
      if (op === 'chooseGPT') {
        settings()
        const saved = document.createElement('small')
        saved.className = 'savedStatus'
        saved.setAttribute('role', 'status')
        saved.textContent = 'モデルを変更しました。'
        modal.querySelector('[data-form=chooseGPT]')?.append(saved)
        return
      }
      return notice('保存しました。AI 利用を許可すると使えます。')
    }
    if (op === 'saveSheet') return saveSheet(e.target)
    if (op === 'chat') return ask(e.submitter?.value === 'ai' ? 'ai' : undefined, p.text)
    if (op === 'autoMark') {
      await api(op, { ...p, index: Number(p.index) })
      show('notebook')
      const a = state.kid.sources.find((s) => s.id === p.source).attempts.at(-1)
      if (!a.correct) return dialogue('n.' + p.source + '.' + p.index, 'どうして？', 'why')
      return
    }
    if (op === 'number') {
      const val = String(p.value).normalize('NFKC').trim()
      if (!/^\d{1,7}$/.test(val)) throw Error('数字を入力してください')
      return lessonAction('answer', String(Number(val)))
    }
    if (op === 'approveSource') p.topic = Number(p.topic)
    if (op === 'original') {
      await api(op, p)
      return show('notebook')
    }
    if (op === 'join') p.consent = p.consent === 'on'
    if (op === 'plan') {
      p.ids = data.getAll('ids').map(Number)
      if (p.status === '確認済み' && (!p.ids.length || p.ids.length > 3))
        throw Error('単元を１〜３つ選択してください。')
    }
    if (op === 'decision') p.value = p.status + ' · ' + p.memo
    await api(op, p)
    show()
  })
})
async function init() {
  try {
    const pairing = location.hash.match(/^#pair=(\d{6})$/)
    if (pairing) history.replaceState(null, '', '/')
    if (location.pathname === '/auth/callback') return await callback()
    await api('state')
    show()
    if (pairing) childLogin(pairing[1])
  } catch (e) {
    app.innerHTML =
      '<main class="wrap panel">起動できませんでした。サーバーを確認して再読み込みしてください。</main>'
    console.error(e)
  }
}
init()
