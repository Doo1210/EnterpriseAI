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
    工具: ['检索知识库', 'v1.2.0'], 连接器: ['企业文档服务', 'v1.4.2'],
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
          builtin: card.hasAttribute('data-builtin'),
          accessOrActions: !!card.querySelector('.assistant-card-footer, button, input, a'),
          opensDialog: !!card.querySelector('button.assistant-card-link[aria-haspopup="dialog"]'),
          opensConnector: !!card.querySelector('a.assistant-card-link[href*="/work/resources/connectors/"]'),
          logo: card.querySelector('.resource-card-icon img')?.getAttribute('src'),
          description: card.querySelector('.assistant-card-description')?.innerText,
          lowerLeft: label && label.left < box.left + box.width / 2 && label.top > box.top + box.height / 2,
          hasCount: /\d+\s*个(操作|工具)/.test(card.innerText),
          version: !!card.querySelector('.bundle-version-number, .bundle-versions'),
          pending: !!card.querySelector('.assistant-action-upgrade') || card.innerText.includes('待升级'),
          subtitle: !!card.querySelector('.assistant-card-identity > :not(.assistant-card-title-row)'),
        }
      })))
      if (!await next.count()) break
      await next.click()
      await page.locator(`.list-pager [aria-current="page"][aria-label^="第 ${index + 1} 页"]`).waitFor()
    }
    if (type === '连接器') {
      assert(rows.every(row => !row.subtitle), '连接器名称下不显示类别或认证方式')
      assert.deepEqual(rows.map(row => row.name), ['飞书', '企业微信', '钉钉', '腾讯会议', 'Notion', '腾讯文档', 'Linear',
        '工时填报', 'ERP 采购与库存', 'QMS 质量管理', '企业文档服务', '项目日历'])
      assert.equal(rows.find(row => row.name === '飞书')?.logo, '/connector-icons/feishu.svg')
      assert.equal(rows.filter(row => row.logo).length, 7)
    }
    if (type === '工具') {
      const builtins = rows.filter(row => row.builtin)
      assert.equal(builtins.length, 42)
      for (const row of builtins) assert(!row.version && !row.pending && !row.value && !row.accessOrActions, row.name)
    }
    return rows
  }

  async function versions(type) {
    const rows = await allCards(type)
    if (type === '连接器') {
      const portal = page.url().includes('/work/resources/connectors')
      for (const row of rows) {
        assert(!row.opensDialog, row.name)
        assert.equal(row.opensConnector, portal, row.name)
      }
    }
    for (const row of rows) {
      if (row.builtin) continue
      assert.match(row.value, /^v\d+\.\d+\.\d+$/, row.name)
      assert(row.version && row.lowerLeft && !row.hasCount && !row.pending, row.name)
    }
    const [name, version] = memberExamples[type]
    assert.equal(rows.find(row => row.name === name)?.value, version, name)
    return rows.map(({ name, value, logo, description }) => ({ name, value, logo, description: type === '连接器' ? description : undefined }))
  }

  async function checkStaticCard(type, { actions = false } = {}) {
    const cards = page.locator(`article[data-resource-kind="${type}"]`)
    const card = cards.first()
    await card.waitFor()
    const catalogUrl = page.url()
    assert.equal(await cards.locator('.assistant-card-link, a.card-field, button.card-field').count(), 0, type)
    const fields = ['.assistant-title', '.assistant-card-description']
    if (type === '工具') fields.push('.tool-identifier')
    if (type === '连接器') fields.push('.resource-card-icon')
    else if (!actions && type !== '工具') fields.push('.assistant-card-identity small:first-of-type')
    if (!actions && !await card.getAttribute('data-builtin')) fields.push('.assistant-card-footer')
    for (const field of fields) {
      await card.locator(field).click()
      assert.equal(page.url(), catalogUrl, type + field)
      assert.equal(await page.locator('[role="dialog"]:visible, .el-drawer:visible, dialog[open]').count(), 0, type + field)
    }
    if (!actions) return
    await card.locator('.assistant-more').click()
    const remove = page.getByRole('menuitem', { name: '删除', exact: true })
    await remove.waitFor()
    await card.locator('.assistant-more').click()
    await remove.waitFor({ state: 'hidden' })
    const editable = cards.filter({ has: page.locator('button[aria-label^="管理授权："]') }).first()
    await editable.hover()
    await editable.getByRole('button', { name: /^管理授权：/ }).click()
    await page.getByRole('button', { name: '新增授权' }).waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    assert.equal(page.url(), catalogUrl)
  }

  async function checkAssets(type) {
    const rows = await allCards(type)
    if (type === '模型') {
      const card = page.locator('.model-card').first()
      const title = card.locator('.card-title-text')
      const titleColor = () => title.evaluate(el => getComputedStyle(el).color)
      await page.mouse.move(1, 1)
      const original = await titleColor()
      await card.hover({ position: { x: 10, y: 10 } })
      assert.equal(await titleColor(), original, '悬停卡片时模型名称保持原色')
      await title.hover()
      assert.equal(await titleColor(), original, '悬停名称时模型名称保持原色')
      if (process.env.QA_DIR && page.url().includes('/work/resources')) {
        await page.screenshot({ path: `${process.env.QA_DIR}/model-card-hover-${page.viewportSize().width}.png`, animations: 'disabled' })
      }
      await page.mouse.move(1, 1)
    }
    for (const row of rows) {
      assert(!row.version && !row.pending, row.name)
      if (type === '模型') assert.match(row.value, /^(对话|视觉|向量|重排序|图片生成|语音识别|决策)( · .+)*$/, row.name)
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
      if (type === '工具') await checkStaticCard(type)
    }
    let assetCount = 0
    for (const type of Object.keys(assets)) {
      await visit(type === '助理' ? '/work/assistants' : '/work/resources?type=' + type)
      assetCount += await checkAssets(type)
    }
    await visit('/admin/members/lin/resources')
    for (const type of [...Object.keys(assets), ...Object.keys(directories)]) {
      const category = type === '能力扩展' || type === '工作台' ? '扩展' : type
      await page.locator('.member-resource-nav').getByRole('button', { name: category, exact: true }).click()
      const details = page.locator('#member-resource-catalog .resource-card-footer-details')
      await details.first().waitFor()
      assert.doesNotMatch((await details.allTextContents()).join('\n'), /直接分配|全员授权|平台默认|默认全员|(?:部门|分组|角色)\s*·/, type)
      assert(await details.evaluateAll(rows => rows.every(row => row.scrollWidth <= row.clientWidth + 1)), type)
      if (type === 'MCP' || type === '知识') {
        assert(await details.locator('.resource-card-metadata').evaluateAll(labels => labels.every(label =>
          label.offsetHeight <= parseFloat(getComputedStyle(label).lineHeight) + 1)), type)
      }
      if (process.env.QA_DIR) await page.screenshot({ path: `${process.env.QA_DIR}/member-${type}-${width}.png`, animations: 'disabled' })
      if (type === '技能' || type === 'MCP') {
        const card = page.locator(`article[data-resource-kind="${type}"]`).first()
        await card.hover()
        const grant = await card.locator('.assistant-action-primary').boundingBox()
        const view = await card.locator('.assistant-action-secondary').boundingBox()
        assert(grant.x + grant.width <= view.x && grant.y === view.y && view.x + view.width <= width, type)
      }
      if (type in assets) assetCount += await checkAssets(type)
      else {
        assert.deepEqual(await versions(type), portal[type], type)
        await checkStaticCard(type)
      }
    }
    await visit('/admin/members/song/resources')
    await page.locator('.member-resource-nav').getByRole('button', { name: '模型', exact: true }).click()
    const models = page.locator('#member-resource-catalog .model-card')
    await models.first().waitFor()
    const totalModels = await models.count()
    const ownedModels = await models.locator('.resource-card-owned').count()
    assert(ownedModels > 0 && ownedModels < totalModels)
    assert.doesNotMatch((await models.allInnerTexts()).join('\n'), /直接分配|部门 · |市场与客户中心/)
    if (process.env.QA_DIR) await page.screenshot({ path: `${process.env.QA_DIR}/member-song-models-${width}.png`, animations: 'disabled' })
    await page.getByRole('radio', { name: '自有' }).check()
    assert.equal(await models.count(), ownedModels)
    await page.getByRole('radio', { name: '已获授权' }).check()
    assert.equal(await models.count(), totalModels - ownedModels)
    assert.equal(await models.getByText('可使用', { exact: true }).count(), totalModels - ownedModels)
    console.log('PASS', width, 'px 宋予安的模型按自有和已获授权筛选，保留有效权限')

    await visit('/admin/members/sample-user-design-1/resources')
    await page.locator('.member-resource-nav').getByRole('button', { name: '技能', exact: true }).click()
    await page.getByLabel('搜索技能').fill('交付材料核查')
    const shared = page.getByRole('article', { name: '交付材料核查（授权演示）', exact: true })
    assert.doesNotMatch(await shared.innerText(), /部门 · |分组 · |设计评审组/)
    assert.equal(await shared.locator('.resource-card-permissions').innerText(), '可使用/复制')
    assert(await shared.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    if (process.env.QA_DIR) await page.screenshot({ path: `${process.env.QA_DIR}/member-sources-${width}.png`, animations: 'disabled' })
    console.log('PASS', width, 'px 各类卡片不显示授权途径，同一技能仅显示合并后的有效权限')
    console.log('PASS', width, 'px', Object.values(portal).flat().length, '张卡片版本一致，门户连接器独立详情，用户资源仅展示摘要')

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
      if (type === '工具') await page.getByRole('radio', { name: '独立工具', exact: true }).check()
      if (type === '工具' || type === '连接器') await checkStaticCard(type, { actions: true })
      if (type === '工具') await page.getByRole('radio', { name: '全部', exact: true }).check()
      const plugins = (await allCards(type)).filter(row => !row.builtin)
      if (type === '连接器') {
        const identity = ({ name, logo, description }) => ({ name, logo, description })
        assert.deepEqual(plugins.map(identity), portal[type].map(identity))
        assert.equal(await page.locator('.admin-list-count').innerText(), '12 项连接器')
        if (process.env.QA_DIR) await page.screenshot({ path: `${process.env.QA_DIR}/admin-connectors-${width}.png`, animations: 'disabled' })
      }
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
    assert.equal(await connectors.filter({ hasText: '工单通知渠道' }).count(), 0)
    for (const name of ['飞书', 'ERP 采购与库存']) {
      const card = connectors.filter({ hasText: name })
      await card.waitFor()
      assert(await card.locator('.assistant-card-description').innerText())
      assert.match(await card.locator('.resource-card-elements').innerText(), /v\d+\.\d+\.\d+/)
      assert.match(await card.locator('.resource-card-authorization-count').innerText(), /已授权 \d+ 人/)
    }
    console.log('PASS', width, 'px 后台连接器隐藏类别和操作数，保留用途、版本及授权人数')
    await visit('/admin/connectors/connection-demo-ticket-alerts?q=' + encodeURIComponent('工单通知渠道（演示）'))
    await connectors.filter({ hasText: '工单通知渠道' }).waitFor()
    assert.equal(await connectors.count(), 1)
    await visit('/admin/connectors')
    await page.getByRole('article', { name: '飞书', exact: true }).waitFor()
    assert.equal(await connectors.count(), 12)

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
  const connector = page.getByRole('article', { name: '企业文档服务', exact: true })
  await connector.getByText('待升级', { exact: true }).waitFor()
  console.log('PASS 后台 MCP 可直接新增、撤回授权，连接器插件仍独立管理升级')
  assert.equal(await connector.locator('.bundle-versions').innerText(), '授权 v1.4.2 → 组织 v2.0.0')
  await connector.hover()
  await button('升级授权版本：企业文档服务').click()
  await button('确认升级').click()
  await connector.getByText('v2.0.0', { exact: true }).waitFor()
  const memberConnector = page.getByRole('article', { name: '企业文档服务', exact: true })
  // 遍历卡片后目录会记住末页，按名称查找升级后的同一实例。
  await visit('/work/resources/connectors?q=' + encodeURIComponent('企业文档服务'))
  assert.equal(await memberConnector.locator('.resource-card-elements').innerText(), 'v2.0.0')
  await visit('/admin/members/lin/resources')
  await page.locator('.member-resource-nav').getByRole('button', { name: '连接器', exact: true }).click()
  await page.getByLabel('搜索连接器', { exact: true }).fill('企业文档服务')
  assert.equal(await memberConnector.locator('.resource-card-elements').innerText(), 'v2.0.0')
  console.log('PASS 连接器授权升级后，工作门户和后台查看资源同步由 v1.4.2 更新至 v2.0.0')
} finally {
  await browser.close()
  await server.close()
}
