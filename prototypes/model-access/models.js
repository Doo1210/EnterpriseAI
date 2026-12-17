import { modelCategories, modelCapabilityLabels } from '@/modelConfiguration'
import { accessCapabilities, connection } from '@/modelAccess'

export const sectors = [
  { value: 'office', label: '工作门户' }, { value: 'org', label: '管理后台' },
  { value: 'review', label: '用户管理' },
]
export const scopes = [
  { value: 'all', label: '全部' }, { value: 'own', label: '我的' }, { value: 'shared', label: '共享' },
]
export const recipients = ['林知远', '周可欣', '宋予安']
export const grantable = item => modelCategories[item.group].directGrant
export const exampleRows = [
  { id: 'qwen-plus', name: '通用对话' },
  { id: 'qwen-vl-plus', name: '图文问答' },
  { id: 'qwen-max', name: '' },
]
export const capabilities = item => item.checked
  ? accessCapabilities(item).map(value => modelCapabilityLabels[value]).join(' · ') : ''

export function initialModels() {
  return [
    ['企业通用助手', 'enterprise-chat', 'chat', 'deepseek', 3],
    ['图文理解', 'office-vision', 'chat', 'bailian', 2],
    ['长文档分析', 'doc-long', 'chat', 'moonshot', 3],
    ['代码审查', 'code-review', 'chat', 'zhipu', 1],
    ['知识检索向量', 'embedding-v3', 'embedding', 'bailian', 0],
    ['图文重排', 'vl-rerank', 'rerank', 'bailian', 0],
    ['会议录音转写', 'meeting-asr', 'voice', 'bailian', 2],
    ['工单分类', 'ticket-classifier', 'decision', 'bailian', 0],
    ['企业制度问答', 'policy-chat', 'chat', 'deepseek', 0],
    ['表格分析', 'sheet-analysis', 'chat', 'bailian', 2],
    ['工单摘要', 'service-chat', 'chat', 'moonshot', 1],
    ['技术手册问答', 'manual-chat', 'chat', 'zhipu', 0],
    ['我的办公模型', 'personal-office', 'chat', 'deepseek', -1],
    ['个人翻译', 'personal-translate', 'chat', 'bailian', -1],
  ].map(([name, id, group, provider, count], index) => ({
    uid: index + 1, name, id, group, ...connection('preset', provider),
    hasKey: true, checked: true, org: count >= 0, members: recipients.slice(0, Math.max(0, count)),
  }))
}
