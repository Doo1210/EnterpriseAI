import { pluginMenuNames } from './extensionCatalog'

export type GrantSubject = 'everyone' | 'department' | 'member' | 'group'
export type ManagedResourcePermission = 'use' | 'copy' | 'edit'
export type MemberGrantScope = Extract<GrantSubject, 'department' | 'group'>

export const managedPermissionLabels: Record<ManagedResourcePermission, string> = {
  use: '可使用',
  copy: '可复制',
  edit: '可编辑',
}

type GrantResourceKind = 'assistant' | 'skill' | 'knowledge' | 'connector' | 'model' | 'tool' | 'extension' | 'workbench' | 'instance'

export function managedGrantLevels(kind?: GrantResourceKind): readonly ManagedResourcePermission[] {
  if (kind === 'knowledge') return ['use', 'edit']
  return kind === 'skill' ? ['use', 'copy'] : ['use']
}

export function grantSummaryLabels(kind: GrantResourceKind, rights: {
  hasUsePermission: boolean; hasCopyPermission?: boolean; canEdit?: boolean
}) {
  const granted = { use: rights.hasUsePermission, copy: rights.hasCopyPermission, edit: rights.canEdit }
  return managedGrantLevels(kind).filter(level => granted[level]).map(level => managedPermissionLabels[level])
}

export function effectivePermissionLabels({ hasUsePermission, hasCopyPermission, canEdit }: {
  hasUsePermission: boolean; hasCopyPermission: boolean; canEdit: boolean
}) {
  return [hasUsePermission && managedPermissionLabels.use, hasCopyPermission && managedPermissionLabels.copy, canEdit && managedPermissionLabels.edit]
    .filter((label): label is string => !!label)
}

export function formatEffectivePermissions(labels: readonly string[]) {
  return labels.length ? `可${labels.map(label => label.replace(/^可/, '')).join('/')}` : ''
}

export function formatGrantMemberDetail(member: { id: string; loginName?: string; department: string }) {
  return [member.loginName ?? member.id, member.department].filter(Boolean).join(' · ')
}

export function managedPermissionLevel(permissions: readonly ManagedResourcePermission[]) {
  return (['edit', 'copy', 'use'] as const).find(level => permissions.includes(level))
}

export interface MemberGrantPolicy {
  permissions: ManagedResourcePermission[]
  members?: { id: string; permissions: ManagedResourcePermission[] }[]
}

export interface ResourceGrant {
  sourceAssistantIds?: string[]
  // 按人保存分组选取结果，保留来源以便停用或删除分组时分别处理。
  sourceGroupIds?: string[]
  subject: GrantSubject
  id: string
  permission: ManagedResourcePermission
  quota?: number
  period?: 'month' | 'day'
  departmentPolicy?: MemberGrantPolicy
  groupPolicy?: MemberGrantPolicy
  everyonePolicy?: MemberGrantPolicy
}

export function isMemberGrantScope(subject: GrantSubject): subject is MemberGrantScope {
  return subject === 'department' || subject === 'group'
}

export function memberGrantPolicy(grant?: ResourceGrant) {
  return grant?.subject === 'group' ? grant.groupPolicy : grant?.subject === 'everyone' ? grant.everyonePolicy : grant?.departmentPolicy
}

export function grantPolicyField(grant: ResourceGrant) {
  return grant.subject === 'group' ? 'groupPolicy' : grant.subject === 'everyone' ? 'everyonePolicy' : 'departmentPolicy'
}

export function memberGrantPermissions(grant: ResourceGrant, memberId?: string): ManagedResourcePermission[] {
  const policy = memberGrantPolicy(grant)
  const level = managedPermissionLevel(policy?.members?.find(member => member.id === memberId)?.permissions ?? policy?.permissions ?? [grant.permission])
  return level ? [level] : []
}

export interface ResourceGovernanceFields {
  packageKey?: string
  grants?: ResourceGrant[]
  defaultAccess?: boolean
  risk?: '常规' | '高敏'
}

export const resourceModules = {
  'admin-workbenches': '工作台',
  'admin-connectors': pluginMenuNames.连接器,
  'admin-assistants': '助理',
  'admin-skills': '技能',
  'admin-models': '模型',
  'admin-tools': pluginMenuNames.工具,
} as const

export type ResourceModule = keyof typeof resourceModules

interface PackageEntry {
  key: string
  type: '助理' | '技能'
  name: string
  description: string
  instructions: string
  resourceIds: string[]
  skillFiles?: { name: string; content: string }[]
  skillMetadata?: Record<string, unknown>
}

export function readResourcePackage(json: string): PackageEntry[] {
  const manifest: unknown = JSON.parse(json)
  const resources = typeof manifest === 'object' && manifest !== null && 'resources' in manifest ? manifest.resources : undefined
  if (!Array.isArray(resources) || !resources.length || resources.length > 100) {
    throw new Error('资源包须包含 1–100 个助理或技能。')
  }
  const keys = new Set<string>()
  return resources.map((entry: Record<string, unknown>) => {
    if (!entry || typeof entry !== 'object' || typeof entry.key !== 'string' || !/^[a-zA-Z0-9_.-]{1,100}$/.test(entry.key)
      || !['助理', '技能'].includes(String(entry.type)) || typeof entry.name !== 'string' || !entry.name.trim()
      || entry.name.length > 60 || (entry.description !== undefined && typeof entry.description !== 'string')
      || (entry.instructions !== undefined && typeof entry.instructions !== 'string')
      || (entry.resourceIds !== undefined && (!Array.isArray(entry.resourceIds) || entry.resourceIds.some(id => typeof id !== 'string')))) {
      throw new Error('有资源字段缺失或格式错误，请核对资源包示例。')
    }
    if (keys.has(entry.key)) throw new Error('资源包中存在重复标识。')
    keys.add(entry.key)
    if (entry.type === '技能' && entry.skillFiles !== undefined && (!Array.isArray(entry.skillFiles)
      || entry.skillFiles.some(file => !file || typeof file.name !== 'string' || !file.name.trim() || typeof file.content !== 'string')
      || new Set(entry.skillFiles.map(file => file.name)).size !== entry.skillFiles.length)) {
      throw new Error('技能附带文件须包含唯一文件名和文本内容；本原型不执行脚本。')
    }
    const extra = Object.fromEntries(Object.entries(entry).filter(([key]) => !['key', 'type', 'name', 'description', 'instructions', 'resourceIds', 'skillFiles'].includes(key)))
    return {
      key: entry.key, type: entry.type as PackageEntry['type'], name: entry.name.trim(),
      description: typeof entry.description === 'string' ? entry.description.trim() : '',
      instructions: typeof entry.instructions === 'string' ? entry.instructions : '',
      resourceIds: Array.isArray(entry.resourceIds) ? [...new Set(entry.resourceIds as string[])] : [],
      ...(entry.type === '技能' ? {
        ...(entry.skillFiles !== undefined ? { skillFiles: entry.skillFiles as { name: string; content: string }[] } : {}),
        ...(Object.keys(extra).length ? { skillMetadata: extra } : {}),
      } : {}),
    }
  })
}

export function validResourceEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash
  } catch {
    return false
  }
}
