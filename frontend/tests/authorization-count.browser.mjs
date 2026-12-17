// Run after npm run build with the same Playwright environment as demo-reset.browser.mjs.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { checkGrantDialog, stageBatchRevocation } from './grantDialog.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const server = await preview({
  build: { outDir: process.env.DEMO_DIST || 'dist' },
  preview: { host: '127.0.0.1', port: 0, open: false },
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(8000)
  const visit = path => page.goto(server.resolvedUrls.local[0] + '#' + path)
  const button = name => page.getByRole('button', { name, exact: true })
  const dialogSize = () => page.locator('.grant-manager').evaluate(el => ({ width: el.offsetWidth, height: el.offsetHeight }))
  const count = '.resource-card-authorization-count'

  for (const [type, name] of [
    ['助理', '报告助理'], ['技能', '周报撰写'], ['MCP', '工作笔记 MCP'], ['知识', '个人工作参考库'],
  ]) {
    await visit(type === '助理' ? '/work/assistants' : '/work/resources?type=' + type)
    const card = page.getByRole('article', { name, exact: true })
    await card.waitFor()
    assert(await page.locator('.resource-card-grant').count() > 0, type)
    assert.equal(await card.locator(count).count(), 0, name)
    assert.equal(await page.locator(count).filter({ hasText: '已授权 0 人' }).count(), 0, type)
    const edit = async () => {
      await card.hover()
      await button('管理授权：' + name).click()
      await checkGrantDialog(page.locator('.grant-manager:visible'))
    }
    await edit()
    const header = page.locator('.grant-manager .grant-head')
    assert.match(await header.innerText(), /已授权\s*0\s*人/, name)
    const search = page.getByPlaceholder('搜索授权名单')
    assert((await search.boundingBox()).x < (await button('新增授权').boundingBox()).x)
    const before = await dialogSize()
    await button('新增授权').click()
    await button('收起新增授权').waitFor()
    const expanded = await dialogSize()
    assert.equal(expanded.height, before.height)
    assert(expanded.width > before.width)
    const picker = await page.getByPlaceholder('搜索组织成员').boundingBox()
    const roster = await page.locator('.grant-roster').boundingBox()
    assert(picker.x + picker.width <= roster.x && (await search.boundingBox()).x >= roster.x)
    await page.getByLabel('搜索新增授权用户').fill('周可欣')
    await page.getByLabel('选中 周可欣', { exact: true }).check()
    await page.getByLabel('搜索新增授权用户').fill('宋予安')
    await page.getByLabel('选中 宋予安', { exact: true }).check()
    const pending = page.getByRole('region', { name: '待新增名单' })
    const allPending = pending.getByLabel('全选待新增成员')
    const batchGrant = pending.getByLabel('批量设置授权')
    const removePending = pending.getByRole('button', { name: '批量移除' })
    assert(await allPending.isVisible())
    assert(await batchGrant.isHidden() && await removePending.isHidden())
    assert.equal(await button('清空').count(), 0)
    await pending.getByLabel('选择 周可欣').check()
    assert(await removePending.isVisible())
    assert(await allPending.evaluate(el => el.indeterminate))
    if (type === '技能' || type === '知识') {
      const batch = await batchGrant.boundingBox()
      const member = await page.getByLabel('周可欣的授权权限').boundingBox()
      assert.equal(batch.x, member.x)
      const permission = type === '技能' ? 'copy' : 'edit'
      await batchGrant.selectOption(permission)
      assert.equal(await page.getByLabel('周可欣的授权权限').inputValue(), permission)
      assert.equal(await page.getByLabel('宋予安的授权权限').inputValue(), 'use')
    } else {
      assert(await batchGrant.isHidden())
      await pending.getByLabel('选择 周可欣').uncheck()
    }
    assert(await batchGrant.isHidden() && await removePending.isHidden())
    await allPending.check()
    await pending.getByLabel('选择 周可欣').uncheck()
    await removePending.click()
    assert(await batchGrant.isHidden() && await removePending.isHidden())
    assert(!(await page.getByLabel('选中 宋予安', { exact: true }).isChecked()))
    assert.equal(await pending.locator('.grant-row').count(), 1)
    await button('收起新增授权').click()
    await page.getByRole('region', { name: '待新增名单' }).getByText('周可欣', { exact: true }).waitFor()
    assert.deepEqual(await dialogSize(), before)
    await button('保存权限').click()
    await page.locator('.grant-manager').waitFor({ state: 'hidden' })
    assert.equal((await card.locator(count).textContent()).trim(), '已授权 1 人', name)
    await edit()
    assert.match(await header.textContent(), /已授权\s*1\s*人/, name)
    await page.getByLabel('选择 周可欣', { exact: true }).check()
    if (type === '技能' || type === '知识') {
      const batch = await page.getByLabel('批量修改权限').boundingBox()
      const member = await page.getByLabel('周可欣的授权权限').boundingBox()
      assert.equal(batch.x, member.x)
      assert.equal(batch.width, member.width)
      assert(batch.x + batch.width <= (await button('批量撤回').boundingBox()).x)
    }
    await button('取消选择').click()
    await button('撤回 周可欣的授权').click()
    await button('保存权限').click()
    await button('确认撤回并保存').click()
    await page.locator('.grant-manager').waitFor({ state: 'hidden' })
    assert.equal(await card.locator(count).count(), 0, name)
    await edit()
    assert.match(await header.innerText(), /已授权\s*0\s*人/, name)
    await page.keyboard.press('Escape')
    await page.locator('.grant-manager').waitFor({ state: 'hidden' })
    console.log('PASS —', type, '卡片仅显示非零人数，管理授权弹窗从 0 人变为 1 人，撤回后恢复 0 人')
  }

  const totals = []
  for (const [path, type] of Object.entries({
    assistants: '助理', models: '模型', skills: '技能', mcp: 'MCP', knowledge: '知识',
    tools: '工具', connectors: '连接器', extensions: '能力扩展', workbenches: '工作台',
  })) {
    await visit('/admin/' + path)
    const cards = page.locator('[data-resource-kind="' + type + '"]')
    await cards.first().waitFor()
    const labels = (await cards.locator(count).allTextContents()).map(label => label.trim())
    assert.equal(labels.length, await cards.count(), type)
    for (const label of labels) assert.match(label, /^已授权 \d+ 人$/, type)
    totals.push(...labels)
    if (type === '工具') {
      const tool = cards.filter({ hasText: '已授权 0 人' }).first()
      await tool.hover()
      await tool.getByRole('button', { name: /^管理授权：/ }).click()
      await checkGrantDialog(page.locator('.grant-manager:visible'))
      assert.match(await page.locator('.grant-manager .grant-head').textContent(), /已授权\s*0\s*人/)
      await page.keyboard.press('Escape')
      await page.locator('.grant-manager').waitFor({ state: 'hidden' })
    }
    console.log('PASS — 后台', type, labels.length, '张卡片')
  }
  assert(totals.includes('已授权 0 人'))
  assert(totals.some(label => label !== '已授权 0 人'))

  const manager = page.locator('.grant-manager:visible')
  await visit('/admin/members/lin/resources')
  for (const type of ['助理', '技能', 'MCP']) {
    await page.locator('.member-resource-nav').getByRole('button', { name: type, exact: true }).click()
    const card = page.locator(`[data-resource-kind="${type}"]`).filter({ has: page.getByRole('button', { name: /^管理授权：/ }) }).first()
    await card.hover()
    await card.getByRole('button', { name: /^管理授权：/ }).click()
    await checkGrantDialog(manager)
    await manager.getByRole('button', { name: '取消', exact: true }).click()
    await manager.waitFor({ state: 'hidden' })
  }
  console.log('PASS — 用户管理中助理、技能和 MCP 的授权弹窗')

  await visit('/admin/skills?q=' + encodeURIComponent('文档总结'))
  const skill = page.getByRole('article', { name: '文档总结', exact: true })
  await skill.hover()
  await button('管理授权：文档总结').click()
  await manager.getByLabel('搜索授权名单').fill('周可欣')
  await stageBatchRevocation(manager)
  await button('确认撤回并保存').click()
  await manager.waitFor({ state: 'hidden' })
  await skill.hover()
  await button('管理授权：文档总结').click()
  const roster = manager.getByRole('region', { name: '当前授权列表' })
  await roster.getByText('林知远', { exact: true }).waitFor()
  assert.equal(await roster.getByText('周可欣', { exact: true }).count(), 0)
  await manager.getByRole('button', { name: '取消', exact: true }).click()
  await manager.waitFor({ state: 'hidden' })
  console.log('PASS — 筛选后全选撤回，保留名单外成员的授权')

  await visit('/admin/knowledge')
  const library = page.locator('[data-resource-kind="知识"]').first()
  await library.hover()
  await library.getByRole('button', { name: /^管理授权：/ }).click()
  await button('新增授权').press('Enter')
  await page.keyboard.press('Tab')
  const picker = page.locator('.grant-picker')
  assert(await picker.locator('input[type=radio]:focus').count())
  await page.setViewportSize({ width: 320, height: 740 })
  const search = await page.getByPlaceholder('搜索授权名单').boundingBox()
  const toggle = await button('收起新增授权').boundingBox()
  const tree = await picker.boundingBox()
  assert(tree.y + tree.height <= search.y && search.x + search.width <= toggle.x)
  assert(toggle.x + toggle.width <= 320)
  const expandedSize = await dialogSize()
  await button('收起新增授权').click()
  await button('新增授权').waitFor()
  assert.deepEqual(await dialogSize(), expandedSize)
  console.log('PASS — 后台授权的键盘选人顺序与窄屏工具栏')
} finally {
  await browser.close()
  server.httpServer.close()
}
