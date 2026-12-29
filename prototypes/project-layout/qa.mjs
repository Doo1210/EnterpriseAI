import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const capture = process.env.STUDIO_CAPTURE || '/private/tmp/project-layout-qa'
await mkdir(capture, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.setDefaultTimeout(3500)
const errors = []
const overflow = []
page.on('pageerror', error => errors.push(error.message))
const label = (name, root = page) => root.locator('[aria-label="' + name + '"]').filter({ visible: true }).first()
const visible = text => page.getByText(text).filter({ visible: true }).first().waitFor()
const shot = name => page.screenshot({ path: join(capture, name + '.png'), animations: 'disabled' })
const editor = page.locator('.development-page:not(.agent-layout)')
const stage = page.locator('.stage:visible').first()
const threshold = label('复核阈值（mm）', stage)

async function checkLimit(expected) {
  await threshold.waitFor()
  assert.equal(Number(await threshold.inputValue()), expected, '复核阈值未按预期更新')
}

async function checkColumns(agent) {
  const root = agent ? page.locator('.development-page.agent-layout') : editor
  await root.waitFor()
  const order = agent ? ['threads', 'agent', 'stage'] : ['explorer', 'stage', 'agent']
  let right = 0
  for (const name of order) {
    const pane = root.locator('.' + name + ':visible').first()
    await pane.waitFor()
    const rect = await pane.boundingBox()
    assert.ok(rect && rect.x >= right - 1 && rect.width > 0, name + ' 窗格位置不正确')
    right = rect.x + rect.width
  }
  assert.ok(right <= page.viewportSize().width + 1, '最右侧窗格超出视口')
}

async function captureLayout(name) {
  await shot(name)
  const [width, content] = await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])
  if (content > width + 1) overflow.push({ name, width, content })
}

try {
  await page.goto(new URL('./项目开发.html', import.meta.url).href)
  await checkColumns(false)
  await checkLimit(0.30)
  await captureLayout('editor')
  await label('切换窗口布局').click()
  await label('Agent').click()
  await checkColumns(true)
  await captureLayout('agent')
  await page.getByRole('button', { name: '应用修改', exact: true }).click()
  await checkLimit(0.20)
  await page.keyboard.press('Control+e')
  await checkColumns(false)
  await checkLimit(0.20)
  console.log('PASS Editor、Agent 三栏位置和切换后草稿保留')

  await label('项目联调').click()
  await visible(/4\s*\/\s*4\s*通过/)
  await captureLayout('run')
  await page.locator('.agent').getByRole('button',{name:'AI 会话',exact:true}).click()
  const explorer = editor.locator('.explorer:visible').first()
  const objects = [
    ['助理', 'assistant'],
    ['技能', 'skill'],
    ['工具', 'tool'],
    ['工作流', 'flow'],
    ['dsh 插件', 'plugin'],
  ]
  for (const [name, file] of objects) {
    await label('打开' + name, explorer).click()
    await stage.waitFor()
    await captureLayout(file)
  }
  await label('打开工作流', explorer).click()
  await checkLimit(0.20)
  await page.keyboard.press('Control+s')
  await visible('已保存')
  await page.reload()
  await checkColumns(false)
  await checkLimit(0.30)
  console.log('PASS 项目联调、五类编辑器切换、快捷键保存及刷新重置')

  await label('打开助理').click()
  await label('使用工艺参数校核').click()
  await label('项目联调').click()
  await visible('请在助理中开启工具')
  await label('使用工艺参数校核').click()
  await label('打开工具').click()
  await label('偏差输出字段').fill('offset')
  await label('项目联调').click()
  await visible('校核工具返回 offset')
  await label('打开技能').click()
  await page.locator('.issueRow').first().click()
  assert.equal(await label('偏差输出字段').inputValue(),'offset')
  await label('偏差输出字段').fill('deviationMm')
  await label('项目联调').click()
  await visible('3 / 4 通过')
  await page.locator('.agent').getByRole('button',{name:'AI 会话',exact:true}).click()
  await label('关闭 AI 对话').click()
  assert.equal(await page.locator('.agent:visible').count(),0)
  await page.keyboard.press('Control+e')
  await checkColumns(true)
  await page.keyboard.press('Control+e')
  assert.equal(await page.locator('.agent:visible').count(),0)
  await label('切换 AI 会话').click()
  await checkColumns(false)
  console.log('PASS 助理开关、字段不匹配、失败定位、布局独立保留')
  const btn = name=>page.getByRole('button',{name,exact:true})
  await label('新建对象').click()
  await page.getByPlaceholder('输入名称').fill('精密校核')
  await btn('创建并打开').click()
  await visible('SKILL.md')
  await btn('用于联调').click()
  await btn('确认换用').click()
  await label('打开助理').click()
  await stage.getByText('精密校核',{exact:true}).last().waitFor()
  await btn('从样例中选用').click()
  await page.locator('dialog .pick').filter({hasText:'图纸批注'}).click()
  await btn('标注图纸').click()
  await visible('模拟入口可用')
  await label('关闭弹窗').click()
  console.log('PASS 新建独立对象、换用、资源副本和插件预览')

  await page.reload()
  await page.keyboard.press('Control+e')
  await btn('更多操作：工艺卡缺值处理').click({force:true,timeout:400}).catch(async()=>{
    await btn('工艺卡缺值处理').hover()
    await btn('更多操作：工艺卡缺值处理').click()
  })
  await page.getByText('删除会话',{exact:true}).first().click()
  await btn('确认删除').click()
  await page.keyboard.press('Control+e')
  await page.keyboard.press('Control+e')
  assert.equal(await btn('工艺卡缺值处理').count(),0)
  await page.reload()
  await page.keyboard.press('Control+e')
  await btn('工艺卡缺值处理').waitFor()
  console.log('PASS 删除预置会话、切换布局保持、刷新恢复')
  await btn('对话联调').click()
  await label('联调消息').fill('工艺卡 A 实测 10.28 mm，请送审')
  await btn('发送联调消息').click()
  await visible(/按当前规则应提交审批/)
  await btn('配置工艺卡送审流程').click()
  await threshold.fill('0.2')
  await btn('用草稿重试').click()
  await visible(/按当前规则应人工复核/)
  await captureLayout('process-chat')
  await btn('退出对话联调').click()
  await checkColumns(true)
  await checkLimit(0.20)
  console.log('PASS 离线版送审对话、定位条件、按草稿改判和退出联调')
  for (const width of [1180, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width > 900 ? 900 : 844 })
    await page.reload()
    await editor.waitFor()
    await stage.waitFor()
    await captureLayout('editor-' + width)
    await btn('对话联调').click()
    await label('联调消息').fill('工艺卡 A 实测 10.28 mm，请送审')
    await btn('发送联调消息').click()
    await btn('查看第 1 轮调用过程').click()
    await btn('配置工艺卡送审流程').waitFor()
    await captureLayout('trace-' + width)
  }
  assert.deepEqual(overflow, [], '页面水平溢出')
  assert.deepEqual(errors, [], '浏览器脚本异常')
  console.log('PASS 1440、1180、960、768、390、320 像素布局，无页面脚本异常')
} catch (error) {
  await shot('error')
  console.error((await page.locator('body').innerText()).slice(-750), errors)
  throw error
} finally {
  await browser.close()
}
