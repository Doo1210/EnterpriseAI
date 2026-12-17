// Run after npm run build with an isolated browser, as in skill-detail.browser.mjs.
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
  const visit = path => page.goto(server.resolvedUrls.local[0] + '#' + path)
  const button = name => page.getByRole('button', { name, exact: true })
  const card = name => page.getByRole('article', { name, exact: true })
  const detail = page.locator('.asset-detail-page')
  const main = detail.locator('.asset-detail-main')
  const rail = detail.locator('.asset-detail-rail')
  const search = page.locator('.page-toolbar').getByRole('textbox')
  const back = name => detail.locator('.page-controls').getByRole('link', { name, exact: true }).click()
  const capture = async name => {
    if (process.env.QA_DIR) await page.screenshot({ path: process.env.QA_DIR + '/' + name + '.png', animations: 'disabled' })
  }
  const switchUser = async name => {
    await page.locator('.account-button').click()
    await page.locator('.account-menu-user strong').getByText(name, { exact: true }).click()
    await page.locator('.account-button[title="' + name + '"]').waitFor()
  }
  const open = async (name, link = card(name).locator('.assistant-card-link')) => {
    await link.click()
    await detail.getByRole('heading', { level: 1, name, exact: true }).waitFor()
    await rail.getByText('资产信息', { exact: true }).waitFor()
    await rail.getByText('配置引用', { exact: true }).waitFor()
  }
  const member = async (section, name, scope) => {
    await visit('/admin/members/zhou/resources')
    await button(section).click()
    await page.getByRole('radio', { name: scope }).check()
    await search.fill(name)
    const footer = card(name).locator('.resource-card-footer-details')
    if (scope === '自有') assert.match(await footer.innerText(), /自有/)
    else assert.match(await footer.innerText(), /企业组织 授权/)
    if (section === 'MCP') {
      const item = card(name)
      await item.hover()
      assert.deepEqual(await item.locator('.assistant-action-primary').allTextContents(), ['管理授权'])
      assert.deepEqual(await item.locator('.assistant-action-secondary').allTextContents(), ['查看'])
      if (process.env.QA_DIR) await item.screenshot({ path: process.env.QA_DIR + '/mcp-member-' + scope + '-actions.png', animations: 'disabled' })
      await button('管理授权：' + name).click()
      await button('新增授权').waitFor()
      await page.keyboard.press('Escape')
      await page.locator('.grant-manager').waitFor({ state: 'hidden' })
      await item.hover()
      await open(name, item.getByRole('link', { name: '查看 MCP：' + name }))
    } else await open(name)
    assert.equal(await detail.locator('.page-toolbar-controls').count(), 0)
    assert.equal(await detail.locator('.asset-detail-message').count(), 0)
    const labels = await rail.locator('.detail-facts dt').allTextContents()
    assert.doesNotMatch(labels.join(' '), /归属|授权|用户使用状态|用户权限/)
    if (section === '知识') assert.deepEqual(labels, ['类型', '文档数'])
    else assert(labels.includes('连接状态') && labels.includes('凭据'))
    assert.equal(await rail.locator('a[href*="/work/"]').count(), 0)
    assert.doesNotMatch(await detail.innerText(), /credentialRef|memberCredentialRefs|Bearer |demo-personal-credential/)
  }
  const checkBack = async (name, scope) => {
    await back('周可欣的资源')
    await card(name).waitFor()
    assert.equal(await search.inputValue(), name)
    assert(await page.getByRole('radio', { name: scope }).isChecked())
  }
  const mcp = '项目日历 MCP'
  const library = '设计交付规范'
  const mcpId = 'connection-demo-mcp-project-calendar'
  const mcpIdentity = async () => {
    const description = await main.locator('.ops-description').innerText()
    const identity = (await rail.locator('.detail-facts dl > div').allTextContents()).slice(0, 3)
    return { description, identity }
  }
  const checkMcp = async key => {
    const result = await mcpIdentity()
    const tabs = main.getByRole('navigation', { name: 'MCP 服务能力' })
    for (const title of await tabs.getByRole('button').allTextContents()) {
      await tabs.getByRole('button', { name: title, exact: true }).click()
      result[title] = await main.locator('.mcp-capability').innerText()
      if (title === '工具列表') await capture(key + '-tools')
    }
    assert.match(result['工具列表'], /list_milestones/)
    assert.match(result['接入地址'], /project-calendar/)
    return result
  }
  const checkLibrary = async key => {
    await capture(key + '-knowledge')
    await button('归档规则').click()
    const input = page.getByLabel('搜索知识文档')
    await input.fill('没有匹配的内容')
    await main.getByText('没有匹配的文档', { exact: true }).waitFor()
    await input.fill('签审记录')
    await main.getByText('图纸命名与版次', { exact: true }).first().click()
    const result = await main.locator('.knowledge-reader').innerText()
    assert.match(result, /版本变更/)
    await button('使用说明').click()
    assert.match(await main.innerText(), /使用与引用/)
    await button('文档').click()
    assert.equal(await input.inputValue(), '签审记录')
    return result
  }
  await visit('/work/resources?type=MCP')
  await open(mcp)
  const tools = await checkMcp('portal')
  await visit('/admin/mcp')
  await search.fill('项目日历')
  await card(mcp).hover()
  await card(mcp).getByRole('link', { name: '配置 MCP：' + mcp }).click()
  await button('配置 MCP 服务').waitFor()
  assert.deepEqual(await checkMcp('admin'), tools)
  await button('配置 MCP 服务').click()
  await page.getByRole('dialog').getByLabel('目标地址').waitFor()
  await button('取消').click()
  await back('MCP')
  await card(mcp).waitFor()
  assert.equal(await search.inputValue(), '项目日历')
  await member('MCP', mcp, '已获授权')
  assert.deepEqual(await checkMcp('member'), tools)
  await checkBack(mcp, '已获授权')
  console.log('PASS — MCP sections, access, configuration, administrative and member list return')

  await visit('/work/resources/detail/resource/knowledge-design?type=知识')
  await button('文档').waitFor()
  const document = await checkLibrary('portal')
  await visit('/admin/knowledge')
  await search.fill(library)
  await open(library)
  assert.equal(await checkLibrary('admin'), document)
  await button('配置知识库').click()
  assert.equal(await page.getByLabel('知识库名称').inputValue(), library)
  await button('取消').click()
  await button('管理授权').click()
  await page.locator('.grant-manager').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.grant-manager').waitFor({ state: 'hidden' })
  await back('知识')
  await card(library).waitFor()
  assert.equal(await search.inputValue(), library)
  await member('知识', library, '已获授权')
  assert.equal(await checkLibrary('member'), document)
  await checkBack(library, '已获授权')
  console.log('PASS — document search, reading, usage, configuration, grants and read-only review')

  await member('MCP', '工作笔记 MCP', '自有')
  assert.match(await main.innerText(), /notes.example.com/)
  await button('工具列表').click()
  assert.match(await main.innerText(), /search_notes/)
  await checkBack('工作笔记 MCP', '自有')
  const notes = card('工作笔记 MCP')
  const manageNotes = async () => {
    await notes.hover()
    await button('管理授权：工作笔记 MCP').click()
    await page.locator('.grant-manager').waitFor()
  }
  await manageNotes()
  await button('新增授权').click()
  assert.equal(await page.getByLabel('选中 全员', { exact: true }).count(), 0)
  await page.getByLabel('搜索新增授权用户').fill('宋予安')
  await page.getByLabel('选中 宋予安', { exact: true }).check()
  await button('保存权限').click()
  await page.locator('.grant-manager').waitFor({ state: 'hidden' })
  assert.match(await notes.innerText(), /已授权 1 人/)
  await visit('/admin/members/song/resources')
  await button('MCP').click()
  await page.getByRole('radio', { name: '已获授权' }).check()
  await manageNotes()
  await button('撤回 宋予安的授权').click()
  await button('保存权限').click()
  await button('确认撤回并保存').click()
  await notes.waitFor({ state: 'detached' })
  await page.locator('.grant-manager').waitFor({ state: 'hidden' })
  console.log('PASS — 管理员代管个人 MCP 授权，从获授权成员处撤回后同步移出目录')
  await member('知识', '个人工作参考库', '自有')
  await main.locator('.knowledge-documents button').first().waitFor()
  await checkBack('个人工作参考库', '自有')
  await visit('/admin/members/zhou/resources/mcp/personal-mcp-demo-notes-lin')
  await page.locator('.member-resource-nav').waitFor()
  assert.equal(await detail.count(), 0)
  console.log('PASS — member-owned services, personal libraries and cross-account direct links')

  const memberMcp = '/admin/members/zhou/resources/mcp/' + mcpId
  const memberKnowledge = '/admin/members/zhou/resources/knowledge/knowledge-design'
  await page.setViewportSize({ width: 320, height: 740 })
  for (const [area, mcpPath, knowledgePath] of [
    ['admin', '/admin/mcp?inspect=' + mcpId, '/admin/knowledge/knowledge-design'],
    ['member', memberMcp, memberKnowledge],
  ]) {
    await visit(mcpPath)
    await button('工具列表').click()
    await capture(area + '-mcp-narrow')
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await visit(knowledgePath)
    await main.locator('.knowledge-documents button').first().click()
    await main.getByText('材料表核对', { exact: true }).waitFor()
    await capture(area + '-knowledge-narrow')
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await button('文档目录').click()
    await page.getByLabel('搜索知识文档').waitFor()
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await visit('/work/resources/detail/connector/connection-mcp-files?type=MCP')
  const files = await mcpIdentity()
  await visit('/admin/mcp?inspect=connection-mcp-files')
  assert.deepEqual(await mcpIdentity(), files)
  await rail.locator('a[href*="/admin/assistants/assistant-org-documents/"]').getByText(/文档整理助理/).waitFor()
  await visit('/admin/members/lin/resources/mcp/connection-mcp-files')
  assert.deepEqual(await mcpIdentity(), files)
  await visit('/admin/knowledge/knowledge-design')
  await rail.getByRole('link', { name: /ET 设计助理/ }).waitFor()
  assert.doesNotMatch(await rail.innerText(), /交付准备助理/)
  await visit('/admin/members/lin/resources/knowledge/knowledge-design')
  await rail.locator('a[href*="/admin/members/lin/resources/assistants/assistant-shared-handover"]').waitFor()
  console.log('PASS — organization and member assistant reference scopes')

  for (const [name, path] of [['项目验收资产包', '/admin/knowledge/'], ['设备点检资产包', '/admin/mcp']]) {
    await visit('/admin/business-assets')
    await card(name).locator('.assistant-card-link').click()
    const link = page.locator('.resource-link[href*="' + path + '"]').first()
    await link.waitFor()
    const source = page.url()
    await link.click()
    if (path === '/admin/mcp') {
      await page.getByRole('dialog').getByLabel('目标地址').waitFor()
      await button('取消').click()
    } else await back(name)
    await link.waitFor()
    assert.equal(page.url(), source)
  }
  console.log('PASS — asset package detail and pending configuration return')

  const endpoint = 'https://project-calendar.example.com/updated'
  await switchUser('陈亦航')
  await visit('/admin/mcp?inspect=' + mcpId)
  await button('配置 MCP 服务').click()
  await page.getByRole('dialog').getByLabel('目标地址').fill(endpoint)
  await button('保存').click()
  for (const path of ['', '/work/resources/detail/connector/' + mcpId + '?type=MCP', memberMcp]) {
    if (path.startsWith('/work/')) await switchUser('林知远')
    if (path) await visit(path)
    await button('接入地址').click()
    await main.getByText(endpoint, { exact: true }).waitFor()
  }
  const revised = '资料保存后，交付前须核对签审记录。'
  await switchUser('陈亦航')
  await visit('/admin/knowledge/knowledge-design')
  await button('配置知识库').click()
  await page.getByLabel('资料 1 正文', { exact: true }).fill(revised)
  await button('保存').click()
  for (const path of ['', '/work/resources/detail/resource/knowledge-design?type=知识', memberKnowledge]) {
    if (path.startsWith('/work/')) await switchUser('林知远')
    if (path) await visit(path)
    await main.getByText(revised, { exact: true }).first().waitFor()
  }
  console.log('PASS — saved MCP address and knowledge document reflected in all three views')

  // 与前面的越权直链使用同一服务。获得使用权后仍不能读取归属人的连接设置。
  await visit('/work/resources?type=MCP')
  await card('工作笔记 MCP').hover()
  await button('管理授权：工作笔记 MCP').click()
  await button('新增授权').click()
  await page.getByLabel('搜索新增授权用户').fill('周可欣')
  await page.getByLabel('选中 周可欣', { exact: true }).check()
  await button('保存权限').click()
  await page.locator('.grant-manager').waitFor({ state: 'hidden' })
  const sharedNotes = async () => {
    await main.locator('dt').filter({ hasText: 'search_notes' }).waitFor()
    assert.deepEqual(await main.locator('.ops-tabs button').allTextContents(), ['工具列表', '使用说明'])
    const tools = await main.innerText()
    await button('使用说明').click()
    assert.doesNotMatch(await detail.innerText(), /notes\.example\.com|最近检测|目标地址|凭据配置/)
    return [tools, await main.innerText()]
  }
  await visit('/admin/members/zhou/resources/mcp/personal-mcp-demo-notes-lin')
  const reviewed = await sharedNotes()
  await switchUser('周可欣')
  await visit('/work/resources/detail/connector/personal-mcp-demo-notes-lin?type=MCP')
  assert.deepEqual(await sharedNotes(), reviewed)
  await visit('/admin/members/lin/resources/knowledge/knowledge-design')
  await page.waitForURL(url => !url.hash.includes('/resources/knowledge/'))
  assert.equal(await detail.count(), 0)
  console.log('PASS — shared personal MCP grants expose tools without private settings, member cannot access admin details')

  await visit('/work/resources/extensions')
  for (const name of ['MCP', '知识引擎']) {
    await card(name).locator('.portal-entry-toggle').click()
    await button('确认停用').click()
  }
  await switchUser('林知远')
  for (const path of [memberMcp, memberKnowledge]) {
    await visit(path)
    await page.waitForURL(url => url.hash === '#/admin/members/zhou/resources')
    assert.equal(await detail.count(), 0)
  }
  await visit('/admin/mcp?inspect=' + mcpId)
  await button('工具列表').waitFor()
  await visit('/admin/knowledge/knowledge-design')
  await button('文档').waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS — narrow layout, personal entry switches and independent organization access')
} finally {
  await browser.close()
  await server.close()
}
