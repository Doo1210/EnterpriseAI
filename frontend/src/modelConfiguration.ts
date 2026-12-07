export const modelProtocols = {
  'openai-chat': 'OpenAI Chat Completions',
  'openai-responses': 'OpenAI Responses',
  'anthropic-messages': 'Anthropic Messages',
} as const

export type ModelProtocol = keyof typeof modelProtocols

export function validModelProtocol(value: string): value is ModelProtocol {
  return Object.hasOwn(modelProtocols, value)
}
export const modelCategories = {
  chat: { label: '对话模型', portal: true, usage: '可在助理配置和会话中选择。' },
  embedding: { label: '向量模型', portal: false, usage: '供知识引擎建立索引和检索。' },
  generation: { label: '生成模型', portal: true, usage: '随图片、视频等生成任务提供。' },
  voice: { label: '语音模型', portal: true, usage: '随语音转写、语音合成等功能提供。' },
  decision: { label: '决策模型', portal: false, usage: '供业务流程进行分类、评分等判断。' },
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

export function isConversationModel(item: CategorizedModel & { type: string }) {
  return item.type === '模型' && modelCategoryOf(item) === 'chat'
}

export function isPortalModel(item: CategorizedModel) {
  return modelCategories[modelCategoryOf(item)].portal
}

export function modelMatchesCategory(item: CategorizedModel, category: ModelCategoryFilter) {
  return category === 'all' || modelCategoryOf(item) === category
}

export function portalModelCategoryFilter(value: unknown): ModelCategoryFilter {
  if (value === 'all') return value
  return validModelCategory(value) && modelCategories[value].portal ? value : 'chat'
}

