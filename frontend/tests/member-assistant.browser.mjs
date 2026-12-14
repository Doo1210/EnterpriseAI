// Run from frontend after npm run build, using an isolated browser context.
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
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const open = path => page.goto(server.resolvedUrls.local[0] + '#' + path)
  const button = name => page.getByRole('button', { name, exact: true })
  const link = name => page.getByRole('link', { name, exact: true })
  const config = page.locator('#assistant-config-form')
  const menu = page.getByRole('navigation', { name: '助理配置导航' })
  const capture = async name => {
    if (process.env.QA_DIR) await page.screenshot({ path: process.env.QA_DIR + '/' + name + '.png', animations: 'disabled' })
  }
  const sections = async () => {
    await menu.waitFor()
    return menu.locator('.configuration-section-label').allTextContents()
  }
  const select = async name => {
    await menu.getByRole('button', { name, exact: true }).click()
    await config.getByRole('heading', { name, exact: true, level: 2 }).waitFor()
  }
  const switchAccount = async name => {
    await page.locator('.account-button').click()
    await page.locator('.account-menu-user strong').getByText(name, { exact: true }).click()
    await page.locator('.account-button[title="' + name + '"]').waitFor()
  }
  const enterPortal = async () => {
    await open('/work/assistants')
    await page.locator('.assistant-card[aria-label="通用助理"]').hover()
    await link('配置助理：通用助理').click()
    await config.waitFor()
  }
  const enterAdmin = async () => {
    await open('/admin/members/zhou/resources')
    await page.getByRole('radio', { name: '自有' }).check()
    await page.getByLabel('搜索助理').fill('通用')
    await page.locator('.assistant-card[aria-label="通用助理"]').hover()
    await link('查看助理：通用助理').click()
    await page.getByText('只读配置', { exact: true }).waitFor()
  }
  const assertReadOnly = async () => {
    assert.equal(await button('保存并生效').count(), 0)
    assert.equal(await config.locator('.el-checkbox, .el-switch, textarea:not([readonly]), .assistant-icon-options').count(), 0)
  }
  await open('/work/assistants')
  await switchAccount('周可欣')
  await open('/work/resources/extensions')
  for (const name of ['本体引擎', '工作流']) await page.locator(`.assistant-card[aria-label="${name}"] .portal-entry-toggle`).click()
  for (const [label, resource] of [['本体', '项目交付本体'], ['工作流', '知识入库流程']]) {
    await link(label).click()
    await page.locator(`.assistant-card[aria-label="${resource}"]`).waitFor()
  }
  await enterPortal()
  await capture('portal')
  const portal = await sections()
  assert.deepEqual(portal, ['基本信息', '系统提示词', '技能', 'MCP', '知识', '本体', '工作流', '工具', '连接器'])
  const prompt = config.getByRole('textbox', { name: '岗位职责' })
  await select('系统提示词')
  await prompt.fill('已保存的岗位职责')
  const bindings = {
    MCP: ['项目日历 MCP', '工作笔记 MCP'], 本体: ['项目交付本体'], 工作流: ['知识入库流程'],
  }
  for (const [section, names] of Object.entries(bindings)) {
    await select(section)
    for (const name of names) await config.locator('.binding-row').filter({ hasText: name }).locator('.el-checkbox').click()
  }
  await button('保存并生效').click()
  await page.getByText('助理配置已保存', { exact: true }).waitFor()
  await select('系统提示词')
  await prompt.fill('未保存的草稿')
  await open('/work/assistants/assistant-customer-writing/configuration')
  await page.getByRole('heading', { name: '客户沟通助理', exact: true }).waitFor()
  await select('MCP')
  await config.locator('.binding-row').filter({ hasText: '工作笔记 MCP' }).locator('.el-checkbox').click()
  await button('保存并生效').click()
  await page.locator('.save-status').getByText('已生效', { exact: true }).waitFor()
  await switchAccount('林知远')
  await enterAdmin()
  await capture('admin')
  assert.deepEqual(await sections(), portal)
  assert(await config.getByLabel('助理名称').evaluate(input => input.readOnly))
  await assertReadOnly()
  await select('系统提示词')
  assert.equal(await prompt.inputValue(), '已保存的岗位职责')
  await assertReadOnly()
  for (const [section, names] of Object.entries({ ...bindings, 连接器: ['项目日历 MCP'], 知识: [] })) {
    await select(section)
    if (section === 'MCP') await capture('mcp')
    assert.deepEqual((await config.locator('.binding-info strong').allTextContents()).sort(), names.toSorted())
    assert.equal(await config.getByText('已引用', { exact: true }).count(), names.length)
    await assertReadOnly()
  }
  await link('周可欣的资源').click()
  assert.equal(await page.getByLabel('搜索助理').inputValue(), '通用')
  assert(await page.getByRole('radio', { name: '自有' }).isChecked())
  console.log('PASS — member-specific sections, saved references, draft isolation and list return')

  await open('/work/assistants/assistant-customer-writing/configuration')
  await page.getByRole('heading', { name: '客户沟通助理', exact: true }).waitFor()
  const shared = await sections()
  assert.deepEqual(shared, ['基本信息', '系统提示词', '技能', 'MCP', '知识', '工具', '连接器'])
  await select('知识')
  assert.deepEqual(await config.locator('.binding-info strong').allTextContents(), ['业务邮件范例'])
  await select('MCP')
  assert.equal(await config.locator('.binding-row .el-tag').innerText(), '未授权')
  assert.doesNotMatch(await config.innerText(), /工作笔记/)
  await assertReadOnly()
  await open('/admin/members/lin/resources/assistants/assistant-customer-writing')
  await config.locator('.profile-access').waitFor()
  assert.deepEqual(await sections(), shared)
  await select('知识')
  assert.deepEqual(await config.locator('.binding-info strong').allTextContents(), ['业务邮件范例'])
  await select('MCP')
  assert.equal(await config.locator('.binding-info strong').innerText(), '工作笔记 MCP')
  assert.equal(await config.locator('.binding-row .el-tag').innerText(), '未授权')
  await assertReadOnly()
  await open('/admin/members/zhou/resources/assistants/assistant-org-documents')
  await page.getByRole('heading', { name: '文档整理助理', exact: true }).waitFor()
  assert.deepEqual(await sections(), portal)
  await select('技能')
  await button('查看技能 文档总结').waitFor()
  await assertReadOnly()
  await open('/admin/members/lin/resources/assistants/assistant-report')
  await page.getByRole('heading', { name: '报告助理', exact: true }).waitFor()
  await select('工具')
  await config.getByText('表格分析', { exact: true }).waitFor()
  await assertReadOnly()
  console.log('PASS — shared resource redaction, administrator inspection and organization assistant')

  await switchAccount('周可欣')
  await open('/work/resources/extensions')
  for (const name of ['MCP', '本体引擎', '知识引擎']) {
    await page.locator(`.assistant-card[aria-label="${name}"] .portal-entry-toggle`).click()
    await button('确认停用').click()
  }
  await enterPortal()
  const reduced = await sections()
  assert.deepEqual(reduced, ['基本信息', '系统提示词', '技能', '工作流', '工具', '连接器'])
  await switchAccount('林知远')
  await enterAdmin()
  assert.deepEqual(await sections(), reduced)
  assert.deepEqual((await config.locator('.additional-references strong').allTextContents()).sort(), ['工作笔记 MCP', '项目交付本体'])
  await page.setViewportSize({ width: 320, height: 740 })
  for (const name of reduced) {
    await select(name)
    if (name === '基本信息' || name === '连接器') await capture('narrow-' + name)
    await assertReadOnly()
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  assert.deepEqual(await config.locator('.binding-info strong').allTextContents(), ['项目日历 MCP'])
  console.log('PASS — hidden entries retain saved references, narrow layout and read-only controls')

  await page.setViewportSize({ width: 1440, height: 900 })
  const orgPath = '/admin/assistants/assistant-org-tender-review/configuration'
  const enterOrganization = async name => {
    await open('/admin/assistants')
    await page.getByLabel('搜索助理').fill(name)
    await page.locator(`.assistant-card[aria-label="${name}"]`).hover()
    await link('配置助理：' + name).click()
    await button('保存并生效').waitFor()
  }
  await enterOrganization('招投标合规审查助理')
  assert.deepEqual(await sections(), shared)
  await capture('organization')
  await button('对话').click()
  await page.getByLabel('调试消息').waitFor()
  await button('关闭临时对话').click()
  await page.getByRole('navigation', { name: '目录路径' }).getByRole('link', { name: '助理', exact: true }).click()
  assert.equal(await page.getByLabel('搜索助理').inputValue(), '招投标合规审查助理')

  await open('/work/resources/extensions')
  for (const name of ['本体引擎', '工作流']) await page.locator(`.assistant-card[aria-label="${name}"] .portal-entry-toggle`).click()
  await enterPortal()
  const editorSections = await sections()
  await select('MCP')
  await config.getByText('工作笔记 MCP', { exact: true }).waitFor()
  await open(orgPath)
  await page.getByRole('heading', { name: '招投标合规审查助理', exact: true }).waitFor()
  assert.deepEqual(await sections(), shared)
  for (const [id, label] of [['ontology', '本体'], ['workflow', '工作流']]) {
    await open('/admin/plugins/plugin-sample-' + id)
    await button('重试安装').click()
    await button('确认重试安装').click()
    await link(label).waitFor()
  }
  await open(orgPath)
  await page.getByRole('heading', { name: '招投标合规审查助理', exact: true }).waitFor()
  assert.deepEqual(await sections(), editorSections)
  const reference = name => config.locator('.binding-row').filter({ hasText: name }).locator('.el-checkbox')
  const assigned = { MCP: '项目日历 MCP', 本体: '项目交付本体', 工作流: '知识入库流程' }
  for (const [section, name] of Object.entries(assigned)) {
    await select(section)
    if (section === 'MCP') {
      assert.doesNotMatch(await config.innerText(), /工作笔记|待办清单|表格分析 MCP/)
      await capture('organization-mcp')
    }
    await reference(name).click()
  }
  await select('连接器')
  assert(await reference(assigned.MCP).locator('input').isChecked())
  await button('保存并生效').click()
  await page.locator('.save-status').getByText('已生效', { exact: true }).waitFor()
  await enterOrganization('招投标合规审查助理')
  await page.setViewportSize({ width: 320, height: 740 })
  for (const section of editorSections) {
    await select(section)
    if (assigned[section]) assert(await reference(assigned[section]).locator('input').isChecked())
    if (section === '工作流') await capture('organization-narrow')
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await enterOrganization('设备点检记录助理')
  assert.deepEqual(await sections(), [...editorSections, '资源绑定'])
  await config.getByText('设备维护系统', { exact: true }).waitFor()
  const connector = 'MES 生产执行'
  const slot = config.locator('.bindings .el-select')
  await slot.click()
  await page.getByRole('option', { name: connector }).click()
  await button('保存并生效').click()
  await page.locator('.save-status').getByText('已生效', { exact: true }).waitFor()
  await select('连接器')
  assert(await reference(connector).locator('input').isChecked())
  await reference(connector).click()
  await button('保存并生效').click()
  await page.locator('.save-status').getByText('已生效', { exact: true }).waitFor()
  await enterOrganization('设备点检记录助理')
  await select('资源绑定')
  await slot.getByText('选择连接器', { exact: true }).waitFor()
  await select('连接器')
  assert(!await reference(connector).locator('input').isChecked())
  await open('/admin/assistants/sample-assistant-service-review/configuration')
  await page.getByText('配置摘要', { exact: true }).waitFor()
  assert.deepEqual(await sections(), ['基本信息'])
  await assertReadOnly()
  await open('/admin/plugins/plugin-sample-workflow')
  await button('升级').waitFor()
  await page.reload()
  await page.getByLabel('搜索插件或插件包').waitFor()
  await open('/admin/plugins?status=待安装&feature=能力扩展')
  for (const name of ['本体引擎插件', '工作流插件']) {
    await page.locator(`.assistant-card[aria-label="${name}"] .plugin-state[data-state="待安装"]`).waitFor()
  }
  for (const name of ['本体', '工作流']) assert.equal(await link(name).count(), 0)
  assert.deepEqual(errors, [])
  console.log('PASS — organization editing, MCP scope, extension saves, package slots, debug and summary permissions')
} finally {
  await browser.close()
  await server.close()
}
