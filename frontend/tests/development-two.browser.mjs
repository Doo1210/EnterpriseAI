// Run against an existing dev or preview server. No server is started here.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { switchDemoAccount } from './demoAccount.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.BASE_URL || 'http://127.0.0.1:5173'
const capture = process.env.QA_DIR || '/private/tmp/development-two-qa'
await mkdir(capture, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
const shot = name => page.screenshot({ path: join(capture, name + '.png'), animations: 'disabled' })
const header = page.locator('.app-shell > .shell-header')
const tabs = header.locator('.header-tab')
const names = ['开发', '开发 2', '工作', '资源']
const normalize = text => text.trim().replace(/\s+/g, ' ')
const tab = name => tabs.nth(names.indexOf(name))
const route = path => page.waitForURL(url => url.hash.split('?')[0] === '#' + path)

async function checkHeader(active, expected = names) {
  await header.waitFor()
  assert.equal(await page.locator('.shell-header:visible').count(), 1, '入口应共用唯一的门户页头')
  assert.deepEqual((await tabs.allInnerTexts()).map(normalize), expected)
  assert.deepEqual((await header.locator('.current-area').allInnerTexts()).map(normalize), [active])
}

async function enterDeveloperAccount() {
  await route('/work/chat')
  await checkHeader('工作', ['工作', '资源'])
  assert.equal(await page.locator('.development-page:visible').count(), 0)
  await switchDemoAccount(page, '陆明哲')
  await route('/work/development')
  await page.locator('.project-home').waitFor()
  await checkHeader('开发')
}

const project = page.locator('.project-demo .development-page')

const home = page.locator('.object-home')
async function openProcess() {
  await tab('开发 2').click()
  await route('/work/development-2')
  await home.waitFor()
  await checkHeader('开发 2')
  assert.equal(await project.count(), 0)
  await shot('project-home')
  await home.getByRole('button', { name:'打开工艺卡送审', exact:true }).click()
}

async function checkDraft(agent, limit) {
  await route('/work/development-2/process')
  await project.waitFor()
  await checkHeader('开发 2')
  assert.equal(await project.evaluate(el => el.classList.contains('agent-layout')), agent)
  const input = project.getByLabel('复核阈值（mm）', { exact: true })
  await input.waitFor()
  assert.equal(Number(await input.inputValue()), limit)
}

async function checkWidth(width) {
  await page.setViewportSize({ width, height: 844 })
  await tab('开发 2').click()
  await home.waitFor()
  await shot('project-home-' + width)
  assert(await home.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await home.getByRole('button', { name:'打开工艺卡送审', exact:true }).click()
  await route('/work/development-2/process')
  await project.waitFor()
  await checkHeader('开发 2')
  await shot('mobile-' + width)
  const violations = await header.evaluate(el => {
    const result = []
    for (const node of [el, ...el.querySelectorAll('.header-tabs, .header-tab, .header-actions')]) {
      const box = node.getBoundingClientRect()
      if (box.left < -1 || box.right > innerWidth + 1 || box.width === 0 || node.scrollWidth > node.clientWidth + 1) {
        result.push([node.className, box.left, box.right, node.scrollWidth, node.clientWidth])
      }
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) result.push(['document', document.documentElement.scrollWidth])
    return result
  })
  assert.deepEqual(violations, [], width + 'px 门户顶部溢出')
}

try {
  const entry = new URL(base)
  entry.hash = '/work/development-2'
  await page.goto(entry.href)
  await enterDeveloperAccount()
  console.log('PASS 林知远无开发权限，深链回到工作，陆明哲可见两个开发入口')
  await shot('home')
  await openProcess()
  await checkDraft(false, 0.30)
  assert.equal(await page.locator('iframe:visible').count(), 0)
  await shot('editor')
  const debug = page.locator('.debug-panel')
  const launch = project.locator('.project-bar .launch')
  const tree = project.locator('.explorer')
  const main = project.locator('.stage')
  const btn = (name,root=debug) => root.getByRole('button',{ name, exact:true })
  await launch.click()
  await debug.getByText('3 / 4 通过').waitFor()
  await shot('debug-issue')
  await btn('工艺卡 D').click()
  assert.equal(await debug.locator('.step').count(), 3)
  await btn('工艺卡 A').click()
  await btn('打开助理',tree).click()
  await main.locator('.project-assistant').waitFor()
  await debug.locator('.issueRow').click()
  await checkDraft(false,0.3)
  const names = ['助理','技能','工具','dsh 插件','工作流']
  for (const kind of names) {
    await btn('打开'+kind,tree).click()
    await main.locator('.object-editor').waitFor()
    await btn('单独调试',main).click()
    await debug.getByText('单独调试通过').waitFor()
    assert.equal(await debug.locator('.step').count(),1)
    if (kind==='助理') await shot('assistant-unit')
    if (kind==='工具') {
      assert.equal(await debug.locator('.conclusion b').innerText(),'0.28')
      await debug.getByLabel('调试输入').fill('10.22')
      await debug.locator('.outdated').waitFor()
      await btn('执行调试').click()
      assert.equal(await debug.locator('.conclusion b').innerText(),'0.22')
    }
  }
  await btn('调试记录').click()
  assert.equal(await debug.locator('.history-row').count(),7)
  await debug.locator('.history-row').filter({hasText:'工艺参数校核'}).last().click()
  assert.equal(await debug.getByLabel('调试输入').inputValue(),'10.28')
  assert.equal(await debug.locator('.conclusion b').innerText(),'0.28')
  await btn('打开工作流',tree).click()
  await btn('项目联调').click()
  await btn('AI 会话', project.locator('.agent')).click()
  console.log('PASS 五类单测、联调失败定位、缺值提前结束、历史恢复与结果过期')
  await project.getByRole('button', { name: '应用修改', exact: true }).click()
  await checkDraft(false, 0.20)
  await btn('调试',project.locator('.agent')).click()
  await debug.locator('.outdated').waitFor()
  await btn('执行调试').click()
  await debug.getByText('4 / 4 通过').waitFor()
  await shot('debug-pass')
  await btn('AI 会话', project.locator('.agent')).click()
  await project.locator('[aria-label="切换窗口布局"]').click()
  await project.locator('[aria-label="Agent"]').click()
  await checkDraft(true, 0.20)
  await shot('agent')
  console.log('PASS 四标签顺序、单一门户页头、应用修改及 Agent 布局')

  await tab('工作').click()
  await page.waitForURL(url => /^#\/work\/chat(?:[/?]|$)/.test(url.hash))
  await checkHeader('工作')
  await openProcess()
  await checkDraft(true, 0.20)
  await shot('resumed')
  await project.locator('.project-bar').getByRole('button', { name: '项目联调', exact: true }).click()
  await project.getByText(/4\s*\/\s*4\s*通过/).first().waitFor()
  await project.locator('.agent').getByRole('button', { name: 'AI 会话', exact: true }).click()
  await tab('资源').click()
  await route('/work/resources')
  await checkHeader('资源')
  await openProcess()
  await checkDraft(true, 0.20)
  await tab('开发').click()
  await route('/work/development')
  await page.locator('.project-home').waitFor()
  await checkHeader('开发')
  await openProcess()
  await checkDraft(true, 0.20)
  await switchDemoAccount(page, '林知远')
  await enterDeveloperAccount()
  await openProcess()
  await checkDraft(true, 0.20)
  console.log('PASS 切换账号后陆明哲的草稿与 Agent 布局保留')
  await page.reload()
  await enterDeveloperAccount()
  await openProcess()
  await checkDraft(false, 0.30)
  await shot('reset')
  console.log('PASS 工作往返、原开发首页、草稿与布局保留、刷新重置')

  for (const width of [390, 320]) {
    await checkWidth(width)
    await launch.click()
    await debug.getByText('3 / 4 通过').waitFor()
    await shot('mobile-debug-'+width)
    assert.ok(await debug.evaluate(el => el.scrollWidth <= el.clientWidth+1 && el.querySelector('.scroll').scrollWidth <= el.querySelector('.scroll').clientWidth+1))
    await debug.locator('.issueRow').click()
    await main.getByLabel('复核阈值（mm）',{exact:true}).waitFor()
  }
  assert.deepEqual(errors, [], '页面脚本异常')
  console.log('PASS 390px 与 320px 顶部布局')
} catch (error) {
  await shot('error')
  console.error(page.url(), errors, (await page.locator('body').innerText()).slice(0, 550))
  throw error
} finally {
  await browser.close()
}
