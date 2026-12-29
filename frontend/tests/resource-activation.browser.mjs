// Run after npm run build with the Playwright settings from demo-reset.browser.mjs.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { switchDemoAccount } from './demoAccount.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const server = await preview({
  build: { outDir: process.env.DEMO_DIST || 'dist' },
  preview: { host: '127.0.0.1', port: 0, open: false },
})
const page = await browser.newPage({ viewport: { width: 1366, height: 850 } })
page.setDefaultTimeout(6000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
const visit = path => page.goto(server.resolvedUrls.local[0] + '#' + path)
const library = (type, q = '') => visit('/work/resources' + (type === '连接器' ? '/connectors?' : '?type=' + type) + '&q=' + encodeURIComponent(q))
const card = name => page.getByRole('article', { name, exact: true })
const button = name => page.getByRole('button', { name, exact: true })
const dialog = page.getByRole('dialog')
const config = page.locator('#assistant-config-form')
const sections = page.getByRole('navigation', { name: '助理配置导航' })
const capture = async name => {
  if (process.env.QA_DIR) await page.screenshot({ path: process.env.QA_DIR + '/' + name + '.png', animations: 'disabled' })
}
async function select(section) {
  await sections.getByRole('button', { name: section, exact: true }).click()
  await config.getByRole('heading', { name: section, exact: true }).waitFor()
}
async function save() {
  await button('保存并生效').click()
  await page.locator('.save-status').getByText('已生效', { exact: true }).waitFor()
}
async function checkLibrary(type, name, action) {
  await library(type, name)
  await card(name).waitFor()
  assert.equal(await card(name).getByText('全局开启', { exact: true }).count(), 0)
  const more = button('更多操作：' + name)
  if (!action) {
    assert.equal(await more.count(), 0)
    return
  }
  await more.click()
  await page.getByRole('menuitem', { name: action, exact: true }).waitFor()
  assert.equal(await page.getByRole('menuitem', { name: /全局开启|新建助理默认开启/ }).count(), 0)
  assert.equal(await page.getByRole('switch', { name: '新建助理默认开启' }).count(), 0)
  await page.keyboard.press('Escape')
}
const examples = [['工具插件', '表格公式重算'], ['连接插件', 'QMS 质量管理']]
const serviceName = '企业文档 MCP'
const openPicker = async () => {
  await button('添加 MCP 服务').click()
  await dialog.getByLabel('搜索资源').waitFor()
}
const serviceOption = dialog.getByRole('checkbox', { name: serviceName, exact: true })
async function checkMcpReferences(scope) {
  await select('MCP')
  assert.equal(await config.getByRole('switch').count(), 0)
  assert.equal(await config.locator('.reference-card').count(), 0)
  await config.getByText('尚未添加 MCP 服务', { exact: true }).waitFor()
  await openPicker()
  assert.equal(await dialog.getByRole('checkbox', { name: '工作笔记 MCP', exact: true }).count(), scope === 'admin' ? 0 : 1)
  if (scope !== 'admin') {
    await dialog.getByRole('radio', { name: '我的', exact: true }).check()
    assert.equal(await serviceOption.count(), 0)
    await dialog.getByRole('radio', { name: '共享', exact: true }).check()
  }
  await dialog.getByLabel('搜索资源').fill('企业文档')
  await serviceOption.check()
  await button('取消').click()
  await dialog.waitFor({ state: 'hidden' })
  assert(await button('保存并生效').isDisabled())
  await page.setViewportSize({ width: 320, height: 820 })
  await openPicker()
  await serviceOption.check()
  await capture(scope + '-mcp-picker-narrow')
  const box = await dialog.boundingBox()
  assert(box.x >= 0 && box.x + box.width <= 320 && box.y >= 0 && box.y + box.height <= 820)
  await dialog.getByRole('button', { name: '添加', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  await card(serviceName).waitFor()
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await capture(scope + '-mcp-card-narrow')
  await page.setViewportSize({ width: 1366, height: 850 })
  await save()
  const savedUrl = page.url()
  await visit('/' + scope + '/assistants')
  await button('新建助理').waitFor()
  await page.goto(savedUrl)
  await card(serviceName).waitFor()
  await config.getByText('已添加 1 项', { exact: true }).waitFor()
  await openPicker()
  assert(await serviceOption.isDisabled() && await serviceOption.isChecked())
  await button('取消').click()
  await dialog.waitFor({ state: 'hidden' })
  await card(serviceName).getByRole('button', { name: '移除' }).click()
  await config.getByText('尚未添加 MCP 服务', { exact: true }).waitFor()
  await save()
  await visit('/' + scope + '/assistants')
  await button('新建助理').waitFor()
  await page.goto(savedUrl)
  await config.getByText('尚未添加 MCP 服务', { exact: true }).waitFor()
  await openPicker()
  assert(await serviceOption.isEnabled() && !await serviceOption.isChecked())
  await button('取消').click()
  await dialog.waitFor({ state: 'hidden' })
}
async function checkDefaults(prefix) {
  await select('技能')
  assert.equal(await config.locator('.reference-card').count(), 0)
  assert(await button('添加技能').isVisible())
  for (const [section, name] of examples) {
    await select(section)
    await card(name).waitFor()
    const switches = config.getByRole('switch')
    assert(await switches.count() > 1)
    const available = config.locator('input[role="switch"]:enabled')
    assert(await available.count() > 1)
    assert.equal(await config.locator('input[role="switch"]:enabled:not(:checked)').count(), 0)
    assert.equal(await config.locator('.configuration-heading p').innerText().then(text => text.split('。')[0]),
      '已开启 ' + await config.getByRole('switch', { checked: true }).count() + ' 项，共 ' + await switches.count() + ' 项')
    assert(await button('保存并生效').isDisabled())
    await capture(prefix + '-' + section)
  }
}
try {
  await checkLibrary('技能', '周报撰写', '删除')
  await checkLibrary('MCP', '工作笔记 MCP', '删除')
  await checkLibrary('工具', '表格公式重算')
  await checkLibrary('工具', '网页入库')
  await checkLibrary('连接器', 'QMS 质量管理')
  console.log('PASS resource library menus and read-only tools')
  const processConfig = '/work/assistants/assistant-process/configuration'
  await visit(processConfig)
  await checkDefaults('preset')
  for (const [section, name] of examples) {
    await select(section)
    await card(name).locator('.el-switch__core').click()
    assert(!await card(name).getByRole('switch').isChecked())
  }
  await save()
  await switchDemoAccount(page, '周可欣')
  await switchDemoAccount(page, '林知远')
  await visit(processConfig)
  for (const [section, name] of examples) {
    await select(section)
    assert(!await card(name).getByRole('switch').isChecked())
    assert.equal(await config.locator('input[role="switch"]:enabled:not(:checked)').count(), 1)
  }
  console.log('PASS per-assistant switches survive navigation and account switching')
  for (const scope of ['work', 'admin']) {
    await visit('/' + scope + '/assistants')
    await button('新建助理').click()
    await dialog.getByLabel('助理名称').fill('默认能力验证 ' + scope)
    await button('创建并配置').click()
    await checkDefaults(scope)
    await checkMcpReferences(scope)
    console.log('PASS', scope, 'MCP starts empty, picker, cancel, save, duplicate protection, removal and narrow layout')
  }
  const report = '/work/assistants/assistant-report/configuration?section=mcp'
  await visit(report)
  await card('工作笔记 MCP').getByRole('button', { name: '移除' }).click()
  await save()
  await visit('/work/assistants')
  await button('新建助理').waitFor()
  await visit(report)
  await card('项目日历 MCP').waitFor()
  assert.equal(await card('工作笔记 MCP').count(), 0)
  await visit(processConfig + '?section=tools')
  assert(!await card('表格公式重算').getByRole('switch').isChecked())
  await page.reload()
  await button('新建助理').waitFor()
  await visit(report)
  await card('工作笔记 MCP').waitFor()
  await visit(processConfig + '?section=tools')
  assert(await card('表格公式重算').getByRole('switch').isChecked())
  assert.deepEqual(errors, [])
  console.log('PASS personal and organization defaults, isolation and reload')
} finally {
  await browser.close()
  await server.close()
}
