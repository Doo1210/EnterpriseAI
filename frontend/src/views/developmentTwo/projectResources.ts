import { computed } from 'vue'
import { mcpDirectoryExtension } from '@/assetAccess'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore, type Assistant } from '@/stores/platform'
import { memberTools, toolSection } from '@/toolCatalog'

export interface ProjectResource {
  id: string
  kind: 'skill' | 'flow' | 'tool'
  name: string
  group: string
  source?: string
  switchField?: string
  available: boolean
  reason?: string
  description?: string
}

type ProjectAssistant = Pick<Assistant, 'id' | 'name' | 'resourceIds' | 'disabledCapabilityIds'
  | 'disabledBuiltinToolIds' | 'disabledExtensionToolIds'> & { text: string }

// 只返回资源库引用和已开启工具的检查结果。项目对象另行解析，不把目录或凭据写进草稿。
export function useProjectResources() {
  const platform = usePlatformStore()
  const access = useAssetAccessStore()
  const tools = computed(() => memberTools(platform.assistantBindableResources,
    access.extensionCatalogFor(platform.currentUser.id).filter(item => !item.disabled)))
  // 原件删除后仍能把失效项定位回原分类。这里只保留类型，不能沿用上次有权查看的名称。
  const knownKinds = new Map<string, ProjectResource['kind']>()

  function resolve(item: ProjectAssistant): ProjectResource[] {
    const userId = platform.currentUser.id
    const assistant: Assistant = { id: item.id, scope: 'personal', userId, name: item.name,
      description: '', instructions: item.text, resourceIds: item.resourceIds }
    const disabled = new Set(item.disabledCapabilityIds)
    const disabledBuiltin = new Set(item.disabledBuiltinToolIds)
    const disabledExtension = new Set(item.disabledExtensionToolIds)
    const rows = new Map<string, ProjectResource>()
    const bound = new Set(item.resourceIds.map(platform.canonicalBindingId))
    let mcpReady = false
    let readableLibrary = false
    let editableLibrary = false

    // 与个人助理一致，实例授权与资源扩展的个人开关分别核对。
    for (const id of bound) {
      const binding = platform.runtimeBinding(id, userId, undefined, assistant)
      const extension = platform.assistantBindingExtension(id)
      if (extension === mcpDirectoryExtension.id) {
        mcpReady ||= binding.canUse && access.canOpenExtension(extension)
        continue
      }
      if (binding.type === '知识') {
        readableLibrary ||= binding.canUse
        editableLibrary ||= !!binding.name && binding.status !== '停用' && platform.resourceAccess(id, userId).canEdit
        continue
      }
      const kind = binding.type === '技能' ? 'skill' : binding.type === '工作流' || extension === 'workflow'
        ? 'flow' : binding.type === '工具' ? 'tool' : knownKinds.get(id)
      if (!kind) continue
      knownKinds.set(id, kind)
      if (kind === 'tool' && (disabled.has(id) || platform.resources.some(r => r.id === id && r.builtInTool))) continue
      const reason = binding.reason || (kind === 'flow' && !access.canOpenExtension('workflow')
        ? '工作流扩展未开启或当前不可用。' : undefined)
      const resource = binding.name && kind === 'skill' ? platform.assistantBindableResources.find(r => r.id === id) : undefined
      const workflow = binding.name && kind === 'flow' ? platform.extensionInstances.get(id) : undefined
      rows.set(id, {
        id, kind, name: binding.name ?? (binding.status === '已删除' ? '失效的资源引用' : '未获授权的资源'),
        description: resource?.description || workflow?.description,
        source: resource ? (resource.scope === 'organization' ? '企业授权' : resource.ownerId === userId ? '我的技能' : '成员共享')
          : workflow ? '企业授权' : undefined,
        group: kind === 'skill' ? '资源库技能' : kind === 'flow' ? '资源库工作流' : '独立工具',
        available: binding.canUse && !reason, reason,
      })
    }

    // 默认工具不会逐项写入 resourceIds，按资源库同一目录顺序和三种粒度恢复助理开关。
    for (const tool of tools.value) {
      const { id, name, description } = tool
      let reason: string | undefined
      if ('purpose' in tool) {
        if (disabledBuiltin.has(id)) continue
        if (tool.condition === '需 MCP 服务') {
          if (!mcpReady) reason = '当前助理未引用可用的 MCP 服务。'
        } else if (tool.condition) reason = '当前仅检查配置，实际挂载还需满足「' + tool.condition + '」。'
      } else if (tool.extension) {
        if (disabledExtension.has(id)) continue
        if (!tool.extension.entryEnabled) reason = '所属扩展未开启。'
        else if (tool.extension.category.kind === '工作台') reason = '工作台专属工具仅挂载到绑定业务对象的工作台会话。'
        else if (tool.extension.id === 'knowledge' && tool.toolIdentifier !== 'list_knowledge_bases') {
          if (tool.toolIdentifier?.startsWith('import_')) {
            if (!editableLibrary) reason = '该操作需要助理引用有编辑权的知识库。'
          } else if (!readableLibrary) reason = '当前助理未引用可检索的知识库。'
        }
      } else {
        if (disabled.has(id) || (tool.status !== '可用' && !bound.has(id))) continue
        const binding = platform.runtimeBinding(id, userId, undefined, assistant)
        if (!binding.name) continue
        reason = binding.reason || (!binding.canUse ? '工具当前不可用。' : undefined)
      }
      const section = toolSection(tool)
      const group = tool.builtInTool ? '内置工具 · ' + section.title : section.title
      const switchField = 'purpose' in tool ? 'disabledBuiltinToolIds' : tool.extension ? 'disabledExtensionToolIds' : 'disabledCapabilityIds'
      rows.set(id, { id, name, description, kind: 'tool', group, switchField, available: !reason, reason })
    }
    return [...rows.values()]
  }

  // 在生成前按新助理的权限和默认开关筛选。候选清单不会写入助理或随项目导出。
  const catalog = computed(() => {
    const skills = platform.assistantBindableResources.filter(r => r.type === '技能').map(r => r.id)
    const flows = access.canOpenExtension('workflow') ? [...platform.extensionInstances.values()]
      .filter(r => r.extensionId === 'workflow').map(r => r.id) : []
    return resolve({
      id:'scenario-preview', name:'', text:'', resourceIds:[...skills, ...flows],
      disabledCapabilityIds:[], disabledBuiltinToolIds:[], disabledExtensionToolIds:[],
    }).filter(r => r.available)
  })
  return { resolve, catalog }
}
