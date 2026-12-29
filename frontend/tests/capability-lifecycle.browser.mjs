// Run after npm run build with the Playwright settings used by demo-reset.browser.mjs.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { stageBatchRevocation } from './grantDialog.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 840 } })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const visit = path => page.goto(server.resolvedUrls.local[0] + '#' + path)
  const dialog = page.locator('.el-message-box:visible')
  const manager = page.locator('.grant-manager:visible')
  const button = (parent, name) => parent.getByRole('button', { name, exact: true })
  const status = '[data-status="已停用"]'
  const cases = [
    ['connectors', '项目日历 MCP', 'MCP', '?type=MCP', 'mcp'],
    ['extensions', '知识引擎', '能力扩展', '/extensions', 'knowledge'],
    ['workbenches', '辅助设计工作台', '工作台', '/workbenches'],
    ['tools', '工艺参数校核', '工具', '?type=工具', 'tools'],
    ['connectors', 'QMS 质量管理', '连接器', '/connectors', 'connectors'],
  ]
  for (const [directory, name, type, path, section] of cases) {
    const adminUrl = '/admin/' + directory + '?q=' + encodeURIComponent(name)
    const portalUrl = '/work/resources' + path + (path.startsWith('?') ? '&' : '?') + 'q=' + encodeURIComponent(name)
    const card = page.getByRole('article', { name: type === 'MCP' ? /^项目日历( MCP)?$/ : new RegExp('^' + name + '(（演示）)?$') })
    const count = card.locator('.resource-card-authorization-count')
    const toggle = card.getByRole('switch')
    const hasSwitch = ['能力扩展', '工作台'].includes(type)
    const category = hasSwitch ? '交互插件' : ({ 工具: '工具插件', 连接器: '连接插件' })[type] ?? type
    const choose = async action => {
      await card.hover()
      await button(card, '更多操作：' + await card.getAttribute('aria-label')).click()
      await page.getByRole('menuitem', { name: action, exact: true }).click()
    }
    const checkPortal = async suspended => {
      await visit(portalUrl)
      await page.locator('.asset-catalog').waitFor()
      await card.waitFor()
      assert.equal(await card.locator(status).count(), Number(suspended))
      if (type === '连接器') {
        assert.equal(await toggle.isChecked(), !suspended)
        assert.equal(await toggle.isDisabled(), suspended)
      }
      if (hasSwitch) {
        assert.equal(await toggle.isChecked(), !suspended)
        assert.equal(await toggle.isDisabled(), suspended)
        if (suspended) {
          const url = page.url()
          await card.locator('.assistant-card-body').click()
          assert.equal(page.url(), url)
          await page.setViewportSize({ width: 320, height: 720 })
          await card.scrollIntoViewIfNeeded()
          assert(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
          if (process.env.QA_DIR) await page.screenshot({ path: process.env.QA_DIR + '/' + directory + '-off.png', animations: 'disabled' })
          await page.setViewportSize({ width: 1366, height: 840 })
        }
      }
      if (type === 'MCP') {
        await visit('/work/resources/connectors?q=' + encodeURIComponent('项目日历'))
        const alias = page.getByRole('article', { name: '项目日历', exact: true })
        await alias.waitFor()
        assert.equal(await alias.locator(status).count(), Number(suspended))
      }
      if (type === '工作台' && suspended) {
        await visit('/work/workbenches/workbench-eid')
        await page.getByText('此工作台未向当前账号开放').waitFor()
        assert.equal(await page.locator('#workbench-items [aria-label="辅助设计工作台"]').count(), 0)
      }
      if (!section) return
      const assistant = type === '工具' ? 'assistant-process' : type === 'MCP' ? 'assistant-report' : 'assistant-review'
      await visit('/work/assistants/' + assistant + '/configuration?section=' + section)
      const form = page.locator('#assistant-config-form')
      await form.waitFor()
      if (section === 'knowledge') {
        assert.equal(await page.locator('.configuration-section-button').filter({ hasText: '知识' }).count(), Number(!suspended))
        if (!suspended) await form.getByText('设计交付规范', { exact: true }).first().waitFor()
        return
      }
      await form.getByRole('heading', { name: category, exact: true }).first().waitFor()
      assert.equal(await card.count(), Number(!suspended), name)
      if (type !== 'MCP' && !suspended) assert(await toggle.isChecked())
      if (type === '连接器') {
        await visit('/admin/assistants/assistant-org-documents/configuration?section=connectors')
        await form.locator('.connector-grid').waitFor()
        assert.equal(await card.count(), Number(!suspended), name)
        if (!suspended) assert(await toggle.isChecked())
      }
    }
    await checkPortal(false)
    await visit(adminUrl)
    const before = await count.innerText()
    assert.match(before, /已授权 [1-9]/)
    await choose('停用')
    await button(dialog, '取消').click()
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(await card.locator(status).count(), 0)
    await choose('停用')
    await button(dialog, '确认停用').click()
    await card.locator(status).waitFor()
    assert.equal(await count.innerText(), before)
    await checkPortal(true)
    await visit('/admin/members/lin/resources')
    await button(page.locator('.member-resource-nav'), category).click()
    await page.getByLabel('搜索' + category, { exact: true }).fill(name)
    await card.locator(status).waitFor()
    await visit(adminUrl)
    await choose('启用')
    await card.locator(status).waitFor({ state: 'hidden' })
    assert.equal(await count.innerText(), before)
    await checkPortal(false)
    await visit(adminUrl)
    await card.hover()
    const upgrade = button(card, '升级授权版本：' + await card.getAttribute('aria-label'))
    if (await upgrade.count()) {
      await upgrade.click()
      await button(dialog, '确认升级').click()
      await upgrade.waitFor({ state: 'detached' })
    }
    await choose('删除')
    await dialog.getByText(/逐人或批量撤回授权并保存/).waitFor()
    await button(dialog, '管理授权').click()
    await stageBatchRevocation(manager)
    await button(dialog, '确认撤回并保存').click()
    await manager.waitFor({ state: 'hidden' })
    await card.getByText('已授权 0 人').waitFor()
    await choose('删除')
    await button(dialog, '确认删除').click()
    await card.waitFor({ state: 'detached' })
    await visit(portalUrl)
    await page.locator('.asset-catalog').waitFor()
    assert.equal(await card.count(), 0)
    await visit(adminUrl)
    await page.locator('.admin-list-count').waitFor()
    assert.equal(await card.count(), 0)
    await page.reload()
    await page.locator('.admin-list-count').waitFor()
    // 刷新会清空筛选条件，恢复后的样例可能不在第一页。
    await page.locator('.admin-list-search input').fill(name)
    await card.waitFor()
    assert.equal(await count.innerText(), before)
    console.log('PASS', name, 'portal label, controls, restore, revoke, deletion, refresh')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
