import { demoStorage } from '@/demoStorage'
import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import {
  groups, packageItems, readBusinessAssetPackage, resourceTypes,
  type AssetGroup, type AssetSlot, type BusinessAssetImport, type BusinessAssetPackage,
} from '@/businessAssetPackage'
import { bindingOptions, slotValue, validateSlot } from '@/assetSlots'
import { pluginRequirementIssues } from '@/adminDependencies'
import { connectionTargetIssue } from '@/mcpConnection'
import { libraryCardStatus, resourceBindingState } from '@/resourceCard'
import { adminCardStatus, adminModelStatus } from '@/adminCatalogs'
import { capabilityConnectionId } from './organizationAdminData'
import { buildAssetImport, groupedSlots, type AssetImportSource } from './businessAssetPlan'
import { makeId, nowIso, usePlatformStore } from './platform'

export { executionSteps } from './businessAssetPlan'

export type ImportTask = AssetImportSource & {
  actorId: string
  at: string
  status: '待确认' | '导入中' | '导入失败'
  step: 0 | 1 | 2
  progress: number
  error?: string
}
const taskKey = 'ai-worker-business-import-tasks-v1'
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
function restoredTasks(): ImportTask[] {
  try {
    const parsed: ImportTask[] = JSON.parse(demoStorage.get(taskKey) || '[]')
    return parsed.flatMap(task => {
      try {
        if (!task.id || !task.actorId || !task.values || !task.reuse || !['待确认', '导入中', '导入失败'].includes(task.status)) return []
        return [{ ...task, pack: readBusinessAssetPackage(JSON.stringify(task.pack)) }]
      }
      catch { return [] }
    })
  } catch { return [] }
}

export const useBusinessAssetImportsStore = defineStore('business-asset-imports', () => {
  const platform = usePlatformStore()
  const tasks = ref(restoredTasks().filter(task => !platform.businessAssetImports.some(item => item.id === task.id)))
  const storageError = ref(false)
  const mine = computed(() => tasks.value.filter(task => task.actorId === platform.currentUser.id))
  watch(tasks, value => {
    try {
      demoStorage.set(taskKey, JSON.stringify(value))
      storageError.value = false
    } catch { storageError.value = true }
  }, { deep: true })

  function assertAdmin(task?: ImportTask) {
    if (platform.currentUser.role !== 'admin' || platform.currentUser.status === 'disabled'
      || (task && task.actorId !== platform.currentUser.id)) throw new Error('当前账号无权导入资产。')
  }
  function priorImport(pack: BusinessAssetPackage) {
    return platform.businessAssetImports.find(item => item.packageId === pack.id)
  }
  function packageIssue(pack: BusinessAssetPackage) {
    const prior = priorImport(pack)
    if (prior && prior.version !== pack.version) return '已导入其他版本。暂不支持整包覆盖升级。'
    if (prior) {
      try {
        if (JSON.stringify(readBusinessAssetPackage(prior.manifest)) === JSON.stringify(pack)) return ''
      } catch { /* The receipt is still available for inspection. */ }
      return '同一标识和版本已有不同内容，请核对原始交付文件。'
    }
    if (pack.mcps.some(item => platform.organizationConnections.some(connection => connection.type !== 'MCP' && sameName(item.name, connection.name)))) {
      return 'MCP 与其他类型的组织接入重名，请调整名称后再导入。'
    }
    const items = packageItems(pack)
    return items.some((item, i) => items.slice(0, i).some(other => other.group === item.group && sameName(other.name, item.name)))
      ? '包内存在同类型重名资源，请修改清单后重试。' : ''
  }
  function prepare(input: BusinessAssetPackage, source: string) {
    assertAdmin()
    const pack = readBusinessAssetPackage(JSON.stringify(input))
    const issue = packageIssue(pack)
    if (issue) throw new Error(issue)
    const prior = priorImport(pack)
    if (prior) return prior.id
    const existing = mine.value.find(task => task.pack.id === pack.id)
    if (existing) {
      if (JSON.stringify(pack) !== JSON.stringify(existing.pack)) throw new Error('已有同标识的导入任务，请先处理该任务。')
      return existing.id
    }
    const id = makeId('asset-import')
    tasks.value.unshift({ id, pack, at: nowIso(), actorId: platform.currentUser.id, actor: platform.currentUser.name,
      status: '待确认', source, step: 0, progress: 0, values: {}, reuse: {} })
    return id
  }
  function discard(id: string) {
    const task = mine.value.find(item => item.id === id)
    if (!task || task.status === '导入中') return
    assertAdmin(task)
    tasks.value = tasks.value.filter(item => item.id !== id)
  }
  function catalog(group: AssetGroup) {
    if (group === 'agents') return platform.assistants.filter(item => item.scope === 'organization')
    if (group === 'mcps') return platform.organizationConnections.filter(item => item.type === 'MCP')
    return platform.resources.filter(item => item.scope === 'organization'
      && item.type === (group === 'knowledge' ? '知识' : resourceTypes[group]))
  }
  function conflicts(task: ImportTask) {
    return packageItems(task.pack).flatMap(item => {
      const matches = catalog(item.group).filter(other => sameName(other.name, item.name))
      if (!matches.length) return []
      return [{ ...item, matches, chosen: matches.find(other => task.reuse[item.key] === other.id) }]
    })
  }
  const slotOptions = (type: AssetSlot['type']) => bindingOptions(platform, type, id => !platform.organizationResourceIssues(id).length)
  function validate(task: ImportTask) {
    assertAdmin(task)
    const issue = packageIssue(task.pack)
    if (issue) throw new Error(issue)
    if (priorImport(task.pack)) throw new Error('该资产包已导入，请查看已有记录。')
    const issues = conflicts(task)
    if (issues.some(item => !item.chosen)) throw new Error('请先处理同名资源。')
    if (Object.keys(task.reuse).some(key => task.reuse[key] && !issues.some(item => item.key === key))) {
      throw new Error('原复用对象已变更，请返回预检并重新确认。')
    }
    for (const slot of groupedSlots(task)) validateSlot(slot, slotValue(task.values, slot.id), slotOptions)
  }

  // Each stage builds an in-memory plan. Only the final stage changes the organization.
  function* execute(task: ImportTask) {
    validate(task)
    const { receipt, resources, assistants, connections, changes } = yield* buildAssetImport(task, { makeId, nowIso, slotOptions })
    validate(task)
    if (!platform.commitImportedResources(assistants, resources, changes, { connections, receipt })) throw new Error('保存失败，原数据已保留。请检查浏览器存储空间后重试。')
    return receipt
  }

  const running = new Set<string>()
  async function submit(id: string) {
    const task = mine.value.find(item => item.id === id)
    if (!task || running.has(id)) return
    assertAdmin(task)
    running.add(id)
    const resumeFrom = task.status === '导入中' ? task.progress : 0
    task.status = '导入中'
    task.step = 2
    task.error = ''
    task.progress = 0
    try {
      const plan = execute(task)
      for (;;) {
        // Allow the browser prototype to render independent stages while the dialog is hidden.
        if (task.progress >= resumeFrom) await new Promise(resolve => setTimeout(resolve, 550))
        assertAdmin(task)
        const result = plan.next()
        task.progress++
        if (result.done) {
          tasks.value = tasks.value.filter(item => item.id !== id)
          return result.value
        }
      }
    } catch (error) {
      task.status = '导入失败'
      task.error = error instanceof Error ? error.message : '导入失败，请重新确认。'
    } finally { running.delete(id) }
  }
  function resume() {
    if (platform.currentUser.role !== 'admin') return
    for (const task of mine.value) if (task.status === '导入中') void submit(task.id)
  }
  watch(() => platform.currentUser.id, resume, { immediate: true })

  function summary(receipt: BusinessAssetImport) {
    const entries = [
      ...groups.flatMap(group => (receipt[group] ?? []).map(row => ({ ...row, type: resourceTypes[group], group }))),
      ...receipt.tools.map(row => ({ ...row, type: '工具', group: 'tools' } as const)),
      ...receipt.connectors.map(row => ({ ...row, type: '连接器', group: 'connectors' } as const)),
    ]
    const assets = entries.map(entry => {
      const item = entry.group === 'agents' ? platform.assistants.find(agent => agent.id === entry.id)
        : ['mcps', 'connectors'].includes(entry.group) ? platform.organizationConnections.find(c => c.id === entry.id)
          : platform.resources.find(r => r.id === entry.id)
      const name = item?.name ?? entry.name
      let current: string | undefined
      const pending: string[] = []
      if (!item) current = '已删除'
      else if ('resourceIds' in item || item.type === '技能') {
        const bindings = resourceBindingState(item)
        current = bindings.current
        pending.push(...bindings.pending)
      } else if (item.type === '知识') {
        current = libraryCardStatus(item)
      } else if ('endpoint' in item) {
        const bundle = platform.sourceBundleFor(item.id)
        const upgrades = bundle ? platform.bundleAuthorization(item.id, bundle).pendingMemberIds.length : 0
        current = adminCardStatus(item.status, upgrades)
        if (item.type === 'MCP' && connectionTargetIssue(item.endpoint, item.mcpConfig)) {
          pending.push(item.mcpConfig?.transport === 'stdio' ? '启动程序未填写' : item.endpoint ? '服务地址无效' : '服务地址未填写')
        }
      } else if (item.type === '模型') {
        const id = capabilityConnectionId(item)
        const connection = platform.organizationConnections.find(row => row.id === id)
        current = adminCardStatus(adminModelStatus(item.status, connection))
        if (item.deployment?.kind === 'asset' && !connection) pending.push('模型服务未接入')
      } else {
        current = adminCardStatus(item.status)
        if (item.businessApiOperation && !item.connectionId) pending.push('业务 API 连接器未绑定')
      }
      return { ...entry, current, pending, name, original: entry.name, deleted: !item }
    })
    return { receipt, assets, pending: assets.filter(item => item.pending.length).length }
  }
  return { mine, prepare, discard, submit, slotOptions, groupedSlots, conflicts, packageIssue, storageError,
    pluginIssues: (pack: BusinessAssetPackage) => pluginRequirementIssues(pack.dependencies ?? [], platform.organizationPlugins), summary }
})
