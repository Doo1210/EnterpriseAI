// Run after npm run build with the Playwright settings used by demo-reset.browser.mjs.
import assert from 'node:assert/strict'
import { preview } from 'vite'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
const server = await preview({
  build: { outDir: process.env.DEMO_DIST || 'dist' },
  preview: { host: '127.0.0.1', port: 0, open: false },
})
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  const visit = path => page.goto(server.resolvedUrls.local[0] + '#' + path)
  const directories = { 工具: '?type=工具', 连接器: '/connectors', 能力扩展: '/extensions', 工作台: '/workbenches' }
  const memberExamples = {
    工具: ['工作目录读取', 'v1.1.0'], 连接器: ['企业文档服务', 'v1.4.2'],
    能力扩展: ['知识引擎', 'v1.2.0'], 工作台: ['辅助设计工作台', 'v1.9.0'],
  }
  const assets = { 助理: 'assistants', 模型: 'models', 技能: 'skills', MCP: 'mcp', 知识: 'knowledge' }
  async function allCards(type) {
    const cards = page.locator(`article[data-resource-kind="${type}"]`)
    await cards.first().waitFor()
    const rows = []
    const next = page.locator('.list-pager [aria-label="下一页"]:enabled')
    for (let index = 1; ; index++) {
      rows.push(...await cards.evaluateAll(items => items.map(card => {
        const footer = card.querySelector('.resource-card-elements')
        const label = footer?.getBoundingClientRect()
        const box = card.getBoundingClientRect()
        return {
          name: card.getAttribute('aria-label'), value: footer?.innerText.trim().replace(/\s+/g, ' ') ?? '',
          lowerLeft: label && label.left < box.left + box.width / 2 && label.top > box.top + box.height / 2,
          hasCount: /\d+\s*个(操作|工具)/.test(card.innerText),
          version: !!card.querySelector('.bundle-version-number, .bundle-versions'),
          pending: !!card.querySelector('.assistant-action-upgrade') || card.innerText.includes('待升级'),
          subtitle: !!card.querySelector('.assistant-card-identity small'),
        }
      })))
      if (!await next.count()) break
      await next.click()
      await page.locator(`.list-pager [aria-current="page"][aria-label^="第 ${index + 1} 页"]`).waitFor()
    }
    return rows
  }

  async function versions(type) {
    const rows = await allCards(type)
    for (const row of rows) {
      assert.match(row.value, /^v\d+\.\d+\.\d+$/, row.name)
      assert(row.version && row.lowerLeft && !row.hasCount && !row.pending, row.name)
    }
    const [name, version] = memberExamples[type]
    assert.equal(rows.find(row => row.name === name)?.value, version, name)
    return rows.map(({ name, value }) => ({ name, value }))
  }

  async function checkAssets(type) {
    const rows = await allCards(type)
    for (const row of rows) {
      assert(!row.version && !row.pending, row.name)
      if (type === '模型') assert.match(row.value, /^(对话|视觉|向量|重排序|图片生成|生成|语音|决策)( · .+)*$/, row.name)
      if (type === '知识') assert.match(row.value, /^\d+ 份资料$/, row.name)
      if (type === 'MCP') assert.match(row.value, /^\d+ 个工具$/, row.name)
      if (row.value) assert(row.lowerLeft, row.name)
    }
    return rows.length
  }

  let expectedAssetCount
  for (const width of [1440, 320]) {
    // A fresh document starts every catalog on page one, including those with in-memory paging.
    await page.goto('about:blank')
    await page.setViewportSize({ width, height: 900 })
    const portal = {}
    for (const [type, suffix] of Object.entries(directories)) {
      await visit('/work/resources' + suffix)
      portal[type] = await versions(type)
      if (type === '连接器') {
        await page.locator('article[data-resource-kind="连接器"] .assistant-card-link').first().click()
        await page.getByRole('dialog').getByText('工具列表', { exact: true }).waitFor()
        await page.keyboard.press('Escape')
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
      }
    }
    let assetCount = 0
    for (const type of Object.keys(assets)) {
      await visit(type === '助理' ? '/work/assistants' : '/work/resources?type=' + type)
      assetCount += await checkAssets(type)
    }
    await visit('/admin/members/lin/resources')
    for (const type of [...Object.keys(assets), ...Object.keys(directories)]) {
      await page.locator('.member-resource-nav').getByRole('button', { name: type, exact: true }).click()
      if (type in assets) assetCount += await checkAssets(type)
      else assert.deepEqual(await versions(type), portal[type], type)
    }
    const workbench = page.getByRole('article', { name: '辅助设计工作台', exact: true })
    await workbench.locator('.assistant-card-link').click()
    const drawer = page.getByRole('dialog')
    await drawer.getByText('成员版本').waitFor()
    assert.equal(await drawer.locator('.bundle-version-number').innerText(), 'v1.9.0')
    assert.doesNotMatch(await drawer.innerText(), /v2\.0\.0|授权 v|组织 v/)
    await page.keyboard.press('Escape')
    await drawer.waitFor({ state: 'hidden' })
    console.log('PASS', width, 'px', Object.values(portal).flat().length, '张卡片的版本、连接器工具列表及用户资源一致性')

    for (const [type, path] of Object.entries(assets)) {
      await visit('/admin/' + path)
      assetCount += await checkAssets(type)
    }
    expectedAssetCount ??= assetCount
    assert.equal(assetCount, expectedAssetCount)
    console.log('PASS', width, 'px', assetCount, '张业务资产卡片核对模型能力、资料数、工具数，无版本及待升级')
    let pluginCount = 0
    let upgrades = 0
    for (const [type, path] of Object.entries({ 工具: 'tools', 连接器: 'connectors', 能力扩展: 'extensions', 工作台: 'workbenches' })) {
      await visit('/admin/' + path)
      const plugins = await allCards(type)
      for (const row of plugins) {
        assert(row.version && row.lowerLeft, row.name)
        assert.match(row.value, row.pending ? /^授权 v\d+\.\d+\.\d+ → 组织 v\d+\.\d+\.\d+$/ : /^v\d+\.\d+\.\d+$/, row.name)
        if (type === '连接器') assert(!row.subtitle && !row.hasCount, row.name)
      }
      const pending = plugins.filter(row => row.pending)
      assert(pending.length, type)
      pluginCount += plugins.length
      upgrades += pending.length
    }
    console.log('PASS', width, 'px', pluginCount, '张后台插件卡片，其中', upgrades, '张显示授权和组织版本差异')

    await visit('/admin/connectors')
    const connectors = page.locator('article[data-resource-kind="连接器"]')
    await connectors.first().waitFor()
    assert.equal(await connectors.locator('.assistant-card-identity small, .resource-card-metadata').count(), 0)
    assert.equal(await connectors.filter({ hasText: /\d+ 个操作/ }).count(), 0)
    for (const name of ['工单通知渠道', 'CRM 客户与销售']) {
      const card = connectors.filter({ hasText: name })
      await card.waitFor()
      assert(await card.locator('.assistant-card-description').innerText())
      assert.match(await card.locator('.resource-card-elements').innerText(), /v\d+\.\d+\.\d+/)
      assert.match(await card.locator('.resource-card-authorization-count').innerText(), /已授权 \d+ 人/)
    }
    console.log('PASS', width, 'px 后台连接器隐藏类别和操作数，保留用途、版本及授权人数')

    await visit('/admin/mcp')
    const cards = page.locator('article[data-resource-kind="MCP"]')
    const files = page.getByRole('article', { name: '企业文档 MCP', exact: true })
    await files.waitFor()
    const counts = await cards.locator('.resource-card-footer .resource-card-metadata').allTextContents()
    assert.equal(counts.length, await cards.count())
    assert(counts.every(text => /^\d+ 个工具$/.test(text)))
    assert(counts.includes('0 个工具') && counts.includes('14 个工具'))
    assert.equal(await cards.locator('.bundle-versions, .bundle-version-number, .assistant-action-upgrade').count(), 0)
    assert.equal(await cards.filter({ hasText: '待升级' }).count(), 0)
    assert.equal(await cards.locator('.assistant-card-body').filter({ hasText: /\d+ 个工具/ }).count(), 0)
    assert.equal(await files.locator('.resource-card-metadata').innerText(), '2 个工具')
    const tools = await files.locator('.resource-card-metadata').boundingBox()
    const people = await files.locator('.resource-card-authorization-count').boundingBox()
    assert(tools.x + tools.width < people.x && Math.abs(tools.y - people.y) < 3)
    assert.match(await cards.filter({ hasText: '设备台账检索 MCP' }).innerText(), /已停用/)
    console.log('PASS', width, 'px', counts.length, '张后台 MCP 卡片显示工具数、授权人数及接入状态')
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  const files = page.getByRole('article', { name: '企业文档 MCP', exact: true })
  const button = name => page.getByRole('button', { name, exact: true })
  const edit = async () => {
    await files.hover()
    await button('管理授权：企业文档 MCP').click()
    await button('新增授权').waitFor()
  }
  await edit()
  await button('新增授权').click()
  await page.getByLabel('搜索新增授权用户').fill('周可欣')
  await page.getByLabel('选中 周可欣', { exact: true }).check()
  await button('保存权限').click()
  await files.getByText('已授权 3 人').waitFor()
  await edit()
  await button('撤回 周可欣的授权').click()
  await button('保存权限').click()
  await button('确认撤回并保存').click()
  await files.getByText('已授权 2 人').waitFor()
  await visit('/admin/connectors')
  const connector = page.locator('article[data-resource-kind="连接器"]').filter({ hasText: '企业文档 MCP' })
  await connector.getByText('待升级', { exact: true }).waitFor()
  console.log('PASS 后台 MCP 可直接新增、撤回授权，连接器插件仍独立管理升级')
  assert.equal(await connector.locator('.bundle-versions').innerText(), '授权 v1.4.2 → 组织 v2.0.0')
  await connector.hover()
  await button('升级授权版本：企业文档 MCP').click()
  await button('确认升级').click()
  await connector.getByText('v2.0.0', { exact: true }).waitFor()
  const memberConnector = page.getByRole('article', { name: '企业文档服务', exact: true })
  await visit('/work/resources/connectors')
  assert.equal(await memberConnector.locator('.resource-card-elements').innerText(), 'v2.0.0')
  await visit('/admin/members/lin/resources')
  await page.locator('.member-resource-nav').getByRole('button', { name: '连接器', exact: true }).click()
  assert.equal(await memberConnector.locator('.resource-card-elements').innerText(), 'v2.0.0')
  console.log('PASS 连接器授权升级后，工作门户和后台查看资源同步由 v1.4.2 更新至 v2.0.0')
} finally {
  await browser.close()
  await server.close()
}
