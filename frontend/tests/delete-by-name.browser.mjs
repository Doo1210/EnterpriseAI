// Run after npm run build with the same Playwright environment as demo-reset.browser.mjs.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { switchDemoAccount } from './demoAccount.mjs'
import { stageBatchRevocation } from './grantDialog.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const server = await preview({
  build: { outDir: process.env.DEMO_DIST || 'dist' },
  preview: { host: '127.0.0.1', port: 0, open: false },
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(6500)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const visit = path => page.goto(server.resolvedUrls.local[0] + '#' + path)
  const more = name => page.getByRole('button', { name: '更多操作：' + name, exact: true })
  const action = async (name, command) => {
    await more(name).click()
    await page.getByRole('menuitem', { name: command, exact: true }).click()
  }
  const checkDelete = async (name, kind, screenshot) => {
    const dialog = page.getByRole('dialog', { name: '删除' + kind, exact: true })
    const panel = page.locator('.workspace-dialog:visible')
    const capture = async suffix => {
      if (process.env.QA_DIR) await panel.screenshot({ path: process.env.QA_DIR + '/' + screenshot + suffix + '.png', animations: 'disabled' })
    }
    const field = dialog.getByRole('textbox', { name: kind + '名称', exact: true })
    const button = dialog.getByRole('button', { name: kind === '共享空间' ? '删除空间' : '删除' + kind, exact: true })
    const open = async () => {
      await action(name, kind === '共享空间' ? '删除空间' : '删除')
      await field.waitFor()
      assert.equal(await field.inputValue(), '')
      assert(await button.isDisabled())
      assert.equal(await dialog.locator('.target-name').textContent(), name)
    }
    if (screenshot.startsWith('organization-')) {
      await action(name, '删除')
      const blocker = page.locator('.el-message-box')
      await blocker.getByText(/逐人或批量撤回授权并保存/).waitFor()
      await blocker.getByRole('button', { name: '管理授权' }).click()
      await stageBatchRevocation(page.locator('.grant-manager'))
      await blocker.getByRole('button', { name: '确认撤回并保存' }).click()
      await page.locator('.grant-manager').waitFor({ state: 'hidden' })
    }
    await open()
    await capture('-empty')
    for (const wrong of [name.slice(0, -1), ' ' + name, name + ' ', name.toLowerCase()]) {
      if (wrong === name) continue
      await field.fill(wrong)
      assert(await button.isDisabled())
      await field.press('Enter')
      assert(await field.isVisible())
    }
    await field.fill(name)
    assert(await button.isEnabled())
    await field.press('Enter')
    assert(await dialog.isVisible())
    await dialog.getByRole('button', { name: '取消' }).click()
    await dialog.waitFor({ state: 'hidden' })
    await open()
    await field.fill(name + 'x')
    assert(await dialog.getByText(/名称不一致/).isVisible())
    assert(await button.isDisabled())
    await capture('-mismatch')
    await field.fill(name)
    await capture('')
    assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().width <= innerWidth))
    await button.click()
    await dialog.waitFor({ state: 'hidden' })
    await more(name).waitFor({ state: 'hidden' })
    console.log('PASS — ' + screenshot + ' exact match, cancellation, reset, explicit deletion')
  }

  const libraryList = '/work/resources?type=知识'
  const switchMember = async name => {
    await switchDemoAccount(page, name)
    await visit(libraryList)
  }
  await visit(libraryList)
  await checkDelete('个人工作参考库', '知识库', 'personal-library')
  const shared = '设计交付规范'
  const remove = page.locator('.el-message-box')
  for (const choice of ['取消', '移除']) {
    await more(shared).click()
    await page.getByRole('menuitem', { name: '移除' }).waitFor()
    assert.equal(await page.getByRole('menuitem', { name: '删除' }).count(), 0)
    await page.getByRole('menuitem', { name: '移除' }).click()
    await remove.waitFor()
    assert.equal(await remove.getByRole('textbox').count(), 0)
    if (process.env.QA_DIR) await remove.screenshot({ path: process.env.QA_DIR + '/shared-library.png', animations: 'disabled' })
    await remove.getByRole('button', { name: choice }).click()
    await remove.waitFor({ state: 'hidden' })
  }
  await more(shared).waitFor({ state: 'hidden' })
  await switchMember('周可欣')
  await more(shared).waitFor()
  await checkDelete('业务邮件范例', '知识库', 'library-with-members')
  await switchMember('林知远')
  await more('个人交接资料库').waitFor()
  for (const name of [shared, '业务邮件范例', '个人工作参考库']) assert.equal(await more(name).count(), 0)
  await visit('/admin/knowledge')
  await more(shared).waitFor()
  await page.getByRole('article', { name: shared }).hover()
  await page.getByRole('button', { name: '管理授权：' + shared, exact: true }).click()
  const manager = page.locator('.grant-manager')
  const removedMember = manager.locator('.grant-row').filter({ hasText: '林知远' })
  await removedMember.getByText('已移除', { exact: true }).first().waitFor()
  await removedMember.getByRole('button', { name: '恢复' }).click()
  await removedMember.getByText('已移除', { exact: true }).first().waitFor({ state: 'hidden' })
  await manager.getByRole('button', { name: '取消' }).click()
  await manager.waitFor({ state: 'hidden' })
  await visit(libraryList)
  await more(shared).waitFor()
  console.log('PASS — restoring an existing grant makes the shared library accessible again')
  await visit('/admin/knowledge')
  await page.getByRole('button', { name: '新建知识库' }).waitFor()
  await page.setViewportSize({ width: 320, height: 740 })
  await checkDelete(shared, '知识库', 'organization-library')
  await page.setViewportSize({ width: 1440, height: 900 })
  await visit(libraryList)
  await switchMember('周可欣')
  await more('个人交接资料库').waitFor()
  assert.equal(await more(shared).count(), 0)
  await page.reload()
  await more(shared).waitFor()
  await more('个人工作参考库').waitFor()
  await more('业务邮件范例').waitFor()
  console.log('PASS — knowledge removal needs no name, only affects the current member, deletion affects recipients, refresh restores presets')

  await visit('/work/assistants')
  await action('客户沟通助理', '移除')
  const dismiss = page.locator('.el-message-box')
  await dismiss.waitFor()
  assert.equal(await dismiss.getByRole('textbox').count(), 0)
  await dismiss.getByRole('button', { name: '取消' }).click()
  await checkDelete('报告助理', '助理', 'personal-assistant')
  await visit('/work/workspace?scope=shared')
  await action('客户交付资料', '退出空间')
  const leave = page.getByRole('dialog', { name: '退出共享空间' })
  await leave.waitFor()
  assert.equal(await leave.getByRole('textbox').count(), 0)
  await leave.getByRole('button', { name: '取消' }).click()
  await visit('/work/assistants')
  await more('客户沟通助理').waitFor()
  assert.equal(await more('报告助理').count(), 0)
  await page.reload()
  await more('报告助理').waitFor()
  console.log('PASS — navigation, refresh reset, unchanged dismissal and leave dialogs')

  await visit('/admin/assistants')
  await checkDelete('文档整理助理', '助理', 'organization-assistant')
  await visit('/admin/members/zhou/resources')
  await checkDelete('客户沟通助理', '助理', 'member-assistant')
  await visit('/work/assistants')
  await more('报告助理').waitFor()
  assert.equal(await more('客户沟通助理').count(), 0)
  await page.setViewportSize({ width: 320, height: 740 })
  await checkDelete('设计评审助理', '助理', 'mobile-assistant')
  await visit('/work/workspace?scope=shared')
  await checkDelete('南区产线 · 电气图纸评审', '共享空间', 'mobile-workspace')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: '新建共享空间' }).click()
  const longName = 'AI  项目 · 删除确认 - CASE' + ' AB'.repeat(12)
  await page.getByLabel('空间名称', { exact: true }).fill(longName)
  await page.getByRole('button', { name: '完成', exact: true }).click()
  await checkDelete(longName, '共享空间', 'shared-workspace')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.httpServer.close()
}
