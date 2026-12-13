// Run after npm run build with the same Playwright environment as demo-reset.browser.mjs.
import assert from 'node:assert/strict'
import { preview } from 'vite'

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
    }
    await edit()
    const header = page.locator('.grant-manager .grant-head')
    assert.match(await header.innerText(), /已授权\s*0\s*人/, name)
    await button('新增授权').click()
    await page.getByLabel('搜索新增授权用户').fill('周可欣')
    await page.getByLabel('选中 周可欣', { exact: true }).check()
    await button('保存权限').click()
    await page.locator('.grant-manager').waitFor({ state: 'hidden' })
    assert.equal((await card.locator(count).textContent()).trim(), '已授权 1 人', name)
    await edit()
    assert.match(await header.textContent(), /已授权\s*1\s*人/, name)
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
      assert.match(await page.locator('.grant-manager .grant-head').textContent(), /已授权\s*0\s*人/)
      await page.keyboard.press('Escape')
      await page.locator('.grant-manager').waitFor({ state: 'hidden' })
    }
    console.log('PASS — 后台', type, labels.length, '张卡片')
  }
  assert(totals.includes('已授权 0 人'))
  assert(totals.some(label => label !== '已授权 0 人'))
} finally {
  await browser.close()
  server.httpServer.close()
}
