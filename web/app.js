import { loadModels, settings, connect, callback, testConnection, unlink } from './pages/connections.js'
import { tool, pageDialog, scanSheet, saveSheet } from './pages/worksheet.js'
import { dialogue, ask, readMath } from './learning/tutor.js'
import { notebook, openSource } from './pages/notebook.js'
import { welcome } from './pages/welcome.js'
import { silence } from './learning/speech.js'
import { icon } from './ui/art.js'
import {
  state,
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
let busy = false
function navigate(name = 'home') {
  modal.close()
  modal.replaceChildren()
  silence()
  setScreen(name)
  if (state.role === 'teacher') setScreen('teacher')
  if (state.role === 'parent') setScreen('parent')
  if (state.role === 'child' && (name === 'choose' || name === 'welcome' || !state.kid.schoolGrade)) {
    app.innerHTML = welcome(
      name === 'choose' || (!state.kid.schoolGrade && name === 'home' && state.kid.protected),
    )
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
      header() + '<main class="wrap">' + content + '</main>' + (state.role === 'child' ? foot() : '')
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
async function handle(action) {
  const [op, x, y, z] = action.split(':')
  if (op === 'choose' || op === 'welcome') return show(op)
  if (op === 'enrol') {
    await api('enrol', { grade: +x })
    return show()
  }
  if (op === 'logout')
    return popup(
      'ログアウト',
      '<p>再ログイン用のIDを控えてください。暗証番号未設定の体験プロフィールには戻れません。</p><p>ID　' +
        (state.room || state.kid.id) +
        '</p>' +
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
  if (op === 'connections') return settings()
  if (op === 'connectGPT') return connect()
  if (op === 'loginGPT') return connect('')
  if (op === 'selectGPT') return connect('', x)
  if (op === 'restoreGPT') return connect(modal.querySelector('input[name=id]').value.trim())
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
    return openSource('solve', state.kid.sources.find((s) => !old.has(s.id) && s.info?.parent === x).id)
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
        state.kid.schoolGrade +
        '年生　ID ' +
        state.kid.id +
        '</p><div class="stack">' +
        btn('choose', '在籍学年を変更', 'soft') +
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
  if (op === 'newKid')
    return popup(
      '新しいプロフィール',
      form(
        'newKid',
        '<p>現在のID ' +
          state.kid.id +
          ' と暗証番号を控えてください。新しいID用の暗証番号を設定します。</p>' +
          pinField(),
        '新規作成',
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
function dispatch(action) {
  return guard(() => handle(action))
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-do]')
  if (b && !b.disabled) dispatch(b.dataset.do)
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const data = new FormData(e.target),
    p = Object.fromEntries(data),
    op = e.target.dataset.form
  guard(async () => {
    if (op === 'finishChatGPT') {
      await api(op, p)
      show()
      settings()
      return
    }
    if (op === 'saveConnection' && e.submitter?.value === 'catalog') return loadModels(e.target, p)
    if (op === 'saveConnection' && e.submitter?.value === 'test') return testConnection(p)
    if (op === 'saveConnection' || op === 'chooseGPT') {
      await api(op, p)
      show()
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
    if (location.pathname === '/auth/callback') return await callback()
    await api('state')
    show()
  } catch (e) {
    app.innerHTML =
      '<main class="wrap panel">起動できませんでした。サーバーを確認して再読み込みしてください。</main>'
    console.error(e)
  }
}
init()
