import { hasKnowledgeContent } from './assetDetailContent'
import { boundSlotValue } from './businessAssetPackage'
import type { Assistant, Resource } from './stores/platform'
import { managedPermissionLabels } from './resourceGovernance'
import { pluginPackageFeatureTypes, type AdminPlugin } from './stores/organizationAdminData'

export interface ResourceCardGrant {
  authorizationLabel: string
  permissions: string[]
}

export interface ResourceCardInfo {
  sourceLabel?: string
  grant?: ResourceCardGrant
  authorizedCount?: number
  metadata?: string
  currentVersion?: string
  bundle?: Pick<AdminPlugin, 'version' | 'authorizedVersion'>
}

export const organizationUseGrant: ResourceCardGrant = {
  authorizationLabel: '企业组织 授权',
  permissions: [managedPermissionLabels.use],
}

export function portalAuthorizedCount(count = 0) {
  return count > 0 ? count : undefined
}

const hiddenCardStatuses = new Set([
  '正常', '可用', '已启用', '默认启用', '已开启', '已获得', '已添加',
])

export function resourceCardStatus(status?: string) {
  if (!status || hiddenCardStatuses.has(status)) return undefined
  return status === '停用' ? '已停用' : status
}

// Use the saved bindings, including later removals, for both the directory and the import receipt.
export function resourceBindingState(item: Assistant | Resource) {
  const assistant = 'resourceIds' in item
  const resourceIds = assistant ? item.resourceIds : item.dependencyIds ?? []
  const pending = (item.deployment?.slots ?? [])
    .filter(slot => !boundSlotValue(slot, { resourceIds }))
    .map(slot => slot.name + (slot.type === '现场参数' ? '未填写' : '未绑定'))
  const suspended = assistant ? item.suspended : item.status === '停用'
  const current = suspended ? '已停用' : pending.length ? '待配置' : undefined
  return { current, pending }
}

export function libraryCardStatus(resource: Resource) {
  if (resource.status === '停用') return '已停用'
  if (resource.type === '知识') return hasKnowledgeContent(resource) ? undefined : '暂无资料'
  if (resource.type === '技能') return resourceBindingState(resource).current
  // 依赖未就绪也会投影为「未连接」，这时只显示实际原因。
  if (resource.status === '未连接' && resource.unavailableReason) return undefined
  return resourceCardStatus(resource.status)
}

export function isPluginType(kind?: string) {
  return pluginPackageFeatureTypes.some(type => type === kind)
}

export function resourceCardVersion(item: { type: string; version?: string }) {
  return isPluginType(item.type) ? item.version : undefined
}

export type ResourceCardKind = '助理' | '模型' | '技能' | 'MCP' | '知识' | '工具' | '连接器' | '能力扩展' | '会话扩展' | '工作台' | '可调用服务'
