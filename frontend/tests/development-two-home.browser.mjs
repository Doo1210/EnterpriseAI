import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { switchDemoAccount } from './demoAccount.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const capture = process.env.QA_DIR || '/private/tmp/development-two-qa'
await mkdir(capture, { recursive:true })
const browser = await chromium.launch({ executablePath:process.env.BROWSER_EXECUTABLE_PATH })
const page = await browser.newPage({ viewport:{ width:1440, height:900 } })
page.setDefaultTimeout(8000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
const shot = name => page.screenshot({ path:join(capture, name+'.png'), animations:'disabled' })
const btn = (name, root=page) => root.getByRole('button', { name, exact:true })
const home = page.locator('.object-home')
const recent = home.locator('section[aria-label="继续开发"]')
const search = home.getByLabel('搜索项目', { exact:true })
const editor = page.locator('.project-demo .development-page:not(.agent-layout) .stage')
const agent = page.locator('.project-demo .agent-layout')
const message = agent.getByRole('textbox', { name:'联调消息', exact:true })
const firstRound = btn('查看第 1 轮调用过程', agent)
const request = '机床故障需要报修'

async function launch() {
  await switchDemoAccount(page, '陆明哲')
  await page.getByRole('link', { name:'开发 2', exact:true }).click()
  await btn('继续编辑',recent).waitFor()
  await btn('打开设备报修分派',home).waitFor()
}

async function backHome() {
  await btn('返回项目首页').click()
  await search.waitFor()
}

async function checkWidth(name) {
  const problems = await home.evaluate(root => {
    const bad = []
    for (const el of [document.documentElement, root, root.querySelector('section[aria-label="继续开发"]')]) {
      if (!el || !el.clientWidth) continue
      const rect = el.getBoundingClientRect()
      if (el.scrollWidth > el.clientWidth + 1 || rect.left < -1 || rect.right > innerWidth + 1) {
        bad.push({ element:el.className, left:rect.left, right:rect.right, width:el.clientWidth, content:el.scrollWidth })
      }
    }
    return bad
  })
  assert.deepEqual(problems, [], name+' 首页横向溢出')
  if (name) await shot(name)
}

async function findTool() {
  await search.fill('优先级')
  await recent.waitFor({ state:'hidden' })
  await btn('打开设备报修分派',home).waitFor()
  await btn('编辑计算优先级得分',home).waitFor()
  assert.equal(await btn('打开维修服务扩展',home).count(), 0)
  assert.equal(await btn('打开工艺卡送审',home).count(), 0)
}

async function openTool() {
  await btn('编辑计算优先级得分',home).click()
  const output = editor.getByLabel('输出字段', { exact:true })
  await output.waitFor()
  assert.equal(await output.inputValue(),'score')
  await backHome()
  assert.equal(await search.inputValue(),'优先级')
  await search.fill('')
  await recent.waitFor()
  assert.match(await recent.innerText(),/设备报修分派/)
}

try {
  await page.goto(process.env.BASE_URL || 'http://127.0.0.1:5173')
  await launch()
  for (const name of ['新建项目','从模板创建','导入项目']) await btn(name,home).waitFor()
  for (const name of ['工艺编制工作台','工艺编制助理','工序编制规范','工艺参数校核','工艺卡送审流程']) {
    await btn('编辑'+name,recent).waitFor()
  }
  await checkWidth('home-new')
  await btn('编辑工序编制规范',recent).click()
  const skill = editor.getByLabel('技能指令', { exact:true })
  await skill.waitFor()
  const draft = (await skill.inputValue())+'\n请检查零件批次。'
  await skill.fill(draft)
  await backHome()
  await btn('继续编辑',recent).click()
  await skill.waitFor()
  assert.equal(await skill.inputValue(),draft)
  await backHome()
  await btn('编辑工艺卡送审流程',recent).click()
  await editor.getByLabel('复核阈值（mm）',{exact:true}).waitFor()
  await backHome()
  console.log('PASS 五种对象入口、技能草稿恢复、切换到工作流编辑器')

  const homeUrl = page.url()
  await btn('预览设备报修分派',home).click()
  await btn('编辑计算优先级得分',recent).waitFor()
  assert.equal(page.url(),homeUrl)
  await checkWidth('home-preview')
  await findTool()
  await checkWidth('home-query')
  await openTool()
  console.log('PASS 切换项目预览、按对象名查找、直达工具配置和返回搜索结果')

  await btn('对话联调',recent).click()
  await message.fill(request)
  await btn('发送联调消息',agent).click()
  await firstRound.waitFor()
  await message.fill('下一条待发送的消息')
  await backHome()
  await btn('继续联调',recent).waitFor()
  await checkWidth('home-resume')
  await btn('继续联调',recent).click()
  await firstRound.waitFor()
  assert.equal(await message.inputValue(),'下一条待发送的消息')
  assert.match(await agent.locator('section[aria-label="调用过程"]').innerText(),/信息完整/)
  await backHome()
  await btn('打开设备报修分派',home).click()
  await firstRound.waitFor()
  assert.equal(await message.inputValue(),'下一条待发送的消息')
  console.log('PASS 从首页直接联调，继续联调和常规打开都保留历史与未发送的消息')

  await backHome()
  await btn('新建项目',home).click()
  const dialog = page.getByRole('dialog',{name:'新建项目'})
  await dialog.getByLabel('项目名称',{exact:true}).fill('从对话开始')
  await dialog.getByRole('button',{name:/Agent/}).click()
  await btn('创建项目',dialog).click()
  await agent.getByLabel('项目对话',{exact:true}).fill('新建技能「安全规范」')
  await backHome()
  await btn('继续对话',recent).click()
  assert.equal(await agent.getByLabel('项目对话',{exact:true}).inputValue(),'新建技能「安全规范」')
  await backHome()
  await btn('打开工艺卡送审',home).click()
  await btn('项目联调',page.locator('.project-bar')).click()
  await btn('执行调试').waitFor()
  await backHome()
  await btn('继续调试',recent).click()
  await btn('执行调试').waitFor()
  await backHome()
  await btn('预览维修服务扩展',home).click()
  await btn('编辑设备台账',recent).waitFor()
  assert.equal(await btn('对话联调',recent).count(),0)
  await btn('开发会话',recent).click()
  await agent.getByLabel('项目对话',{exact:true}).waitFor()
  console.log('PASS 新建时直接进入 Agent，恢复未发送的开发消息及手动调试，无助理项目隐藏对话联调')

  for (const width of [768,705,390,320]) {
    await page.setViewportSize({ width, height:844 })
    await page.reload()
    await launch()
    assert.equal(await search.inputValue(),'')
    await checkWidth('home-'+width)
    if (width === 705) {
      await btn('预览设备报修分派',home).click()
      await btn('编辑计算优先级得分',recent).waitFor()
      await recent.locator('.network').waitFor()
      const clipped = await recent.locator('.object-node b').evaluateAll(labels =>
        labels.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.textContent))
      assert.deepEqual(clipped, [])
      await checkWidth('home-narrow-graph')
      await btn('预览工艺卡送审',home).click()
    }
    await btn('继续编辑',recent).click()
    await editor.getByLabel('复核阈值（mm）',{exact:true}).waitFor()
    await backHome()
    await findTool()
    await checkWidth('')
    await openTool()
    await btn('对话联调',recent).click()
    await message.waitFor()
    assert.equal(await message.inputValue(),'')
    assert.equal(await firstRound.count(),0)
  }
  assert.deepEqual(errors,[])
  console.log('PASS 768、705、390、320 像素宽度下继续编辑、搜索和联调均可用，刷新后恢复初始状态')
} catch (error) {
  await shot('home-error')
  console.error(errors, (await page.locator('body').innerText()).slice(-950))
  throw error
} finally {
  await browser.close()
}
