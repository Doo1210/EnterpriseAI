import type { Assistant, Resource } from '@/stores/platform'
import type { capabilityExtensionDirectories } from '@/assetAccess'

type BindingType = Resource['type'] | (typeof capabilityExtensionDirectories)[number]['directoryName']

export interface SkillContextSnapshot {
  id: string
  instructions: string
  dependencyIds: string[]
  skillSlug?: string
  skillFiles?: Resource['skillFiles']
  skillMetadata?: Resource['skillMetadata']
}

export interface AssistantRuntimeConfiguration extends Pick<Assistant, 'instructions' | 'resourceIds' | 'modelSelection' | 'modelId'> {
  snapshotVersion?: 1
  capturedAt?: string
  source?: 'first-send' | 'legacy-recovery'
  assistantName?: string
  modelScope?: Resource['scope']
  modelOwnerId?: string
  skills?: Record<string, SkillContextSnapshot>
  bindingTypes?: Record<string, BindingType>
}

export interface RuntimeBinding {
  id: string
  type?: BindingType
  name?: string
  status: '可用' | '未授权' | '停用' | '未连接' | '已删除'
  reason: string
  canUse: boolean
}

export interface ResourceAssignmentOptions {
  expectedGrants?: string
  editors?: { memberIds: string[]; expectedMemberIds: string[] }
}

// A reproducible prototype context marker, not a security hash.
export function contextMarker(value: unknown) {
  const text = JSON.stringify(value)
  let hash = 2166136261
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619)
  return (hash >>> 0).toString(16).padStart(8, '0')
}
