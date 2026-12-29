// Run from frontend after npm run build with the Playwright settings used by demo-reset.browser.mjs.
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
  const open = path => page.goto(server.resolvedUrls.local[0] + '#' + path)
  const button = name => page.getByRole('button', { name, exact: true })
  const link = name => page.locator('#main-sidebar').getByRole('link', { name, exact: true })
  const icon = item => item.locator('svg').evaluate(svg => ({
    drawing: svg.innerHTML, width: svg.clientWidth, height: svg.clientHeight, stroke: svg.getAttribute('stroke-width'),
  }))

  await open('/work/assistants')
  const portal = { 助理: await icon(link('我的助理')) }
  await open('/work/resources/extensions')
  await link('交互插件').waitFor()
  const library = page.getByRole('navigation', { name: '资源', exact: true })
  const headings = library.getByRole('heading', { level: 2 })
  assert.deepEqual(await headings.allTextContents(), ['资源', '插件'])
  assert.deepEqual(await library.locator('h2 + a').allTextContents(), ['模型', '工具插件'])
  assert.equal(await library.getByRole('separator').count(), 1)
  assert.equal(await library.locator('a[aria-label="连接插件"] + a[aria-label="交互插件"]').count(), 1)
  await button('收起导航栏').click()
  assert.equal(await headings.count(), 0)
  await button('展开导航栏').click()
  assert.equal(await headings.count(), 2)
  const tabs = page.getByRole('radiogroup', { name: '交互插件类型' })
  const choose = name => tabs.locator('label').filter({ hasText: name }).click()
  const cards = page.locator('article[data-resource-kind]')
  const count = async () => {
    const total = await cards.count()
    assert.equal(parseInt(await page.locator('.asset-catalog-count, .admin-list-count, .member-resource-count').innerText()), total)
    return total
  }
  const inspect = async name => {
    await tabs.waitFor()
    const categories = ['工作台', '资源扩展', '会话扩展']
    assert.deepEqual(await tabs.locator('span').allTextContents(), ['全部', ...categories])
    assert(await tabs.getByRole('radio', { name: '全部' }).isChecked())
    assert.equal(await cards.first().getAttribute('data-resource-kind'), '工作台')
    const total = await count()
    if (process.env.QA_DIR) await page.screenshot({ animations: 'disabled', path: process.env.QA_DIR + '/' + name + '.png' })
    let sum = 0
    for (const label of categories) {
      await choose(label)
      await tabs.locator('label:has(input:checked)').getByText(label, { exact: true }).waitFor()
      assert(await cards.count() > 0)
      assert.equal(await cards.getByRole('img', { name: label, exact: true }).count(), await cards.count())
      if (name === 'portal') {
        assert.deepEqual(await cards.locator('.assistant-card-identity small').allTextContents(), Array(await cards.count()).fill(label))
      }
      sum += await count()
    }
    assert.equal(sum, total)
    const search = page.getByRole('textbox', { name: '搜索交互插件' })
    await search.fill('无匹配的扩展测试')
    await cards.first().waitFor({ state: 'detached' })
    assert.equal(await count(), 0)
    await choose('会话扩展')
    assert.equal(await search.inputValue(), '无匹配的扩展测试')
    await search.fill('CAD 图纸')
    await page.getByRole('article', { name: 'CAD 图纸', exact: true }).waitFor()
    assert.equal(await count(), 1)
    await choose('全部')
    await search.fill('')
    await cards.nth(total - 1).waitFor()
    await page.setViewportSize({ width: 320, height: 740 })
    await choose('会话扩展')
    await tabs.locator('label:has(input:checked)').getByText('会话扩展').waitFor()
    assert(await tabs.evaluate(el => el.parentElement.scrollWidth <= el.parentElement.clientWidth + 1))
    if (process.env.QA_DIR) await page.screenshot({ animations: 'disabled', path: process.env.QA_DIR + '/' + name + '-phone.png' })
    await choose('全部')
    await page.setViewportSize({ width: 1440, height: 900 })
    return total
  }
  const portalTotal = await inspect('portal')
  await open('/admin/extensions')
  await inspect('admin')
  const plugins = page.getByRole('group', { name: '插件', exact: true })
  assert.deepEqual(await plugins.getByRole('link').allTextContents(), ['工具插件', '连接插件', '交互插件'])
  for (const path of ['/work/resources', '/admin/tools']) {
    await open(path)
    for (const title of ['工具插件', '连接插件', '交互插件']) {
      await link(title).click()
      await page.getByRole('heading', { name: title, exact: true, level: 1 }).waitFor()
      await page.getByRole('textbox', { name: '搜索' + title, exact: true }).waitFor()
    }
  }
  for (const [legacy, title] of [['工具', '工具插件'], ['连接器', '连接插件']]) {
    await open('/work/assistants/assistant-process/configuration?section=' + legacy)
    await page.locator('#assistant-config-form').getByRole('heading', { name: title, exact: true }).waitFor()
  }
  await open('/admin/members/lin/resources')
  await button('交互插件').click()
  assert.equal(await inspect('member'), portalTotal)
  assert.equal(await cards.getByRole('switch').count(), 0)
  await open('/work/resources/extensions')
  for (const name of ['本体引擎', '工作流']) {
    await page.locator(`.assistant-card[aria-label="${name}"] .portal-entry-toggle`).click()
  }
  for (const name of ['模型', '技能', 'MCP', '知识', '工具插件', '连接插件', '交互插件', '本体', '工作流']) {
    portal[name] = await icon(link(name))
  }
  await link('工具插件').click()
  await page.locator('#main-sidebar .active[aria-label="工具插件"]').waitFor()
  assert.match(await link('工具插件').locator('svg').getAttribute('class'), /lucide-wrench/)

  for (const [id, name] of [['ontology', '本体'], ['workflow', '工作流']]) {
    await open('/admin/plugins/plugin-sample-' + id)
    await button('重试安装').click()
    await button('确认重试安装').click()
    await link(name).waitFor()
  }
  await link('工具插件').click()
  await page.waitForURL('**/#/admin/tools')
  for (const [name, expected] of Object.entries(portal)) {
    assert.deepEqual(await icon(link(name)), expected, name)
  }
  await open('/admin/members/lin/resources')
  const categories = page.locator('.member-resource-nav')
  for (const [name, expected] of Object.entries(portal)) {
    const actual = await icon(categories.getByRole('button', { name, exact: true }))
    assert.equal(actual.drawing, expected.drawing, '查看资源 · ' + name)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await button('打开菜单').click()
  assert.deepEqual(await icon(link('工具插件')), portal.工具插件)
  console.log('PASS — 10 类资源的门户、后台与用户资源图标一致，窄屏工具图标正常')
} finally {
  await browser.close()
  await server.close()
}
