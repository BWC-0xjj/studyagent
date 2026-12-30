import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))

test('Every source folder documents its files and all relative Markdown links resolve', () => {
  function verify(dir) {
    const index = readFileSync(join(dir, 'README.md'), 'utf8')
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (dir === root && entry.name === 'references' && entry.isDirectory()) continue
      if (['node_modules', '.git', 'README.md'].includes(entry.name)) continue
      const file = join(dir, entry.name)
      if (dir !== root || !entry.name.startsWith('.env')) {
        assert.ok(index.includes(entry.name), 'Missing README entry for ' + file)
      }
      if (entry.isDirectory()) verify(file)
    }
    checkLinks(join(dir, 'README.md'))
  }
  function checkLinks(file) {
    const text = readFileSync(file, 'utf8')
    for (const [, href] of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(https?:|#)/.test(href)) continue
      assert.ok(existsSync(resolve(dirname(file), href.split('#')[0])), file + ' links to ' + href)
    }
  }
  verify(root)
  for (const name of readdirSync(join(root, 'docs'))) {
    if (name.endsWith('.md')) checkLinks(join(root, 'docs', name))
  }
})

test('Release ledger matches version, milestones, every planned feature and status totals', () => {
  const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    .version.split('.')
    .slice(0, 2)
    .join('.')
  const ledger = readFileSync(join(root, 'docs/release.md'), 'utf8')
  assert.ok(ledger.startsWith('# ' + version + ' '))
  for (let i = 1; i <= 5; i++) assert.equal(ledger.split('| M0' + i + ' |').length, 2)
  const plan = readFileSync(join(root, 'docs/product-plan.md'), 'utf8')
  const features = (text) =>
    text
      .split('\n')
      .filter((line) => /^\| [A-Z]\d\d \|/.test(line))
      .map((line) =>
        line
          .split('|')
          .slice(1, -1)
          .map((cell) => cell.trim()),
      )
  const expected = features(plan)
  const heading = '## ' + expected.length + ' 项功能交付台账'
  assert.ok(ledger.includes(heading))
  const rows = features(ledger.split(heading)[1].split('## 验证记录')[0])
  const key = ([id, title]) => id + ' ' + title
  assert.equal(new Set(expected.map(([id]) => id)).size, expected.length)
  assert.deepEqual(rows.map(key).sort(), expected.map(key).sort())
  const states = ['本机完成', '部分完成', '未完成']
  for (const [id, , status, result, next] of rows) {
    assert.ok(states.includes(status) && result && next, 'Incomplete progress row for ' + id)
  }
  for (const prefix of new Set(['', ...rows.map(([id]) => id[0])])) {
    const group = rows.filter(([id]) => id.startsWith(prefix))
    const totals = states.map((s) => group.filter((row) => row[2] === s).length)
    const label = prefix ? prefix + ' ' : '总计 |'
    const summary = ledger.split('\n').filter((line) => line.startsWith('| ' + label))
    assert.equal(summary.length, 1, 'Summary row for ' + label)
    assert.deepEqual(summary[0].split('|').slice(2, -1).map(Number), [...totals, group.length])
  }
})
