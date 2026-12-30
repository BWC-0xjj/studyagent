import { createServer } from 'node:http'
import { once } from 'node:events'
import { launch } from './helpers.js'
export const items = [
  {
    label: '1',
    question: '12÷3+2',
    unit: '',
    answer: '7',
    work: ['12÷3=5', '5+2=7'],
    uncertain: false,
    kind: 'calculation',
    values: [],
  },
  {
    label: '2',
    question: '720m離れた２人が同時に向かい合って分速50mと分速70mで歩くと何分後に出会いますか。',
    unit: '分',
    answer: '6',
    work: ['50+70=120'],
    uncertain: false,
    kind: 'meeting',
    values: [50, 70, 720],
  },
  {
    label: '3',
    question: '図の面積は？',
    unit: 'cm²',
    answer: '24',
    work: [],
    uncertain: true,
    kind: 'other',
    values: [],
  },
]
export async function fixture(coachReply) {
  const requests = []
  const stub = createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const p = JSON.parse(raw)
    requests.push(p)
    const result =
      p.text.format.name === 'page'
        ? { items }
        : p.text.format.name === 'coach'
          ? coachReply?.(JSON.parse(p.input[0].content[0].text)) || {
              beats: [
                {
                  tool: 'left',
                  amount: 1,
                  marks: [],
                  note: '左の子だけ',
                  say: '左の子だけなら、縮まる距離はどうなるかな。',
                },
              ],
              ask: '何メートル短くなる？',
              check: 'left',
            }
          : { reply: '１分ごとに縮まる距離を考えよう。２人の速さを足すと？', cue: 'demo' }
    res.end(
      JSON.stringify({
        status: 'completed',
        output: [{ content: [{ type: 'output_text', text: JSON.stringify(result) }] }],
      }),
    )
  })
  stub.listen(0, '127.0.0.1')
  await once(stub, 'listening')
  const server = await launch({
    STUDY_MODEL: 'test',
    STUDY_RESPONSES_URL: 'http://127.0.0.1:' + stub.address().port + '/v1/responses',
  })
  return {
    url: server.url,
    requests,
    close() {
      server.close()
      stub.close()
    },
  }
}
