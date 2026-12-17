import { validResourceEndpoint } from './resourceGovernance'

export const modelProtocols = {
  'openai-chat': 'OpenAI Chat Completions',
  'openai-responses': 'OpenAI Responses',
  'anthropic-messages': 'Anthropic Messages',
  gemini: 'Gemini API',
} as const

export type ModelProtocol = keyof typeof modelProtocols

export function validModelProtocol(value: string): value is ModelProtocol {
  return Object.hasOwn(modelProtocols, value)
}

export const modelProviders = {
  'openai-compatible': { label: '自定义模型 API', protocol: 'openai-chat', endpoint: '' },
  deepseek: { label: 'DeepSeek', protocol: 'openai-chat', endpoint: 'https://api.deepseek.com' },
  bailian: { label: '阿里云百炼（通义千问）', protocol: 'openai-chat', endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
  moonshot: { label: '月之暗面（Kimi）', protocol: 'openai-chat', endpoint: 'https://api.moonshot.cn/v1' },
  zhipu: { label: '智谱开放平台（GLM）', protocol: 'openai-chat', endpoint: 'https://open.bigmodel.cn/api/paas/v4' },
  volcengine: { label: '火山方舟（豆包）', protocol: 'openai-chat', endpoint: 'https://ark.cn-beijing.volces.com/api/v3' },
  openai: { label: 'OpenAI', protocol: 'openai-responses', endpoint: 'https://api.openai.com/v1' },
  anthropic: { label: 'Anthropic', protocol: 'anthropic-messages', endpoint: 'https://api.anthropic.com' },
  gemini: { label: 'Google Gemini', protocol: 'gemini', endpoint: 'https://generativelanguage.googleapis.com/v1beta' },
} as const satisfies Record<string, { label: string; protocol: ModelProtocol; endpoint: string }>

export type ModelProvider = keyof typeof modelProviders
export type ModelProviderSelection = ModelProvider | ''

export function validModelProvider(value: string): value is ModelProvider {
  return Object.hasOwn(modelProviders, value)
}

export const modelCapabilityLabels = {
  chat: '对话', vision: '视觉', embedding: '向量', rerank: '重排序', image: '图片生成',
  voice: '语音识别', decision: '决策',
} as const

export type ModelCapability = keyof typeof modelCapabilityLabels
export const modelCapabilities = Object.keys(modelCapabilityLabels) as ModelCapability[]
export const modelCapabilitiesRequiredMessage = '请至少选择一项模型能力。'

export function modelIdentifierIssue(value: string) {
  const identifier = value.trim()
  if (!identifier) return '请填写模型 ID。'
  return /^[!-~]+$/.test(identifier) ? '' : '请按服务商提供的英文标识填写模型 ID，可含数字和符号。'
}

export function validModelCapabilities(values: readonly ModelCapability[]) {
  return values.length > 0 && new Set(values).size === values.length
    && values.every(value => Object.hasOwn(modelCapabilityLabels, value))
}

export function modelConnectionIssue(endpoint: string, protocol: ModelProtocol, hasCredential: boolean) {
  if (!validResourceEndpoint(endpoint.trim())) return '请输入完整的 HTTP 或 HTTPS API 地址。'
  if (!validModelProtocol(protocol)) return '请选择 API 协议。'
  if (!hasCredential) return '请先填写 API Key 或配置连接凭据。'
  return ''
}

export const modelCategories = {
  chat: { label: modelCapabilityLabels.chat, directGrant: true, usage: '可在会话中选择。' },
  embedding: { label: modelCapabilityLabels.embedding, directGrant: false, usage: '供知识引擎建立索引和检索。' },
  rerank: { label: modelCapabilityLabels.rerank, directGrant: false, usage: '供知识检索对候选结果重新排序。' },
  voice: { label: modelCapabilityLabels.voice, directGrant: true, usage: '将语音转写为文字。' },
  decision: { label: modelCapabilityLabels.decision, directGrant: false, usage: '供业务流程进行分类、评分等判断。' },
} as const

export type ModelCategory = keyof typeof modelCategories
export type ModelCategoryFilter = ModelCategory | 'all'
type CategorizedModel = { modelCategory?: ModelCategory }

export const modelCategoryOptions = Object.entries(modelCategories).map(([value, category]) => ({
  ...category, value: value as ModelCategory,
}))

export function validModelCategory(value: unknown): value is ModelCategory {
  return typeof value === 'string' && Object.hasOwn(modelCategories, value)
}

export function modelCategoryOf(item: CategorizedModel): ModelCategory {
  return item.modelCategory ?? 'chat'
}

export function defaultModelCapabilities(category: ModelCategory): ModelCapability[] {
  return [category]
}

export function isConversationModel(item: CategorizedModel & { type: string; modelCapabilities?: readonly ModelCapability[] }) {
  return item.type === '模型' && modelCategoryOf(item) === 'chat' && (item.modelCapabilities?.includes('chat') ?? true)
}

export function isPortalModel(item: CategorizedModel & { scope?: 'personal' | 'shared' | 'organization' }) {
  // 个人接入支持全部分类，企业模型按是否可直接授权给成员区分。
  return item.scope === 'personal' || item.scope === 'shared' || modelCategories[modelCategoryOf(item)].directGrant
}

export function modelMatchesCategory(item: CategorizedModel, category: ModelCategoryFilter) {
  return category === 'all' || modelCategoryOf(item) === category
}

export function portalModelCategoryFilter(value: unknown): ModelCategoryFilter {
  if (value === 'all') return value
  return validModelCategory(value) ? value : 'chat'
}

