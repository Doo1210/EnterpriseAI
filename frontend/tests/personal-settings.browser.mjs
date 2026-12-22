// Build first. Run with the same Playwright environment as account-menu.browser.mjs.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { switchDemoAccount } from './demoAccount.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const server = await preview({
  build: { outDir: process.env.DEMO_DIST || 'dist' },
  preview: { host: '127.0.0.1', port: 0, open: false },
})
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.setDefaultTimeout(6000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const dialog = page.getByRole('dialog', { name: '设置', exact: true })
const select = name => dialog.locator('.el-select').filter({ has: page.getByRole('combobox', { name, exact: true }) })
const value = name => select(name).innerText()
const nav = dialog.getByRole('navigation', { name: '设置分类' })
const panel = name => dialog.getByRole('region', { name, exact: true })
async function show(name) {
  const tab = button(name, nav)
  await tab.click()
  await panel(name).waitFor()
  assert.equal(await tab.getAttribute('aria-current'), 'page')
}
const count = dialog.getByRole('spinbutton', { name: '工具并行调用数量' })
const option = name => page.getByRole('option', { name, exact: true })
async function capture(name) {
  if (process.env.QA_DIR) {
    await page.screenshot({ path: process.env.QA_DIR + '/' + name + '.png', animations: 'disabled' })
  }
}
async function checkDesktopLayout() {
  const bounds = await dialog.locator('.personal-settings').evaluate(el => {
    const rect = selector => el.querySelector(selector).getBoundingClientRect()
    const left = el.getBoundingClientRect().left + el.clientLeft
    const active = rect('nav [aria-current]')
    const sidebar = rect('nav')
    const section = el.querySelector('section')
    return {
      header: rect('.el-dialog__header').height,
      leftInset: active.left - left,
      rightInset: left + sidebar.width - active.right,
      overflow: section.scrollHeight - section.clientHeight,
    }
  })
  assert(bounds.header <= 60, JSON.stringify(bounds))
  assert(bounds.leftInset >= 10 && Math.abs(bounds.leftInset - bounds.rightInset) <= 1, JSON.stringify(bounds))
  assert.equal(bounds.overflow, 0)
  console.log('PASS — settings layout', bounds)
}
async function open() {
  await button('用户菜单').click()
  await button('设置', page.locator('#account-menu')).click()
  await panel('外观主题').waitFor()
  await page.locator('#account-menu').waitFor({ state: 'hidden' })
}
async function close() {
  await dialog.locator('.el-dialog__headerbtn').click()
  await dialog.waitFor({ state: 'hidden' })
}
async function choose(label, next) {
  await select(label).click()
  await option(next).click()
}
try {
  await page.goto(server.resolvedUrls.local[0] + '#/work/chat')
  await page.locator('.new-chat').waitFor()
  await open()
  await capture('settings')
  await checkDesktopLayout()
  assert.equal(await nav.getByRole('button').count(), 6)
  assert(await nav.evaluate(el => el.getBoundingClientRect().right <= el.nextElementSibling.getBoundingClientRect().left))
  await show('会话偏好')
  await capture('settings-conversation')
  assert.equal(await dialog.getByRole('combobox').count(), 5)
  assert.doesNotMatch(await dialog.innerText(), /高级设置|通用|快捷键|dsh|通知/i)
  assert.match(await value('工作步骤展示'), /标准/)
  assert.match(await value('性能与用量'), /简洁/)
  await show('交互偏好')
  assert.equal(await dialog.getByRole('combobox').count(), 2)
  assert.match(await value('繁忙时的发送行为'), /排队发送/)
  assert.match(await value('网页链接默认打开方式'), /应用内侧边栏/)
  assert.equal(await count.count(), 0)
  await show('关于')
  assert.match(await dialog.innerText(), /平台版本/)
  assert.doesNotMatch(await dialog.innerText(), /dsh/i)
  await show('Agent运行')
  const runtime = panel('Agent运行')
  assert.equal(await runtime.locator('.preference-row').count(), 2)
  assert.match(await value('Agent Loop'), /跟随平台默认/)
  assert.match(await runtime.innerText(), /当前使用 ReAct/)
  assert.equal(await count.inputValue(), '10')
  await checkDesktopLayout()
  await capture('settings-runtime')
  await choose('Agent Loop', '固定使用 ReAct')
  assert.match(await runtime.innerText(), /不随平台默认设置变化/)
  assert.equal(await count.inputValue(), '10')
  await count.fill('3')
  await count.press('Tab')
  await capture('settings-runtime-fixed')
  await show('会话偏好')
  await choose('新会话默认权限', '完全权限')
  await button('取消', page.locator('.el-message-box')).click()
  assert.match(await value('新会话默认权限'), /工作目录内修改/)
  await choose('新会话默认权限', '仅可查看')
  await choose('收起后显示的回复', '全部回复')
  await choose('工作步骤展示', '完全展开')
  assert.equal(await select('收起后显示的回复').count(), 0)
  await choose('工作步骤展示', '详细')
  assert.match(await value('收起后显示的回复'), /全部回复/)
  await choose('工作步骤收起时机', '下次有新消息时')
  await choose('性能与用量', '详细')
  await show('交互偏好')
  await choose('网页链接默认打开方式', '默认浏览器')
  await close()
  assert.match(await button('会话权限').innerText(), /仅可查看/)
  console.log('PASS — groups, defaults, conditional rows and permission confirmation')

  const editor = page.getByRole('textbox', { name: '工作内容', exact: true })
  const turns = page.locator('.conversation-turn')
  const submit = async text => { await editor.fill(text); await editor.press('Enter') }
  await submit('第一条测试消息')
  await button('停止处理').waitFor()
  await submit('第二条排队消息')
  await turns.nth(1).locator('.assistant-response').waitFor()
  assert.equal(await turns.count(), 2)
  assert.equal(await turns.first().locator('details.turn-process[open]').count(), 0)
  assert.equal(await turns.last().locator('details.turn-process[open]').count(), 1)
  assert.match(await turns.last().textContent(), /预估输入/)
  await open()
  await show('会话偏好')
  await choose('新会话默认权限', '工作目录内修改')
  await show('交互偏好')
  await choose('繁忙时的发送行为', '插话发送')
  await close()
  assert.match(await button('会话权限').innerText(), /仅可查看/)
  const address = 'https://settings.test/example'
  await page.context().route(address, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<p>预览测试</p>' }))
  await submit('第三条测试消息 [资料](' + address + ')')
  await button('停止处理').waitFor()
  await submit('补充要求')
  await turns.nth(2).locator('.assistant-response').waitFor()
  assert.equal(await turns.count(), 3)
  assert.match(await turns.last().locator('.message-text').textContent(), /补充要求/)
  assert.match(await turns.last().locator('.assistant-response').textContent(), /补充要求/)
  console.log('PASS — new versus existing permissions, folding, usage, queue and steer')

  const link = turns.last().getByRole('link', { name: '资料' })
  const [popup] = await Promise.all([page.waitForEvent('popup'), link.click()])
  await popup.waitForURL(address)
  await popup.close()
  await open()
  await show('交互偏好')
  await choose('网页链接默认打开方式', '应用内侧边栏')
  await close()
  await link.click()
  await page.frameLocator('iframe[title="网页预览"]').getByText('预览测试').waitFor()
  console.log('PASS — ordinary browser and sidebar links')

  await page.getByRole('link', { name: '管理后台', exact: true }).click()
  await page.getByRole('table', { name: '用户资料' }).waitFor()
  await open()
  await capture('settings-admin')
  await checkDesktopLayout()
  await page.setViewportSize({ width: 320, height: 568 })
  assert(await nav.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().bottom <= el.nextElementSibling.getBoundingClientRect().top))
  await capture('settings-admin-mobile')
  await page.setViewportSize({ width: 1280, height: 800 })
  await show('会话偏好')
  await checkDesktopLayout()
  await show('交互偏好')
  assert.match(await value('繁忙时的发送行为'), /插话发送/)
  await show('Agent运行')
  assert.match(await value('Agent Loop'), /固定使用 ReAct/)
  assert.equal(await count.inputValue(), '3')
  await button('恢复默认并行数量').click()
  assert.equal(await count.inputValue(), '10')
  assert.match(await value('Agent Loop'), /固定使用 ReAct/)
  await close()
  await switchDemoAccount(page, '宋予安')
  await open()
  await show('Agent运行')
  assert.match(await value('Agent Loop'), /跟随平台默认/)
  await show('会话偏好')
  assert.match(await value('工作步骤展示'), /标准/)
  await select('新会话默认权限').click()
  assert(await option('完全权限').isDisabled())
  await page.keyboard.press('Escape')
  await close()
  await switchDemoAccount(page, '林知远')
  await page.setViewportSize({ width: 320, height: 568 })
  await open()
  assert(await nav.evaluate(el => el.getBoundingClientRect().bottom <= el.nextElementSibling.getBoundingClientRect().top))
  await capture('settings-mobile')
  for (const name of ['外观主题', '交互偏好', '关于', '修改密码', 'Agent运行', '会话偏好']) {
    await show(name)
    if (name === 'Agent运行') {
      assert.match(await value('Agent Loop'), /固定使用 ReAct/)
      await choose('Agent Loop', '跟随平台默认')
      assert.match(await runtime.innerText(), /当前使用 ReAct/)
      await capture('settings-runtime-mobile')
      await choose('Agent Loop', '固定使用 ReAct')
    }
    assert(await dialog.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight &&
      [...el.querySelectorAll('.el-dialog__body, nav, section')].every(item => item.scrollWidth <= item.clientWidth)))
    assert.equal(await panel(name).evaluate(el => el.scrollTop), 0)
  }
  assert.match(await value('工作步骤展示'), /详细/)
  await select('性能与用量').scrollIntoViewIfNeeded()
  await capture('settings-mobile-bottom')
  await show('修改密码')
  assert.equal(await panel('修改密码').evaluate(el => el.scrollTop), 0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.reload()
  await open()
  await show('Agent运行')
  assert.match(await value('Agent Loop'), /跟随平台默认/)
  await show('会话偏好')
  assert.match(await value('工作步骤展示'), /标准/)
  assert.deepEqual(errors, [])
  console.log('PASS — shared settings, per-account isolation, mobile and reload')
} catch (error) {
  await capture('settings-failure')
  console.error(errors)
  throw error
} finally {
  await browser.close()
  await server.close()
}
