// Run after npm run build in an isolated browser context.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { preview } from 'vite'
import { zipSync } from 'fflate'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const server = await preview({
  build: { outDir: process.env.DEMO_DIST || 'dist' },
  preview: { host: '127.0.0.1', port: 0, open: false },
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const open = path => page.goto(server.resolvedUrls.local[0] + '#' + path)
  const button = name => page.getByRole('button', { name, exact: true })
  const form = page.locator('form.composer')
  const spreadsheet = {
    name: '项目进度.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(zipSync({ 'xl/workbook.xml': Buffer.from('<workbook/>'), 'media/test.bin': Buffer.alloc(310000, 0xff) }, { level: 0 })),
  }
  const chooseLocal = async files => {
    const pending = page.waitForEvent('filechooser')
    await form.getByText('本机文件', { exact: true }).click()
    const chooser = await pending
    assert(chooser.isMultiple())
    assert.equal(await chooser.element().getAttribute('accept'), null)
    await chooser.setFiles(files)
  }
  const checkOriginal = async ({ name, buffer }) => {
    const pending = page.waitForEvent('download')
    await page.getByLabel('本轮附件').getByRole('button', { name, exact: true }).last().click()
    const download = await pending
    assert.equal(download.suggestedFilename(), name)
    assert((await readFile(await download.path())).equals(buffer), name + ' changed after sending')
  }
  const capture = async name => {
    if (process.env.QA_DIR) await form.screenshot({ path: process.env.QA_DIR + '/' + name + '.png', animations: 'disabled' })
  }
  const appearance = () => form.evaluate(el => {
    const editor = el.querySelector('textarea')
    return {
      hint: editor.placeholder,
      height: getComputedStyle(editor).minHeight,
      radius: getComputedStyle(el).borderRadius,
      controls: [...el.querySelectorAll('.composer-toolbar button')].map(control => control.ariaLabel),
    }
  })
  await open('/work/chat')
  const portal = page.getByLabel('工作内容', { exact: true })
  const addMenu = form.locator('.attach-list:visible')
  await button('添加文件或指令').click()
  await addMenu.getByText('工作空间文件', { exact: true }).waitFor()
  assert.deepEqual(await addMenu.locator('strong').allTextContents(), ['添加', '指令'])
  assert.deepEqual(await addMenu.locator('.composer-command span').allTextContents(), ['本机文件', '工作空间文件', '权限', '模型'])
  assert.deepEqual(await addMenu.locator('.composer-command small').allTextContents(),
    ['从本机添加文件', '从工作空间添加文件', '查看或切换会话权限', '选择下一轮使用的模型'])
  assert.doesNotMatch(await addMenu.innerText(), /复制|\/copy|工作示例|默认工作目录|产品组工作周报/)
  assert.equal(await addMenu.locator('input').count(), 0)
  if (process.env.QA_DIR) await page.screenshot({ path: process.env.QA_DIR + '/add-menu.png', animations: 'disabled' })
  await button('添加文件或指令').click()
  await portal.fill('@产品组工作周报')
  await addMenu.getByText('产品组工作周报.md').waitFor()
  assert.equal(await addMenu.locator('.composer-command').count(), 0)
  await portal.press('Enter')
  await button('移除引用 产品组工作周报.md').click()
  for (const command of ['/workspace', '/copy']) {
    await portal.fill(command)
    await addMenu.getByText('/workspace', { exact: true }).waitFor()
    await portal.press('Enter')
    const picker = page.locator('.workspace-dialog:visible')
    await picker.getByText('工作空间文件', { exact: true }).waitFor()
    await picker.getByRole('button', { name: '取消' }).click()
    await picker.waitFor({ state: 'hidden' })
    assert.equal(await portal.inputValue(), '')
  }
  console.log('PASS — compact add menu, directory references and workspace commands')
  await portal.fill('仅留在门户的草稿')
  const expected = await appearance()
  assert.deepEqual(expected.controls, ['添加文件或指令', '会话权限', '选择模型', '发送消息'])
  const model = button('选择模型')
  const defaultModel = await model.innerText()
  await capture('portal')
  await button('会话权限').click()
  await page.getByRole('menuitem', { name: '仅可查看' }).click()
  await button('会话权限').getByText('仅可查看').waitFor()
  await open('/admin/assistants')
  const search = page.getByLabel('搜索助理')
  await search.fill('文档整理')
  const editor = page.getByLabel('调试消息')
  const start = async () => {
    await page.locator('.assistant-card[aria-label="文档整理助理"]').hover()
    await button('临时对话：文档整理助理').click()
    await editor.waitFor()
    await button('关闭临时对话').click({ trial: true })
    const { width, height } = page.viewportSize()
    const side = width <= 520 ? 16 : 36
    const box = await page.locator('.admin-assistant-conversation.el-dialog').boundingBox()
    assert.deepEqual(box, { x: side, y: 52, width: width - 2 * side, height: height - 104 })
    if (process.env.QA_DIR) await page.screenshot({ path: process.env.QA_DIR + '/dialog-' + width + '.png', animations: 'disabled' })
  }
  const close = async () => {
    await button('关闭临时对话').click()
    await editor.waitFor({ state: 'hidden' })
    assert.equal(await search.inputValue(), '文档整理')
  }
  const directory = page.locator('.debug-run-details code')
  await start()
  const firstId = await directory.innerText()
  assert.deepEqual(await appearance(), expected)
  assert.equal(await page.getByText(/重新开始/).count(), 0)
  assert(await button('发送消息').isDisabled())
  await capture('temporary')
  await button('会话权限').click()
  for (const name of ['工作目录内修改', '完全权限']) {
    assert(await page.getByRole('menuitem', { name }).isDisabled())
  }
  await page.getByRole('menuitem', { name: '仅可查看' }).click()
  await button('添加文件或指令').click()
  await form.getByText('/files').waitFor()
  assert.equal(await form.getByText('打开工作目录').count(), 0)
  assert.equal(await form.getByText('工作空间文件', { exact: true }).count(), 0)
  await chooseLocal([{ name: '临时.txt', mimeType: 'text/plain', buffer: Buffer.from('测试') }, spreadsheet])
  await button('移除附件 临时.txt').waitFor()
  await editor.fill('第一行')
  await editor.press('Shift+Enter')
  await editor.pressSequentially('2')
  assert.equal(await editor.inputValue(), '第一行\n2')
  await editor.press('Enter')
  await page.getByLabel('本轮附件').getByText('临时.txt').waitFor()
  await checkOriginal(spreadsheet)
  assert.equal(await editor.inputValue(), '')
  await editor.fill('/model')
  await editor.press('Enter')
  await page.locator('.conversation-model-popper:visible .el-dropdown-menu__item:not(.is-disabled):not(:has(.composer-model-check))').first().click()
  const otherModel = await model.innerText()
  assert.notEqual(otherModel, defaultModel)
  await editor.fill('@临时')
  await editor.press('Enter')
  await button('移除引用 临时.txt').waitFor()
  await editor.fill('继续整理')
  await button('发送消息').click()
  assert.deepEqual(await page.locator('.message-model').allTextContents(), [defaultModel, otherModel].map(name => '模拟回复 · ' + name))
  assert.equal(await directory.innerText(), firstId)
  await editor.fill('未发送草稿')
  await capture('multi-turn')
  await close()
  await start()
  assert.notEqual(await directory.innerText(), firstId)
  assert.equal(await editor.inputValue(), '')
  assert.equal(await model.innerText(), defaultModel)
  assert.equal(await page.locator('.message, .file-chip').count(), 0)
  await button('文件').click()
  await page.getByText('当前目录暂无文件').waitFor()
  await form.locator('input[type=file]').setInputFiles(spreadsheet)
  await button('移除附件 项目进度.xlsx').waitFor()
  await editor.press('Enter')
  await page.getByLabel('本轮附件').getByText(spreadsheet.name).waitFor()
  await editor.fill('@项目进度')
  await editor.press('Enter')
  await button('移除引用 项目进度.xlsx').waitFor()
  await editor.fill('按这个文件继续')
  await editor.press('Enter')
  await page.getByLabel('本轮附件').nth(1).waitFor()
  await checkOriginal(spreadsheet)
  await close()
  console.log('PASS — shared input, read-only debug, attachments, references, per-turn models and session cleanup')

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 720 })
    await start()
    assert.deepEqual(await appearance(), expected)
    assert(await form.evaluate(el => el.scrollWidth <= el.clientWidth))
    await capture('temporary-' + width)
    await editor.fill('/')
    await form.getByText('/model').waitFor()
    await editor.press('Escape')
    await form.getByText('/model').waitFor({ state: 'hidden' })
    assert(await editor.isVisible())
    await model.click()
    await page.locator('.conversation-model-popper:visible .composer-model-check').click()
    await editor.fill('窄屏验证')
    await button('发送消息').click()
    await page.locator('.message-model').waitFor()
    await close()
  }
  await open('/work/chat')
  assert.equal(await portal.inputValue(), '仅留在门户的草稿')
  assert.equal(await model.innerText(), defaultModel)
  console.log('PASS — narrow layouts, keyboard dismissal and portal draft isolation')

  await page.setViewportSize({ width: 1440, height: 900 })
  await portal.fill('')
  await button('添加文件或指令').click()
  const document = { name: '说明.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: Buffer.from(zipSync({ 'word/document.xml': Buffer.from('<document/>') })) }
  const pdf = { name: '技术规范.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n%\x00\xff\n%%EOF', 'latin1') }
  const raw = { name: '无扩展名', mimeType: 'application/octet-stream', buffer: Buffer.from([255, 0, 128, 12]) }
  const png = { name: '截图.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64') }
  await chooseLocal([spreadsheet, document, pdf, raw])
  await button('移除附件 无扩展名').waitFor()
  const archive = { name: '项目.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync({ '文件': raw.buffer })) }
  const transfer = async (kind, file) => portal.evaluate((input, { kind, file }) => {
    const data = new DataTransfer()
    data.items.add(new File([new Uint8Array(file.bytes)], file.name, { type: file.mimeType }))
    input.dispatchEvent(kind === 'paste'
      ? new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
      : new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }))
  }, { kind, file: { name: file.name, mimeType: file.mimeType, bytes: [...file.buffer] } })
  await transfer('drop', archive)
  await transfer('paste', png)
  await button('移除附件 截图.png').waitFor()
  await form.locator('input[type=file]').setInputFiles(Array.from({ length: 20 }, (_, i) => ({ ...png, name: i + '.png' })))
  await page.getByText('每条消息最多添加 20 张图片。').waitFor()
  assert.equal(await form.locator('.file-chip').count(), 6)
  await capture('local-files')
  await page.setViewportSize({ width: 320, height: 720 })
  const chips = form.locator('.attachments')
  assert.equal(await chips.evaluate(el => getComputedStyle(el).display), 'flex')
  assert(await chips.evaluate(el => el.scrollWidth <= el.clientWidth && el.clientHeight <= 160))
  await capture('local-files-narrow')
  await page.setViewportSize({ width: 1440, height: 900 })
  await open('/admin/assistants')
  await search.waitFor()
  await open('/work/chat')
  await button('移除附件 截图.png').waitFor()
  assert.equal(await portal.inputValue(), '')
  await button('发送消息').click()
  await page.getByText('已收到附件。希望我如何处理这些文件？').waitFor()
  for (const file of [spreadsheet, document, pdf, raw, archive, png]) await checkOriginal(file)
  assert.equal(await form.locator('.file-chip').count(), 0)
  assert(await button('发送消息').isDisabled())
  await portal.fill('/files')
  const picker = page.waitForEvent('filechooser')
  await portal.press('Enter')
  const largeText = { name: '会议记录.md', mimeType: 'text/markdown', buffer: Buffer.from('会议内容\n' + '会议记录'.repeat(30000)) }
  await (await picker).setFiles(largeText)
  await button('移除附件 会议记录.md').waitFor()
  await portal.fill('请整理会议纪要')
  await portal.press('Enter')
  await page.getByText('已按引用资料整理会议纪要草稿。', { exact: false }).waitFor()
  await checkOriginal(largeText)
  const originalUrl = page.url()
  await page.locator('.history-title').getByText(spreadsheet.name, { exact: true }).click({ button: 'right' })
  await page.locator('.history-menu').getByText('分叉会话', { exact: true }).click()
  await page.locator('.history-title').getByText(spreadsheet.name + ' (1)', { exact: true }).click()
  await page.waitForURL(url => url.href !== originalUrl)
  await checkOriginal(spreadsheet)
  await checkOriginal(largeText)
  const rasters = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 2
    return ['image/jpeg', 'image/webp'].map(type => canvas.toDataURL(type).split(',')[1])
  })
  const photos = [
    { name: '相片.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(rasters[0], 'base64') },
    { name: '插图.webp', mimeType: 'image/webp', buffer: Buffer.from(rasters[1], 'base64') },
    { name: '示意.gif', mimeType: 'image/gif', buffer: Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64') },
  ]
  await form.locator('input[type=file]').setInputFiles(photos)
  await button('移除附件 示意.gif').waitFor()
  await portal.press('Enter')
  await page.getByLabel('本轮附件').getByText('示意.gif').waitFor()
  for (const file of photos) await checkOriginal(file)
  assert.deepEqual(errors, [])
  console.log('PASS — unrestricted picker, binary drop/paste, image count, attachment-only send and byte-exact downloads')
} finally {
  await browser.close()
  await server.close()
}
