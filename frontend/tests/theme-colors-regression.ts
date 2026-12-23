import assert from 'node:assert/strict'
import { contrast, organizationThemes, parseTheme, themeHex, themeVars, validTheme } from '@/themeColors'

assert.equal(contrast('#000000', '#ffffff'), 21)
assert.equal(parseTheme(' #FEc '), '#ffeecc')
assert.equal(parseTheme('9AB'), '#99aabb')
for (const invalid of ['', '#', '#xyy', '#12345', '##ff0', '00000000', 'rgb(1,2,3)', 'blue']) {
  assert.equal(parseTheme(invalid), undefined)
}
for (const [id, { hex }] of Object.entries(organizationThemes)) {
  assert.equal(parseTheme(hex.slice(1).toUpperCase()), id)
  assert(validTheme(id))
  assert.equal(themeHex(id), hex)
  assert.deepEqual(themeVars(id), themeVars(hex))
}

// 覆盖黑白、饱和色、灰阶临界值以及浅色按钮上的深色文字。
const samples = new Set<string>()
for (let level = 0; level <= 255; level++) samples.add(level.toString(16).padStart(2, '0').repeat(3))
for (let code = 0; code < 4096; code++) samples.add(code.toString(16).padStart(3, '0').replace(/./g, '$&$&'))
for (const digits of samples) {
  const hex = '#' + digits
  assert(validTheme(hex))
  const colors = themeVars(hex)
  const buttons = [colors['--action-fill'], colors['--action-hover'], colors['--action-active']]
  assert.equal(buttons[0], hex)
  assert.equal(new Set(buttons).size, 3, hex)
  for (const bg of buttons) {
    assert(contrast(bg, colors['--action-ink']) >= 4.5, hex)
    assert(contrast(bg, '#ffffff') >= 3 || contrast(colors['--action-border'], '#ffffff') >= 3, hex)
  }
  for (const bg of ['#ffffff', colors['--soft']]) assert(contrast(colors['--accent'], bg) >= 4.5, hex)
  assert.deepEqual(Object.keys(colors).sort(), [
    '--accent', '--action-active', '--action-border', '--action-fill', '--action-hover', '--action-ink', '--soft',
  ])
}
console.log('PASS — theme color parsing, limited scope, button states and selection contrast')
