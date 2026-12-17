import {
  modelCategoryOf, modelProviders, type ModelCategory, type ModelProtocol, type ModelProvider, type ModelCapability,
} from './modelConfiguration'
import { validResourceEndpoint } from './resourceGovernance'
import type { AdminConnection } from './stores/organizationAdminData'
import type { Resource } from './stores/platform'

export const modes = [
  { value: 'preset', label: '第三方模型供应商' },
  { value: 'custom', label: '自定义模型 API' },
] as const
export type AccessMode = typeof modes[number]['value']
// 已存密钥只显示固定占位，不反映真实长度，也不参与表单提交。
export const savedKeyMask = '*'.repeat(16)

export interface ModelConnection {
  provider: ModelProvider
  protocol: ModelProtocol
  url: string
  hasKey: boolean
}
export interface ModelEntry extends ModelConnection {
  uid?: string | number
  group: ModelCategory
  id: string
  name: string
  checked: boolean
}

// 门户和用户管理均在校验可见范围后提取展示字段，不传递密钥或凭据引用。
export type ReadonlyModelConfig = Pick<ModelEntry, 'provider' | 'protocol' | 'url' | 'group' | 'id' | 'name'>

export function modelConfigForDisplay(model: Resource, connection?: AdminConnection): ReadonlyModelConfig {
  const endpoint = (model.scope === 'organization' ? connection?.endpoint : model.personalEndpoint) ?? ''
  return {
    id: model.modelIdentifier ?? '', name: model.name, group: modelCategoryOf(model),
    provider: connection?.modelProvider ?? model.modelProvider ?? 'openai-compatible',
    protocol: connection?.modelProtocol ?? model.modelProtocol ?? 'openai-chat',
    url: validResourceEndpoint(endpoint) ? endpoint : '',
  }
}

export const providers = (Object.keys(modelProviders) as ModelProvider[]).filter(key => key !== 'openai-compatible')

export function connection(mode: AccessMode, provider: ModelProvider = 'bailian'): ModelConnection {
  if (mode === 'custom') return { provider: 'openai-compatible', protocol: 'openai-chat', url: '', hasKey: false }
  const preset = modelProviders[provider]
  return { provider, protocol: preset.protocol, url: preset.endpoint, hasKey: false }
}

// 只有预置样例带有额外的能力信息。未知模型仅按分类登记。
export function accessCapabilities(item: ModelEntry): ModelCapability[] {
  if (item.group === 'chat' && item.checked && item.provider === 'bailian' && ['qwen-vl-plus', 'qwen-vl-max'].includes(item.id)) {
    return ['chat', 'vision']
  }
  return [item.group]
}
