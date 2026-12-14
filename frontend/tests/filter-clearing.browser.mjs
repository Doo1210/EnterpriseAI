// Run after npm run build with the Playwright settings used by demo-reset.browser.mjs.
import assert from 'node:assert/strict'
import { preview } from 'vite'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const server = await preview({
  build: { outDir: process.env.DEMO_DIST || 'dist' },
  preview: { host: '127.0.0.1', port: 0, open: false },
})
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const main = page.locator('.shell-main')
  // Each case needs a new document. A hash-only navigation can still show the preceding page.
  let visitId = 0
  const visit = path => page.goto(server.resolvedUrls.local[0] + '?case=' + ++visitId + '#' + path)
  const query = () => new URLSearchParams(new URL(page.url()).hash.split('?')[1])
  const noReset = async () => {
    const controls = page.locator('button:visible, a:visible').filter({ hasText: /^\s*(重置(筛选)?|清除(任务)?筛选|清除搜索|清空筛选|查看全部用户|查看其他会话)\s*$/ })
    assert.equal(await controls.count(), 0, page.url())
  }
  const search = main.locator('.page-toolbar .el-input input').first()
  async function clearField(field) {
    const control = field.locator('xpath=ancestor::*[contains(@class,"__wrapper")][1]')
    await control.hover()
    await control.locator('.el-input__clear, .el-select__clear').click()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())))
  }
  const combo = name => main.getByRole('combobox', { name, exact: true })
  const miss = 'qa-no-such-entry'
  for (const width of [1366, 320]) {
    await page.setViewportSize({ width, height: 810 })
    for (const path of [
      '/work/assistants?scope=shared', '/work/resources?type=技能&tab=shared', '/work/resources?tab=mine',
      '/work/resources?type=知识', '/work/resources?type=MCP', '/work/resources?type=工具',
      '/work/resources/workbenches', '/work/resources/connectors', '/work/resources/extensions',
      '/admin/roles?status=true', '/admin/groups?status=true', '/admin/members?status=active',
      '/admin/members/lin/resources', '/admin/changes?objectType=role&period=7d',
      '/admin/business-assets?status=导入成功', '/admin/plugins?scope=all&status=已安装',
      '/admin/assistants', '/admin/models', '/admin/skills', '/admin/knowledge', '/admin/mcp',
      '/admin/tools', '/admin/workbenches', '/admin/connectors', '/admin/extensions',
    ]) {
      await visit(path)
      await search.waitFor()
      const before = Object.fromEntries(query())
      await search.fill(miss)
      await main.getByText(/没有符合|没有匹配|暂无|还没有|0 (个|项|条)/).first().waitFor()
      await noReset()
      await clearField(search)
      assert.equal(await search.inputValue(), '', path)
      assert.deepEqual(Object.fromEntries(query()), before, path)
      assert(await main.evaluate(el => el.scrollWidth <= el.clientWidth + 1), path)
    }
    console.log('PASS', width, 'directory searches, no-result actions, retained filters and layout')

    await visit('/admin/plugins?scope=all&status=已安装&feature=工具&q=测试')
    for (const [label, key] of [['浏览范围', 'scope'], ['安装状态筛选', 'status'], ['应用类型筛选', 'feature']]) {
      const expected = Object.fromEntries(query())
      delete expected[key]
      await clearField(combo(label))
      assert.deepEqual(Object.fromEntries(query()), expected)
    }
    assert.equal(await search.inputValue(), '测试')

    await visit('/admin/changes?targetId=test-id&objectType=member&period=7d&q=用户')
    await main.locator('.audit-target-filter .el-tag__close').click()
    assert.deepEqual(Object.fromEntries(query()), { objectType: 'member', period: '7d', q: '用户' })
    await clearField(combo('变更对象类型'))
    await main.getByRole('radio', { name: '全部时间' }).check()
    assert.deepEqual(Object.fromEntries(query()), { q: '用户' })

    await visit('/work/workspace?scope=shared&group=joined')
    const spaceSearch = main.getByLabel('搜索共享空间', { exact: true })
    const openSearch = main.locator('.compact-search-toggle')
    await main.locator('.shared-scope-filter').waitFor()
    if (await openSearch.isVisible()) await openSearch.click()
    await spaceSearch.fill('ET-052')
    if (await openSearch.isVisible()) await openSearch.click()
    await clearField(combo('空间范围'))
    await main.locator('.workspace-card').filter({ hasText: '南区产线' }).waitFor()
    if (await openSearch.isVisible()) await openSearch.click()
    assert.equal(await spaceSearch.inputValue(), 'ET-052')
    await clearField(spaceSearch)
    await main.locator('.workspace-card').filter({ hasText: '客户交付资料' }).waitFor()
    console.log('PASS', width, 'independent dropdown, tag and segmented filters')
  }

  await page.setViewportSize({ width: 1366, height: 800 })
  await visit('/work/chat')
  await page.getByRole('button', { name: '搜索会话', exact: true }).click()
  const history = page.getByRole('textbox', { name: '搜索会话' })
  await history.fill(miss)
  await page.getByRole('button', { name: '清除会话搜索词' }).click()
  assert.equal(await history.inputValue(), '')
  assert(await history.evaluate(el => document.activeElement === el))

  await visit('/employees/overview?source=assigned&status=waiting&q=测试')
  await main.getByRole('radio', { name: '全部状态' }).check()
  await noReset()
  assert.deepEqual(Object.fromEntries(query()), { source: 'assigned', q: '测试' })
  await main.getByRole('searchbox', { name: '搜索任务' }).press('Escape')
  await page.waitForURL(url => !url.hash.includes('q='))
  assert.equal(query().get('source'), 'assigned')
  await visit('/employees/tasks?employee=employee-service')
  const status = main.getByRole('button', { name: /^已完成/ })
  await status.click()
  await main.locator('.employee-filter').click()
  assert.equal(await status.getAttribute('aria-pressed'), 'true')
  console.log('PASS task keyword, status and employee filters')

  await visit('/work/resources/workbenches')
  const tender = main.locator('article').filter({ hasText: '招投标工作台' }).first()
  await tender.locator('.el-switch__core').click()
  await tender.locator('a.assistant-card-link').click()
  const start = main.getByLabel('发布起始日期')
  const end = main.getByLabel('发布结束日期')
  await start.fill('2026-01-01')
  await end.fill('2026-01-31')
  await clearField(start)
  assert.equal(await start.inputValue(), '')
  assert.equal(await end.inputValue(), '2026-01-31')
  console.log('PASS conversation focus and independent workbench date range')

  await page.goto(new URL('../../prototypes/admin-governance/index.html#/members?status=在职&q=测试', import.meta.url).href)
  await noReset()
  await page.getByRole('button', { name: '清除状态' }).click()
  await page.waitForURL(url => !url.hash.includes('status='))
  assert.equal(query().get('q'), '测试')
  await page.getByRole('button', { name: '清除关键词' }).click()
  await page.waitForURL(url => !url.hash.includes('q='))
  console.log('PASS standalone governance filters')

  await page.goto(new URL('../../design/原型设计预览.html#card-filter-demo', import.meta.url).href)
  await page.locator('input[name=scope][value=shared]').check()
  await page.locator('#assistant-search').fill(miss)
  await page.locator('#assistant-empty').waitFor()
  await noReset()
  await page.locator('#assistant-search').press('Escape')
  assert.equal(await page.locator('#assistant-count').textContent(), '2 个助理')
  assert.deepEqual(errors, [])
  console.log('PASS shared HTML preview')
} finally {
  await browser.close()
  await server.close()
}
