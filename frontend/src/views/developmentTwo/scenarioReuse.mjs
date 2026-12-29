import { sections, types } from './project.mjs'

const compact = text => text.normalize('NFKC').replace(/[\s「」“”"'【】]/g,'').toLowerCase()
const kinds = ['skill','tool','flow']
function expressions(resource) {
  const name = compact(resource.name)
  const phrases = [name]
  // 只接受完整名称或明确的动宾变体。「审批」「检索」等单个词不能证明可替代。
  const action = name.match(/^(.{2,})(检查|核对|复核|审核|审查|检索|查询|提取|校验|分析|汇总|生成|识别)$/)
  if (action) phrases.push(action[2] + action[1])
  if (resource.kind==='flow' && name.endsWith('流程') && name.length>=6) phrases.push(name.slice(0,-2))
  return phrases.filter(p => p.length >= 3)
}

// 对场景中直接点名的能力和拆解出的待建对象做同一轮匹配。不可用资源不参与消歧或提示。
export function planReuse(text, catalog, notes) {
  const input = compact(text)
  const names = new Map()
  const choices = new Map()
  const eligible = catalog.filter(o=>o.available && !o.reason && kinds.includes(o.kind) && o.name)
  for (const resource of eligible) {
    const key = resource.kind + ':' + resource.id
    for (const phrase of expressions(resource)) {
      const name = resource.kind + ':' + phrase
      if (!names.has(name)) names.set(name, new Map())
      names.get(name).set(key,resource)
    }
  }
  const ambiguous = new Set()
  function match(kind, phrase, reason) {
    const group = names.get(kind+':'+phrase)
    if (!group) return
    if (group.size!==1) {
      ambiguous.add(phrase)
      return
    }
    const [[key,resource]] = group
    if (!choices.has(key)) choices.set(key, {id:resource.id, kind, match:reason})
    return resource
  }
  const occupied = []
  function explicitlyNew(phrase) {
    const i = input.indexOf(phrase)
    return i>=0 && /(新建|重新开发|不复用)(?:一个)?(?:技能|工具|工作流)?$/.test(input.slice(0,i))
  }
  // 较长的完整名称优先，避免一个操作同时选中多个互相包含的名称。
  const phrases = [...names.keys()].map(key => {
    const split = key.indexOf(':')
    return { kind:key.slice(0,split), phrase:key.slice(split+1) }
  }).sort((a,b)=>b.phrase.length-a.phrase.length)
  for (const {kind,phrase} of phrases) {
    const i = input.indexOf(phrase)
    if (i<0 || occupied.some(([a,b]) => i>=a && i+phrase.length<=b)) continue
    const prefix = input.slice(0,i)
    if (explicitlyNew(phrase)) continue
    const typed = prefix.match(/(技能|工具|工作流)$/)?.[1]
    if (typed && typed!==types[kind]) continue
    // 同名跨类型且描述未指定类型时，保留到对象拆解阶段按明确类型判断。
    if (!typed && kinds.some(k=>k!==kind && names.has(k+':'+phrase))) {
      ambiguous.add(phrase)
      continue
    }
    match(kind, phrase, '场景匹配')
    occupied.push([i,i+phrase.length])
  }
  const direct = [...choices.values()]
  function fillGaps(paths, rule) {
    for (const path of paths) {
      for (const kind of kinds) {
        if (!path[kind]) continue
        const phrase = compact(path[kind].name)
        if (explicitlyNew(phrase)) continue
        if (kind==='skill' && !path.flow && direct.some(o=>o.kind!=='skill' && names.get(o.kind+':'+phrase)?.has(o.kind+':'+o.id))) {
          delete path.skill
          continue
        }
        // 库内工作流不暴露可编辑的规则。不能仅凭同名就覆盖用户明确指定的阈值。
        if (kind==='flow' && rule && names.has(kind+':'+phrase)) {
          for (const key of names.get(kind+':'+phrase).keys()) choices.delete(key)
          notes.push('无法核对同名工作流的判断规则，已按要求在项目内生成独立流程。')
          continue
        }
        const resource=match(kind,phrase,'对象匹配')
        if (resource) {
          if (kind==='tool') path.libraryToolId=resource.id
          delete path[kind]
          if (kind==='tool' && path.flow) notes.push('复用工具仅校验引用。工作流暂时直接读取测试输入，接入后需核对字段映射。')
        }
      }
    }
    for (const phrase of ambiguous) notes.push('「'+phrase+'」有多个可用候选，请在助理配置中核对选择。')
    return [...choices.values()]
  }
  return { direct, fillGaps }
}

// 引用始终回查助理配置和实时权限。默认开启的全部内置工具不等于本次方案所需的工具。
export function planResources(plan, assistant, lookup) {
  if (!plan || !assistant || !lookup) return []
  const current = lookup(assistant)
  const rows = []
  const present = new Set()
  function include(resource, match) {
    const key = 'library:'+resource.kind+':'+resource.id
    if (present.has(key)) return
    present.add(key)
    rows.push({ ...resource, key, match, section:sections[resource.kind], library:true })
  }
  for (const ref of plan.reused || []) {
    const resource = current.find(o=>o.kind===ref.kind && o.id===ref.id)
    if (resource) include({...resource,localId:ref.localId},ref.match)
    else if (ref.kind==='tool' || assistant.resourceIds.includes(ref.id)) {
      const off = [assistant.disabledCapabilityIds,assistant.disabledBuiltinToolIds,assistant.disabledExtensionToolIds]
        .some(ids=>ids?.includes(ref.id))
      include({ ...ref, name:'原'+types[ref.kind]+'引用', available:false, reason:off?'已在助理配置中关闭':'当前不可用，请核对权限和开启状态' },ref.match)
    }
  }
  for (const resource of current) {
    if (resource.kind!=='tool' && assistant.resourceIds.includes(resource.id)) include(resource,'手动添加')
  }
  return rows
}

export function planSample(sample, resources) {
  const names = resources.filter(o=>o.available && o.match!=='手动添加').map(o=>'「'+o.name+'」')
  if (!names.length) return sample
  return '请使用资源库中的' + names.join('、') + (sample ? '，' + sample.replace(/^请/,'') : '')
}
