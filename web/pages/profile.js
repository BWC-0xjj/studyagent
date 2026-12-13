import { profile } from '../../curriculum/profile.js'
import { btn, esc } from '../ui/common.js'
export function profileView(k, child = false) {
  const { topics, counts: c } = profile(k)
  const focus = topics.find((g) => g.total > g.right)
  const next = focus
    ? '次は「' + esc(focus.skill) + '」の途中式を一つずつ見直そう。'
    : c.first
      ? '時間をおいて、新しい問題でも試そう。'
      : 'まだ判定できる初回の答えがありません。'
  return `<section class="panel insight"><span class="tag">直近７日間</span><h2>得意と見直し</h2>
 <p>${next}</p>
 <div class="insightStats"><b>初回正解　${c.right} / ${c.first}</b><span>写真　${c.photos}問</span><span>ドリル　${c.variants}問</span><span>解き直し成功　${c.redo}問</span><span>判定保留　${c.pending}問</span></div>
 ${topics
   .map(
     (
       g,
     ) => `<div class="skill"><div><b>${esc(g.skill)}</b>　${g.right} / ${g.total}　<small>${g.review ? '復習で自力正解' : g.total < 3 ? '記録を集めています' : g.right === g.total ? '順調' : '見直し候補'}</small></div>
 <progress value="${g.right}" max="${g.total}"></progress>
 ${g.miss ? '<small>' + esc(g.miss) + '</small>' : ''}</div>`,
   )
   .join('')}
 ${c.work ? '<p>途中式の等号を見直したい問題が ' + c.work + ' 問あります。写真の読み取りも確認しましょう。</p>' : ''}
 <small>初回正解は初めての教材・写真・ドリルの最初の答えで集計。保留・未回答は除外。写真は自力正解には含めません。</small>
 ${child && focus ? (focus.id != null ? btn('start:' + focus.id, 'この単元を練習する', 'deep') : btn('notebook', '問題帳を見る', 'deep')) : ''}</section>`
}
