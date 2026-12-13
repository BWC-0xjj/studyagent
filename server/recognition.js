// The model and WASM are local packages. Only the cropped exercise enters the worker.
let queue = Promise.resolve(),
  waiting = 0
async function scan(photo) {
  if (!photo || waiting >= 3) return { text: '', reason: '写真を確認できません。式を入力できます。' }
  waiting++
  const result = queue.then(async () => {
    let worker
    try {
      const { createWorker, PSM } = require('tesseract.js')
      const { langPath } = require('@tesseract.js-data/eng')
      worker = await createWorker('eng', 1, { langPath, cacheMethod: 'none', errorHandler: () => {} })
      const bytes = Buffer.from(photo.split(',')[1], 'base64')
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: '0123456789+-.xX*/()=?',
        user_defined_dpi: '180',
      })
      const { data } = await worker.recognize(bytes)
      const text = data.text.trim().replace(/[xX]/g, '×').slice(0, 120)
      return { text, confidence: data.confidence }
    } catch {
      return { text: '', reason: '自動読み取りができません。写真を見ながら入力してね。' }
    } finally {
      if (worker) await worker.terminate()
      waiting--
    }
  })
  queue = result.catch(() => {})
  return result
}
module.exports = scan
