import type { AdminCapability, AdminConnection } from '@/stores/organizationAdmin'
import { resourceTypes } from '@/resourceNavigation'
import { isContentResource } from '@/resourceAvailability'
import { resourceCardStatus } from '@/resourceCard'
import type { Resource } from '@/stores/platform'
import { resourceModules } from '@/resourceGovernance'

export const adminScenarioRunsVisible = false
export const adminRunsVisible = false

export const adminConnectorLabels = { 业务系统: '业务系统', '业务 API': 'API', MCP: '公共 MCP', 企业消息: '消息渠道' } as const

export const adminEnabledStatusOptions = [
  { value: '', label: '全部' },
  { value: '已启用', label: '已启用' },
  { value: '已停用', label: '已停用' },
] as const

export function adminEnabledStatus(enabled: boolean) {
  return enabled ? '已启用' : '已停用'
}

export function adminCardStatus(status?: string, pendingUpgrades = 0) {
  if (status === '停用' || status === '已停用') return '已停用'
  return pendingUpgrades > 0 ? '待升级' : resourceCardStatus(status)
}

interface AdminCatalog {
  title: string
  types: readonly AdminCapability['type'][]
}

export function adminModelStatus(status: Resource['status'], connection?: AdminConnection) {
  return status === '可用' && connection && connection.status !== '正常' ? '未连接' : status
}

export const adminCatalogs = {
  'admin-workbenches': {
    title: '工作台',
    types: ['工作台'],
  },
  'admin-assistants': {
    title: '助理',
    types: ['组织助理'],
  },
  'admin-skills': { title: '技能', types: ['技能'] },
  'admin-models': { title: '模型', types: ['模型'] },
  'admin-tools': { title: resourceModules['admin-tools'], types: ['工具'] },
  'admin-employees': {
    title: 'AI 员工',
    types: ['AI 员工'],
  },
  'admin-resources': {
    title: '组织资源',
    types: resourceTypes,
  },
  'admin-knowledge': {
    title: '知识',
    types: ['知识'],
  },
} satisfies Record<string, AdminCatalog>

export type AdminCatalogName = keyof typeof adminCatalogs

export function catalogForType(type: unknown): AdminCatalogName {
  if (type === '工作台') return 'admin-workbenches'
  if (type === '技能') return 'admin-skills'
  if (type === '知识') return 'admin-knowledge'
  if (type === '模型') return 'admin-models'
  if (type === '工具') return 'admin-tools'
  if (type === '组织助理') return 'admin-assistants'
  if (type === 'AI 员工' || type === '数字员工') return 'admin-employees'
  return 'admin-resources'
}

export function adminCapabilityLink(item: Pick<AdminCapability, 'type' | 'id'>) {
  return { name: catalogForType(item.type), params: { id: item.id } }
}

export function adminConnectionLocation(connection: Pick<AdminConnection, 'type' | 'id'>) {
  return connection.type === '模型'
    ? { name: 'admin-models', params: { id: '' }, query: { modelConnection: connection.id } }
    : { name: 'admin-connectors', params: { id: connection.id } }
}

export function resourceLifecycle(item: Pick<AdminCapability, 'type' | 'enabled' | 'version' | 'availableVersions'>) {
  if (item.type === '组织助理' || isContentResource(item.type)) return item.enabled ? undefined : '已停用'
  if (!item.availableVersions.length) return '待发布'
  if (item.enabled) return '已启用'
  return item.version ? '已停用' : '待启用'
}
