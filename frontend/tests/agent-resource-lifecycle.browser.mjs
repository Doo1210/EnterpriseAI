// Run after npm run build with the Playwright settings used by demo-reset.browser.mjs.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { stageBatchRevocation } from './grantDialog.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 820 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const visit = path => page.goto(server.resolvedUrls.local[0] + '#' + path)
  const dialog = page.locator('.el-message-box:visible')
  const manager = page.locator('.grant-manager:visible')
  const press = (panel, name) => panel.getByRole('button', { name, exact: true }).click()
  const cases = [
    ['models', 'DeepSeek-V4.1-Flash-1017'],
    ['skills', '文档总结'],
    ['mcp', '企业文档'],
    ['assistants', '文档整理助理', '助理'],
    ['knowledge', '设计交付规范', '知识库'],
    ['agent-directory/ontology', '项目交付本体'],
    ['agent-directory/workflow', '知识入库流程'],
  ]
  for (const [directory, term, verify] of cases) {
    async function installDirectory() {
      if (!directory.startsWith('agent-directory/')) return
      const id = directory.split('/')[1]
      await visit('/admin/plugins/plugin-sample-' + id)
      await press(page, '重试安装')
      await press(page, '确认重试安装')
      await page.getByRole('link', { name: id === 'ontology' ? '本体' : '工作流', exact: true }).waitFor()
    }
    await installDirectory()
    const path = '/admin/' + directory + '?q=' + encodeURIComponent(term)
    await visit(path)
    const card = page.locator('.assistant-card').filter({ hasText: term }).first()
    await card.waitFor()
    const name = await card.getAttribute('aria-label')
    const count = card.locator('.resource-card-authorization-count')
    const original = await count.textContent()
    assert.match(original, /已授权 [1-9]\d* 人/)
    const status = card.locator('[data-status="已停用"]')
    const choose = async action => {
      await card.hover()
      await press(card, '更多操作：' + name)
      await page.getByRole('menuitem', { name: action, exact: true }).click()
    }
    await choose('停用')
    await press(dialog, '取消')
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(await status.count(), 0)
    await choose('停用')
    await press(dialog, '确认停用')
    await status.waitFor()
    assert.equal(await count.textContent(), original)
    if (directory === 'models') {
      await dialog.waitFor({ state: 'hidden' })
      await page.setViewportSize({ width: 320, height: 720 })
      await card.scrollIntoViewIfNeeded()
      assert(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
      if (process.env.QA_DIR) await page.screenshot({ path: process.env.QA_DIR + '/model-suspended.png', animations: 'disabled' })
    }
    if (directory === 'mcp') {
      await visit('/admin/connectors?q=' + encodeURIComponent(term))
      await page.locator('[data-resource-kind="连接器"] [data-status="已停用"]').first().waitFor()
      await visit(path)
      await status.waitFor()
    }
    await choose('启用')
    await status.waitFor({ state: 'hidden' })
    assert.equal(await count.textContent(), original)
    await choose('停用')
    await press(dialog, '确认停用')
    await status.waitFor()
    await choose('删除')
    await dialog.getByText(/逐人或批量撤回授权并保存/).waitFor()
    await press(dialog, '管理授权')
    if (process.env.QA_DIR && directory === 'models') {
      await manager.getByLabel('全选可撤回的授权').waitFor()
      await page.screenshot({ path: process.env.QA_DIR + '/model-grants.png', animations: 'disabled' })
    }
    await stageBatchRevocation(manager)
    await press(dialog, '继续编辑')
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(await count.textContent(), original)
    await press(manager, '保存权限')
    await press(dialog, '确认撤回并保存')
    await manager.waitFor({ state: 'hidden' })
    await card.getByText('已授权 0 人').waitFor()
    await status.waitFor()
    await choose('删除')
    if (verify) {
      await page.getByRole('textbox', { name: verify + '名称', exact: true }).fill(name)
      await press(page, '删除' + verify)
    } else {
      await press(dialog, '取消')
      await dialog.waitFor({ state: 'hidden' })
      await choose('删除')
      await press(dialog, '确认删除')
    }
    await card.waitFor({ state: 'detached' })
    await page.locator('.admin-list-count').filter({ hasText: /^0 / }).waitFor()
    await page.setViewportSize({ width: 1366, height: 820 })
    if (directory === 'mcp') {
      await visit('/admin/connectors?q=' + encodeURIComponent(term))
      await page.locator('.admin-list-count').filter({ hasText: /^0 .*连接器/ }).waitFor()
      assert.equal(await card.count(), 0)
    }
    await visit('/admin/members')
    await page.getByRole('button', { name: '新增用户' }).first().waitFor()
    await visit(path)
    await page.locator('.admin-list-count').filter({ hasText: /^0 / }).waitFor()
    assert.equal(await card.count(), 0)
    await page.reload()
    if (directory.startsWith('agent-directory/')) {
      await installDirectory()
      await visit(path)
    }
    await card.waitFor()
    assert.equal(await count.textContent(), original)
    assert.equal(await status.count(), 0)
    console.log('PASS', name, 'suspend, restore, revoke, delete, navigation and refresh')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
