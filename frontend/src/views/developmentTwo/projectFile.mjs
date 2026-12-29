import { clone, create, order, abilityKinds, editorDefaults } from './project.mjs'
import { blankObject, mounts, operators } from './objects.mjs'

// 只传递项目配置，不导出会话、页面状态、账号信息或运行记录。
export function documentFor(session, version) {
  const { name, description, template } = session.project
  return clone({
    format: 'development-two-2', name, description, template,
    items: version?.items ?? session.pool.value,
    refs: version?.refs ?? session.links,
  })
}

export function downloadProject(session, version) {
  const data = documentFor(session, version)
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type:'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = data.name + (version ? '-v' + version.record : '') + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const invalid = message => { throw new Error(message) }
const text = (value, max) => typeof value === 'string' && value.trim() && value.length <= max
export function parseProject(raw) {
  let data
  try { data = JSON.parse(raw) } catch { invalid('JSON 格式有误，请重新选择文件。') }
  if (!['development-two-1','development-two-2'].includes(data?.format) || !['blank','assistant','plugin','process'].includes(data.template)
      || !text(data.name, 24) || typeof data.description !== 'string' || data.description.length > 240
      || !Array.isArray(data.items) || !data.refs || typeof data.refs !== 'object') {
    invalid('请选择从「开发 2」导出的项目或版本 JSON 文件。')
  }
  const process = data.template === 'process'
  const ids = new Map()
  const names = new Set()
  const items = data.items.map(item => {
    if (!order.includes(item?.kind) || !text(item.id, 80) || !text(item.name, 32) || ids.has(item.id)
        || names.has(item.name.trim()) || (item.kind === 'plugin' && !Object.hasOwn(mounts, item.type))) {
      invalid('项目存在无效或重复的对象，请检查对象类型、标识和名称。')
    }
    const { kind, id, name, type } = item
    const result = (process ? create : blankObject)(kind, id, name.trim(), kind === 'plugin' ? type : undefined)
    for (const key of Object.keys(result)) {
      if (!Object.hasOwn(item, key) && Object.hasOwn(editorDefaults(kind), key)) continue
      if (Array.isArray(result[key])) {
        if (!Array.isArray(item[key]) || item[key].some(id => typeof id !== 'string' || !id.trim())) invalid('「' + name + '」的资源列表格式错误。')
        result[key] = [...new Set(item[key])]
        continue
      }
      if (key === 'limit' && (item.limit == null || item.limit === '')) result.limit = null
      else if (typeof item[key] !== typeof result[key]) invalid('「' + name + '」的字段 ' + key + ' 格式错误。')
      else if (key !== 'name') result[key] = item[key]
    }
    if (kind === 'assistant' && data.format === 'development-two-1') {
      // 旧项目每类只保存一个 ID。送审模板用场景槽位和助理开关分别表示对象和启用状态。
      for (const type of abilityKinds) {
        if (Object.hasOwn(item,type+'Ids')) continue
        const oldId = process ? data.refs[type] : item[type+'Id']
        result[type+'Ids'] = oldId && item[type+'On'] !== false ? [oldId] : []
      }
    }
    if (kind === 'tool' && !['any','string','number'].includes(result.inputType)) invalid('未知的输入类型。')
    if (kind === 'flow' && !Object.hasOwn(operators, result.operator)) invalid('未知的比较方式。')
    if (kind === 'tool' && !process && !['length', 'double', 'echo'].includes(result.operation)) invalid('未知的工具处理方式。')
    if (kind === 'plugin' && !process && !mounts[type].includes(result.mount)) invalid('未知的插件挂载位置。')
    ids.set(id, kind)
    names.add(result.name)
    return result
  })
  const refs = {}
  for (const kind of order) {
    if (process) {
      const id = data.refs[kind]
      if (ids.get(id) !== kind) invalid('工艺卡送审项目的联调对象不完整。')
      refs[kind] = id
    }
    for (const item of items) {
      const targets = item[kind+'Ids'] ?? (item[kind+'Id'] ? [item[kind+'Id']] : [])
      if (targets.some(id=>ids.get(id)!==kind)) invalid('「' + item.name + '」引用的对象不存在或类型错误。')
    }
  }
  return { name:data.name.trim(), description:data.description, template:data.template, items, refs }
}
