import { computed } from 'vue'
import { load } from 'js-yaml'
import { dshTools } from '@/dshTools'
import { extensionTools, toolSection } from '@/toolCatalog'
import { toolIdentifier, toolPresentation } from '@/toolPresentation'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'
import type { CapabilityCard } from '@/components/AssistantCapabilitySettings.vue'
import type { ProjectFiles } from '@/pluginProjects'

export const referenceKinds = ['技能', 'MCP'] as const
export type ReferenceKind = typeof referenceKinds[number]
export const capabilityKinds = [...referenceKinds, '工具'] as const
export type CapabilityKind = typeof capabilityKinds[number]
export type StudioResources = Record<CapabilityKind, string[]>
export const presetInstructions = '你是我的插件开发搭档。优先理解项目结构、已有实现和开发规范，给出可审查的修改。\n\n修改前说明影响范围，复用已有组件和工具。完成后检查构建与测试结果，说明尚未验证的部分。'

export function studioResources(preset = false): StudioResources {
  return { 技能: [], MCP: [], 工具: preset ? dshTools.map(t => t.id) : [] }
}

export function directorySkills(source: ProjectFiles) {
  return Object.entries(source).flatMap(([path, text]) => {
    if (!/^\.(?:dsh|agents)\/skills\/(?:[^/]+\/SKILL|[^/]+)\.md$/.test(path)) return []
    const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
    if (!header) return []
    try {
      const data = load(header[1]) as { name?: unknown; description?: unknown }
      return typeof data?.name === 'string' && typeof data.description === 'string'
        ? [{ path, name: data.name, description: data.description }] : []
    } catch { return [] }
  })
}

// 与「我的助理」共用当前成员的可绑定目录，项目仅保存资源 ID。
export function useStudioCatalog() {
  const platform = usePlatformStore()
  const access = useAssetAccessStore()
  const references = computed(() => platform.assistantBindableResources.flatMap(item => {
    const kind = item.connectorType === 'MCP' ? 'MCP' : item.type
    if (kind !== '技能' && kind !== 'MCP') return []
    if (!access.libraryMenu.some(entry => entry.type === kind)) return []
    const owned = item.ownerId === platform.currentUser.id
    const owner = platform.users.find(user => user.id === item.ownerId)
    const source = owned ? '我的' : item.scope === 'organization' ? '企业授权' : (owner?.name ?? '成员') + ' 授权'
    return [{ id: item.id, kind, name: item.name, description: item.description, source, owned, reason: resourceUnavailableReason(item) }]
  }))
  const tools = computed<CapabilityCard[]>(() => {
    const extensions = access.extensionCatalogFor(platform.currentUser.id).filter(item => !item.disabled)
    const independent = platform.assistantBindableResources.filter(item => item.type === '工具' && !item.builtInTool)
    return [
      ...[...extensionTools(extensions), ...independent].map(item => ({
        id: item.id, name: item.name, description: item.description, group: toolSection(item),
        identifier: toolIdentifier(item), icon: toolPresentation(item).icon, bound: false, reason: resourceUnavailableReason(item),
      })),
      ...dshTools.map(item => ({ id: item.id, name: item.name, description: item.description, group: toolSection(item),
        identifier: item.toolIdentifier, condition: item.condition, bound: false })),
    ]
  })
  function summarize(preset: StudioResources, project: StudioResources, source: ProjectFiles, instructions: string) {
    const names = (kind: CapabilityKind) => {
      const selected = new Set([...preset[kind], ...project[kind]])
      const entries = kind === '工具' ? tools.value : references.value.filter(r => r.kind === kind)
      return entries.filter(item => !item.reason && selected.has(item.id)).map(item => item.name)
    }
    const skills = [...names('技能'), ...directorySkills(source).map(s => s.name)]
    const services = names('MCP')
    return [instructions.trim() ? '全局配置 · 开发规则' : '',
      source['AGENTS.md']?.trim() ? '项目规则 · AGENTS.md' : '',
      skills.length ? '技能 · ' + skills.join('、') : '',
      services.length ? 'MCP · ' + services.join('、') : '',
      '已开启工具 · ' + names('工具').length + ' 项'].filter(Boolean)
  }
  return { references, tools, summarize }
}
