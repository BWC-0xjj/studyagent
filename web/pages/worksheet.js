import { lab, bindLab } from '../learning/lab.js'
import { state, btn, esc, modal, popup, api, show } from '../ui/common.js'
export function aiSettings(k) {
  if (state.connections?.classroom && !k.ai.adultOnly)
    return btn('familyGrant:' + k.id, 'この子の AI 利用設定', 'soft')
  if (!k.ai.provider) return '<p>AIへの接続は未設定です。端末内の計算式チェックを使えます。</p>'
  return (
    '<section class="ai"><b>AIでページを読み取る・質問する</b><p>送信先　' +
    esc(k.ai.provider) +
    '</p><small>' +
    (k.ai.adultOnly
      ? 'この許可は保護者用です。子どもの教室は「接続を管理」で別に設定します。'
      : '一括許可では教室・質問・写真の読み取りと学習履歴の参照を許可します。個別設定は「家族の管理」から変更できます。') +
    '「ページを送信」で写真全体を、「AIに聞く」で問題・答え・途中式・直近の会話を送ります。利用料が発生する場合があります。架空の教材のみ。利用停止後も問題帳は残ります。</small>' +
    btn(
      'consentAI:' + (k.ai.enabled ? 'off' : 'on'),
      k.ai.adultOnly
        ? k.ai.enabled
          ? '保護者のAI利用を停止'
          : '保護者のAI利用を許可'
        : k.ai.enabled
          ? 'AI利用を停止'
          : 'この子の全機能を一括許可',
      'soft',
    ) +
    (!k.camera ? '<p>写真を送るには写真の追加も許可してください。</p>' : '') +
    '</section>'
  )
}
export function pageDialog() {
  popup(
    '１ページずつ読み取る',
    `<div class="ai"><p>名前や顔のないサンプルを選んでね。最大12問。送信先　${esc(state.kid.ai.provider)}</p>${state.kid.room ? '<p>保存すると、選ばなかった問題も含むページ写真を先生が見られます。</p>' : ''}
 <input type="file" id="wholePage" accept="image/jpeg,image/png,image/webp">
 <canvas hidden></canvas><div hidden>${btn('scanSheet', 'ページを送信', 'deep')}</div></div>`,
  )
  const input = modal.querySelector('#wholePage'),
    canvas = modal.querySelector('canvas')
  input.onchange = async () => {
    const file = input.files[0]
    canvas.hidden = canvas.nextElementSibling.hidden = true
    if (!file) return
    try {
      const img = await createImageBitmap(file)
      const scale = Math.min(1, 1800 / Math.max(img.width, img.height))
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      img.close()
      canvas.hidden = canvas.nextElementSibling.hidden = false
    } catch {
      modal.querySelector('.error').textContent = '別の画像を選んでね。'
    }
  }
}
export async function scanSheet() {
  const photo = modal.querySelector('canvas').toDataURL('image/jpeg', 0.85)
  const status = modal.querySelector('.error')
  status.textContent = '問題と途中式を読み取っています…'
  const r = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op: 'scanSheet', photo }),
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error)
  if (!modal.open) return
  popup(
    '読み取りを確認',
    `<div class="ai"><details open><summary>元の写真を確認</summary><img src="${photo}" alt="ページ全体"></details>
 <p>写真と見くらべて、違うところは直そう。必要な問題にチェックを入れてね。問題を分けられなかったら、少しずつ撮り直してね。</p>
 <form data-form="saveSheet" data-sheet="${data.sheet}">${data.items
   .map(
     (x, i) => `<fieldset>
 <label><input type="checkbox" name="keep"> ${esc(x.label) || i + 1}　問題帳に追加</label>
 <label>問題文<textarea name="question" maxlength="600">${esc(x.question)}</textarea></label>
 <label>書いた答え（${esc(x.unit) || '数字のみ'}）<input name="answer" maxlength="60" value="${esc(x.answer)}"></label>
 <label>途中式（１行ずつ）<textarea name="work" maxlength="3200">${esc(x.work.join('\n'))}</textarea></label>
 <small>${x.relation ? 'この式で確認　' + esc(x.relation) : '条件を確認するまで採点しません。'}</small>
 <label><input name="hold" type="checkbox" ${!x.relation ? 'checked disabled' : ''}> 判定を保留する</label></fieldset>`,
   )
   .join('')}
 <label><input type="checkbox" required> 問題・式・答えを確認したよ</label>
 <button type="submit" class="deep">選んだ問題を保存</button></form></div>`,
  )
}
export async function saveSheet(form) {
  const items = [...form.querySelectorAll('fieldset')]
    .map((el, index) => {
      const { question, answer, work, hold, keep } = el.elements
      return keep.checked
        ? {
            index,
            question: question.value,
            answer: answer.value,
            work: work.value,
            hold: hold.checked,
          }
        : null
    })
    .filter(Boolean)
  if (!items.length) throw Error('追加する問題にチェックを入れてね。')
  await api('saveSheet', { sheet: form.dataset.sheet, items, confirmed: true })
  show(state.role === 'parent' ? 'parent' : 'notebook')
}
export function workView(info) {
  if (!info) return ''
  return (
    '<small>' +
    esc(info.label) +
    '　' +
    esc(info.unit) +
    '</small>' +
    (info.work.length
      ? '<details open><summary>途中式の確認</summary>' +
        info.work
          .map(
            (s) =>
              '<p>' +
              esc(s.line) +
              '<br><small class="' +
              (s.mismatch ? 'mismatch' : '') +
              '">' +
              esc(s.note) +
              '</small></p>',
          )
          .join('') +
        '<small>等号の左右だけを確認します。考え方は一緒に見直そう。</small></details>'
      : '') +
    (info.raw
      ? '<details><summary>最初の読み取り</summary><p>' +
        esc(info.raw.question) +
        '　' +
        esc(info.raw.answer) +
        '</p><p>' +
        esc(info.raw.work.join(' / ')) +
        '</p></details>'
      : '')
  )
}

export function tool(source) {
  const { info, question } = state.kid.sources.find((s) => s.id === source)
  popup(
    '動かして考える',
    '<p>' + esc(question) + '</p>' + lab(info.lab, 0) + '<p>' + esc(info.lab.hint) + '</p>',
  )
  bindLab(info.lab, 0, modal.querySelector('.lab'))
}
