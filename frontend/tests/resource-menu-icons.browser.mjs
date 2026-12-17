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
  for (const name of ['本体引擎', '工作流']) {
    await page.locator(`.assistant-card[aria-label="${name}"] .portal-entry-toggle`).click()
  }
  for (const name of ['模型', '技能', 'MCP', '知识', '工具', '连接器', '能力扩展', '会话扩展', '工作台', '本体', '工作流']) {
    portal[name] = await icon(link(name))
  }
  await link('工具').click()
  await page.locator('#main-sidebar .active[aria-label="工具"]').waitFor()
  assert.match(await link('工具').locator('svg').getAttribute('class'), /lucide-wrench/)

  for (const [id, name] of [['ontology', '本体'], ['workflow', '工作流']]) {
    await open('/admin/plugins/plugin-sample-' + id)
    await button('重试安装').click()
    await button('确认重试安装').click()
    await link(name).waitFor()
  }
  await link('工具').click()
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
  assert.deepEqual(await icon(link('工具')), portal.工具)
  console.log('PASS — 12 类资源的门户、后台与用户资源图标一致，窄屏工具图标正常')
} finally {
  await browser.close()
  await server.close()
}
