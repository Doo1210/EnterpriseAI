// Run against the portal dev server. The browser context contains only demo data.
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
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const home = page.locator('.project-home.object-home')
const project = page.locator('.project-demo .development-page')
const tree = project.locator('.explorer')
const editor = project.locator('.object-editor')
const assistantNav = editor.getByRole('navigation', { name: '助理配置导航' })
const card = name => editor.getByRole('article', { name, exact: true })
const debug = project.locator('.debug-panel')
const chat = button('AI 会话', project.locator('.agent'))
const entry = debug.getByLabel('联调入口', { exact: true })
const field = name => editor.getByLabel(name, { exact: true })
const leaf = name => tree.locator('.leaf').filter({ hasText: name })
const sample = '工艺卡送审'
const title = '设备巡检'
const skillDraft = '记录设备编号。缺少巡检值时要求补录。'

async function checkHome() {
  await page.waitForURL('**/#/work/development-2')
  await home.waitFor()
  assert.equal(await project.count(), 0)
}

async function enter() {
  await page.waitForURL('**/#/work/chat')
  await switchDemoAccount(page, '陆明哲')
  await page.waitForURL('**/#/work/development')
  await page.getByRole('link', { name: '开发 2', exact: true }).click()
  await checkHome()
}

async function backToList() {
  await button('返回项目首页', project).click()
  await checkHome()
}

async function checkProject(name) {
  await page.waitForURL(url => /^#\/work\/development-2\/[^/?]+/.test(url.hash))
  await project.locator('.project-bar').getByText(name, { exact: true }).waitFor()
  assert.equal(await home.count(), 0)
}

async function createObject(kind, name) {
  await button('新建' + kind, tree).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByPlaceholder('输入名称', { exact: true }).fill(name)
  await button('创建并打开', dialog).click()
  await dialog.waitFor({ state: 'hidden' })
  await leaf(name).waitFor()
  await editor.waitFor()
}

async function saveObject(name) {
  const marker = leaf(name).locator('.dirty')
  await marker.waitFor()
  await page.keyboard.press('Control+s')
  await marker.waitFor({ state: 'hidden' })
}

async function select(kind, name) {
  await field('选择' + kind).selectOption({ label: name })
}

async function checkReference(kind, name) {
  assert.equal((await field('选择' + kind).locator('option:checked').innerText()).trim(), name)
}

async function attach(kind, name) {
  await button(kind, assistantNav).click()
  await button('添加' + kind, editor).click()
  const picker = page.getByRole('dialog', { name: '添加' + kind, exact: true })
  await picker.getByRole('radio', { name: '本项目', exact: true }).check()
  await picker.getByRole('checkbox', { name, exact: true }).check()
  await button('添加', picker).click()
  await picker.waitFor({ state: 'hidden' })
  await card(name).waitFor()
  assert.match(await card(name).innerText(), /本项目/)
}

async function checkDebug(input, expected, steps) {
  await debug.getByLabel('调试输入', { exact: true }).fill(input)
  await debug.getByLabel('期望输出', { exact: true }).fill(expected)
  await button('执行调试', debug).click()
  await debug.getByText(steps.length === 1 ? '单独调试通过' : '试运行通过', { exact: true }).waitFor()
  assert.equal(await debug.locator('.result .outdated').count(), 0)
  assert.equal(await debug.locator('.conclusion b').innerText(), expected)
  assert.deepEqual((await debug.locator('.step-title').allTextContents()).map(text => text.trim()), steps)
}

try {
  await page.goto(base)
  await enter()
  await button('打开' + sample, home).waitFor()
  await button('新建项目', home).click()
  const form = page.getByRole('dialog', { name: '新建项目', exact: true })
  await form.getByLabel('项目名称', { exact: true }).fill(title)
  await form.getByLabel('项目描述', { exact: true }).fill('连接巡检规则、计算工具与复核流程')
  await button('创建项目', form).click()
  await checkProject(title)
  const projectUrl = page.url()
  assert.equal(await tree.locator('.leaf').count(), 0)
  assert.doesNotMatch(await project.innerText(), /工艺卡送审流程|工艺参数校核|调整复核阈值/)
  await shot('blank-project')
  console.log('PASS 开发 2 首页新建空白项目，未混入送审样例')

  await createObject('工具', '巡检计分')
  await field('工具说明').fill('对巡检输入值加倍计分。')
  await field('输入字段').fill('value')
  await field('输出字段').fill('score')
  await field('处理方式').selectOption('double')
  await field('测试输入').fill('21')
  await button('试算', editor).click()
  assert.match(await editor.locator('.trial-result').innerText(), /score\s*=\s*42/)
  await saveObject('巡检计分')

  await createObject('技能', '巡检规范')
  await field('技能指令').fill('记录设备编号并核实巡检值。')
  await select('工具', '巡检计分')
  await saveObject('巡检规范')

  await createObject('工作流', '巡检分流')
  await button('配置开始节点', editor).click()
  await field('输入字段').fill('value')
  await button('配置工具节点', editor).click()
  await select('工具', '巡检计分')
  await button('配置条件节点', editor).click()
  await field('判断阈值').fill('30')
  await button('配置结果节点', editor).click()
  await field('满足条件时').fill('转人工复查')
  await field('不满足条件时').fill('正常归档')
  for (const [input, expected] of [['21', '转人工复查'], ['15', '正常归档']]) {
    await field('测试输入').fill(input)
    await button('试算', editor).click()
    assert.ok((await editor.locator('.trial-result').innerText()).includes(expected))
  }
  await shot('custom-workflow')
  await saveObject('巡检分流')

  await button('单独调试', project.locator('.crumb')).click()
  await checkDebug('21', '正常归档', ['巡检分流'])
  await shot('workflow-unit')
  await debug.locator('.reuse').click()
  assert.equal(await entry.locator('option:checked').innerText(),'巡检分流 · 工作流')
  assert.equal(await debug.getByLabel('调试输入').inputValue(), '21')
  assert.equal(await debug.getByLabel('期望输出').inputValue(), '')
  await button('配置条件节点', editor).click()
  await field('判断字段来源').selectOption('custom')
  await field('指定字段名').fill('missingScore')
  await button('配置结果节点', editor).click()
  await button('执行调试', debug).click()
  await debug.locator('.conclusion').getByText(/字段映射不匹配/).waitFor()
  await button('定位到巡检分流', debug).click()
  await button('改为自动跟随', editor).click()
  await checkDebug('21', '转人工复查', ['巡检计分', '巡检分流'])
  await shot('workflow-joint')
  await chat.click()
  console.log('PASS 工作流单测直接判断输入，联调定位并修复字段映射后按工具输出分流')

  await createObject('助理', '巡检助理')
  await field('人格').fill('依据巡检规范检查记录，调用计分工具并给出处理建议。')
  assert.equal(await button('项目能力', assistantNav).count(), 0)
  await attach('技能', '巡检规范')
  await attach('工作流', '巡检分流')
  await shot('custom-assistant')
  await button('工具插件', assistantNav).click()
  const tool = card('巡检计分').getByRole('switch')
  assert.equal(await tool.getAttribute('aria-checked'), 'false')
  await card('巡检计分').locator('.el-switch__core').click()
  assert.equal(await tool.getAttribute('aria-checked'), 'true')
  await saveObject('巡检助理')

  await createObject('dsh 插件', '巡检工作台')
  await field('入口名称').fill('查看巡检结论')
  await field('传入字段').fill('recordId')
  await select('助理', '巡检助理')
  await button('试用入口', editor).click()
  assert.match(await editor.locator('.trial-result').innerText(), /recordId/)
  await saveObject('巡检工作台')
  assert.equal(await tree.locator('.leaf').count(), 5)
  await button('项目联调', project.locator('.project-bar')).click()
  await entry.selectOption({ label: '巡检工作台 · dsh 插件' })
  await checkDebug('21', '转人工复查', ['巡检工作台', '巡检助理', '巡检规范', '巡检计分', '巡检分流'])
  await shot('custom-project-run')
  await chat.click()
  console.log('PASS 五类对象创建、配置与保存，工作流使用工具结果区分大于和等于阈值，工作台试运行')

  await leaf('巡检规范').click()
  await field('技能指令').fill(skillDraft)
  await leaf('巡检规范').locator('.dirty').waitFor()
  await backToList()
  await button('打开' + sample, home).click()
  await checkProject(sample)
  assert.notEqual(page.url(), projectUrl)
  assert.equal(await project.getByLabel('复核阈值（mm）').inputValue(), '0.30')
  assert.doesNotMatch(await project.innerText(), /巡检计分|巡检工作台/)
  await backToList()
  await button('打开' + title, home).click()
  await checkProject(title)
  assert.equal(page.url(), projectUrl)
  assert.equal(await tree.locator('.leaf').count(), 5)
  await leaf('巡检规范').locator('.dirty').waitFor()
  await leaf('巡检规范').click()
  assert.equal(await field('技能指令').inputValue(), skillDraft)
  await checkReference('工具', '巡检计分')
  await leaf('巡检助理').click()
  await button('技能', assistantNav).click()
  await card('巡检规范').waitFor()
  await button('工作流', assistantNav).click()
  await card('巡检分流').waitFor()
  await button('工具插件', assistantNav).click()
  assert.equal(await tool.getAttribute('aria-checked'), 'true')
  await leaf('巡检工作台').click()
  await checkReference('助理', '巡检助理')
  await leaf('巡检分流').click()
  await button('配置条件节点', editor).click()
  assert.equal(Number(await field('判断阈值').inputValue()), 30)
  await button('配置工具节点', editor).click()
  await checkReference('工具', '巡检计分')
  console.log('PASS 跨项目隔离，重开保留未保存草稿和已保存的对象关系')

  await backToList()
  await button(sample + '更多操作', home).click()
  await page.getByRole('menuitem', { name: '删除项目', exact: true }).click()
  const remove = page.getByRole('dialog', { name: '删除项目', exact: true })
  assert.ok((await remove.innerText()).includes(sample))
  await button('确认删除', remove).click()
  await remove.waitFor({ state: 'hidden' })
  await button('打开' + sample, home).waitFor({ state: 'hidden' })
  await button('打开' + title, home).click()
  await checkProject(title)
  await backToList()
  assert.equal(await button('打开' + sample, home).count(), 0)
  await page.reload()
  await enter()
  await button('打开' + sample, home).waitFor()
  assert.equal(await button('打开' + title, home).count(), 0)
  console.log('PASS 站内返回仍保留删除结果，刷新后恢复预置项目并清除新项目')
  assert.deepEqual(errors, [], '页面脚本异常')
} catch (error) {
  await shot('project-flow-error')
  console.error(page.url(), errors, (await page.locator('body').innerText()).slice(0, 700))
  throw error
} finally {
  await browser.close()
}
