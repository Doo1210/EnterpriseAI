// Run after npm run build, using an isolated browser context.
import assert from 'node:assert/strict'
import { strToU8, zipSync } from 'fflate'
import { preview } from 'vite'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const server = await preview({
  build: { outDir: process.env.DEMO_DIST || 'dist' },
  preview: { host: '127.0.0.1', port: 0, open: false },
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 840 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const visit = path => page.goto(server.resolvedUrls.local[0] + '#' + path)
  const button = name => page.getByRole('button', { name, exact: true })
  const card = name => page.getByRole('article', { name, exact: true })
  const back = name => page.getByRole('navigation', { name: '目录路径' }).getByRole('link', { name, exact: true }).click()
  const search = page.getByLabel('搜索技能', { exact: true })
  const reader = page.locator('.skill-package')
  const content = reader.locator('.skill-reader-scroll')
  const actions = page.locator('.page-toolbar-controls')
  const switchUser = async name => {
    await page.locator('.account-button').click()
    await page.locator('.account-menu-user strong').getByText(name, { exact: true }).click()
    await page.locator('.account-button[title="' + name + '"]').waitFor()
  }
  const capture = async name => {
    if (process.env.QA_DIR) await page.screenshot({ path: process.env.QA_DIR + '/skill-' + name + '.png', animations: 'disabled' })
  }
  const openCard = async name => {
    await card(name).locator('.assistant-card-link').click()
    await reader.getByRole('heading', { name, exact: true }).waitFor()
  }
  const memberSkill = async (name, scope) => {
    await visit('/admin/members/zhou/resources')
    await button('技能').click()
    await page.getByRole('radio', { name: scope }).check()
    await search.fill(name)
    await card(name).hover()
    await card(name).getByRole('link', { name: '查看技能：' + name }).click()
    await reader.getByRole('heading', { name, exact: true }).waitFor()
    assert.equal((await actions.innerText()).trim(), '技能信息')
  }
  const readSummary = async from => {
    await capture(from)
    const tree = await reader.locator('.skill-file-tree').innerText()
    const texts = [await content.innerText()]
    for (const path of ['references/summary-checklist.md', 'assets/document-summary.md', 'SKILL.md']) {
      await button(path).click()
      assert.equal(await content.getAttribute('aria-label'), path + ' 正文')
      texts.push(await content.innerText())
    }
    assert.equal(texts[0], texts.at(-1))
    assert.match(texts[1], /依据核对/)
    assert.match(texts[2], /关键结论/)
    assert.doesNotMatch(texts[0], /用户权限|授权来源|技能信息/)
    return { tree, texts, bounds: await reader.boundingBox() }
  }

  const portal = '/work/resources?type=技能'
  await visit(portal)
  await openCard('文档总结')
  await button('复制为我的技能').waitFor()
  const original = await readSummary('portal')
  await visit('/admin/skills')
  await search.fill('文档总结')
  await openCard('文档总结')
  assert.deepEqual(await readSummary('enterprise'), original)
  assert.equal((await actions.innerText()).trim(), '维护配置')
  await actions.getByRole('link', { name: '维护配置' }).click()
  await page.getByLabel('技能指令').fill('未保存的指令不应出现在详情中')
  await button('返回').click()
  assert.equal(await content.innerText(), original.texts[0])
  await back('技能')
  assert.equal(await search.inputValue(), '文档总结')
  await visit('/admin/skills/skill-summary')
  await reader.waitFor()
  assert.match(page.url(), /skill-summary\/detail/)
  await visit('/admin/skills/skill-summary?tab=sharing')
  await page.locator('.grant-manager').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.grant-manager').waitFor({ state: 'hidden' })
  console.log('PASS — enterprise reader, saved instructions, catalog search and old links')

  await memberSkill('文档总结', '已获授权')
  assert.deepEqual(await readSummary('member'), original)
  await button('references/summary-checklist.md').click()
  await button('技能信息').click()
  const dialog = page.getByRole('dialog')
  const info = await dialog.innerText()
  assert.match(info, /周可欣的资源/)
  assert.match(info, /企业组织/)
  assert.match(info, /可使用/)
  assert.doesNotMatch(info, /可编辑|复制为我的技能/)
  await capture('info')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await content.innerText(), original.texts[1])
  await back('周可欣的资源')
  assert.equal(await search.inputValue(), '文档总结')
  assert(await page.getByRole('radio', { name: '已获授权' }).isChecked())
  console.log('PASS — member permissions outside the saved package, selection and filters retained')

  await page.setViewportSize({ width: 320, height: 740 })
  for (const [key, path] of Object.entries({
    portal: '/work/resources/detail/resource/skill-summary?type=技能',
    enterprise: '/admin/skills/skill-summary/detail',
    member: '/admin/members/zhou/resources/skills/skill-summary',
  })) {
    await visit(path)
    await page.waitForFunction(path => location.hash.startsWith('#' + path), path.split('?')[0])
    const select = page.getByLabel('切换技能文件')
    await select.selectOption({ label: 'assets/document-summary.md' })
    assert.equal(await content.innerText(), original.texts[2])
    await capture(key + '-narrow')
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await select.selectOption({ label: 'SKILL.md' })
    assert.equal(await content.innerText(), original.texts[0])
  }
  console.log('PASS — mobile file selection in all three directories')

  await page.setViewportSize({ width: 1280, height: 840 })
  const name = '交接材料核验'
  await visit('/admin/skills')
  await button('导入技能').click()
  await dialog.locator('.el-select').click()
  await page.getByRole('option', { name: /周可欣/ }).click()
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'handover.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync({
      'SKILL.md': strToU8(`---\nname: handover-check\ndisplayName: ${name}\ndescription: 核对交接记录\nversion: 3\n---\n检查文件签收日期。`),
      instructions: strToU8('独立附带文件'),
      'a/list.txt': strToU8('第一份清单'),
      'b/list.txt': strToU8('第二份清单'),
      'data.bin': new Uint8Array([0, 1, 2]),
    })),
  })
  await button('确认导入').click()
  await dialog.waitFor({ state: 'hidden' })
  await search.fill(name)
  await openCard(name)
  await button('使用说明').waitFor()
  assert.doesNotMatch(await reader.innerText(), /检查文件签收日期|SKILL.md|list.txt|元数据/)
  assert.equal(await actions.count(), 0)
  await memberSkill(name, '已获授权')
  const saved = await content.innerText()
  assert.match(saved, /检查文件签收日期/)
  assert.match(saved, /"version": 3/)
  for (const [path, expected] of Object.entries({
    instructions: '独立附带文件', 'a/list.txt': '第一份清单', 'b/list.txt': '第二份清单', 'data.bin': '已保留二进制附件',
  })) {
    await button(path).click()
    assert((await content.innerText()).includes(expected))
  }
  await visit('/admin/members/lin/resources/skills/skill-weekly')
  await reader.getByRole('heading', { name: '周报撰写' }).waitFor()
  assert.equal((await actions.innerText()).trim(), '技能信息')
  await switchUser('周可欣')
  await visit(portal)
  await openCard(name)
  assert.equal(await content.innerText(), saved)
  await visit('/admin/members/lin/resources/skills/skill-weekly')
  await page.waitForURL(url => !url.hash.includes('/resources/skills/'))
  assert.equal(await reader.count(), 0)
  console.log('PASS — imported files, metadata, original access and restricted direct links')

  await switchUser('林知远')
  await visit(portal)
  await card('周报撰写').hover()
  await button('更多操作：周报撰写').click()
  await page.getByRole('menuitem', { name: '删除' }).click()
  await button('删除').click()
  await card('周报撰写').waitFor({ state: 'detached' })
  await openCard('文档总结')
  await back('技能')
  await card('文档总结').waitFor()
  assert.equal(await card('周报撰写').count(), 0)
  await page.reload()
  await card('周报撰写').waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS — deletion survives navigation and reload restores the original catalog')
} finally {
  await browser.close()
  await server.close()
}
