import { capabilityExtensionCatalog } from './assetAccess'
import { assistantExtensionInstances, hasKnowledgeContent } from './assetDetailContent'
import { boundSlotValue, isReference, type AssetBinding, type AssetSlot, type SlotValues } from './businessAssetPackage'
import type { PlatformState } from './stores/platform'
import type { PackageDeployment } from './stores/organizationAdminData'

type Directory = Pick<PlatformState, 'resources' | 'organizationConnections' | 'workbenches' | 'organizationExtensions' | 'clearedExtensionData' | 'directoryResourceStates'>
export function bindingOptions(state: Directory, type: AssetSlot['type'], usable: (id: string) => boolean) {
  const options = (): { id: string; name: string }[] => {
    switch (type) {
      case '现场参数': return []
      case '工作流':
      case '本体': return [...assistantExtensionInstances.values()].filter(item => item.extensionId === (type === '工作流' ? 'workflow' : 'ontology')
        && !state.clearedExtensionData?.includes(item.extensionId) && !state.directoryResourceStates?.[item.id])
      case '工作台': return state.workbenches.filter(item => item.status === 'active')
      case '能力扩展': return [...capabilityExtensionCatalog, ...state.organizationExtensions.filter(item => item.type === '能力扩展' && item.enabled)]
      case '连接器':
      case 'MCP': return state.organizationConnections.filter(item => item.status === '正常' && item.type !== '模型'
        && (type === 'MCP' ? item.type === 'MCP' : item.type !== 'MCP'))
      default: return state.resources.filter(item => item.scope === 'organization' && item.status === '可用'
        && (type === '知识库' ? item.type === '知识' && hasKnowledgeContent(item) : item.type === type))
    }
  }
  return options().filter(item => usable(assistantExtensionInstances.get(item.id)?.extensionId ?? item.id))
    .map(({ id, name }) => ({ id, name }))
}

export type SlotOptions = (type: AssetSlot['type']) => { id: string; name: string }[]
export function slotValue(values: SlotValues, id: string) {
  return Object.hasOwn(values, id) && typeof values[id] === 'string' ? values[id]!.trim() : ''
}
export function validateSlot(slot: AssetSlot, value: string, options: SlotOptions) {
  if (!value) return
  if (slot.type === '现场参数') {
    if (value.length > 200) throw new Error(`「${slot.name}」不能超过 200 个字。`)
  } else if (!options(slot.type).some(item => item.id === value)) {
    throw new Error(`「${slot.name}」的选择已失效，请重新选择或留空。`)
  }
}
export function initialValues(slots: AssetBinding[] = [], resourceIds: string[] = []) {
  return Object.fromEntries(slots.map(slot => [slot.id, boundSlotValue(slot, { resourceIds }) ?? ''])) as SlotValues
}

export function isLiveAssistantResource(type?: string): type is '技能' | '工具' | '连接器' | 'MCP' {
  return type === '技能' || type === '工具' || type === '连接器' || type === 'MCP'
}

export function capabilitySlot(slot: AssetSlot) {
  return isLiveAssistantResource(slot.type)
}

// 助理的资源绑定、引用和开关共用同一份草稿。多个插槽可指向同一实例。
export function updateCapabilitySlots(slots: AssetBinding[], ids: string[], previous: SlotValues, next: SlotValues) {
  const selected = new Set(ids)
  const capabilities = slots.filter(capabilitySlot)
  const targets = new Set(capabilities.map(slot => slotValue(next, slot.id)).filter(Boolean))
  for (const slot of capabilities) {
    const before = slotValue(previous, slot.id)
    if (before && !targets.has(before)) selected.delete(before)
  }
  for (const id of targets) selected.add(id)
  return [...selected]
}

// Only changed bindings are checked here. An unavailable original must not block unrelated edits.
export function editBindings(deployment: PackageDeployment, original: string[], current: string[], values: SlotValues, options: SlotOptions,
  capabilitySlotsSynced = false) {
  const ids = new Set(current)
  const slots: AssetBinding[] = []
  for (const slot of deployment.slots ?? []) {
    const previous = boundSlotValue(slot, { resourceIds: original })
    let next = Object.hasOwn(values, slot.id) ? slotValue(values, slot.id) : previous
    // 资源分区取消引用时清空绑定，保留插槽供后续补齐。
    if (previous && isReference(slot.type) && !current.includes(previous) && next === previous) next = undefined
    if (next && next !== previous) validateSlot(slot, next, options)
    // 开关已同步的草稿允许把替换掉的能力另行开启。
    if (previous && next !== previous && isReference(slot.type) && !(capabilitySlotsSynced && capabilitySlot(slot))) ids.delete(previous)
    slots.push({ ...slot, value: next || undefined })
  }
  // Two slots can share a target, or swap targets in the same save.
  for (const slot of slots) if (slot.value && isReference(slot.type)) ids.add(slot.value)
  return { deployment: { ...deployment, slots }, ids: [...ids] }
}
