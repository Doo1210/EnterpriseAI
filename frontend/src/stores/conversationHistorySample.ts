import type { Conversation, Message, PlatformState } from './platform'

const sampleVersion = 2
const reviewDirectory = { folderId: 'folder-review' }
const serviceReviewDirectory = { folderId: 'folder-history-service-review' }
const sharedDeliveryDirectory = { spaceId: 'demo-customer-delivery', folderId: 'materials' }
const sharedDrawingDirectory = { spaceId: 'ET-052', folderId: 'files' }

type Turn = readonly [Message['role'], string]
type ConversationExample = Partial<Pick<Conversation, 'userId' | 'assistantId' | 'assistantLabel' | 'archived' | 'directory' | 'directoryLabel'>> & {
  id: string
  title: string
  dateTime: string
  turns: readonly [Turn, ...Turn[]]
}

const examples: ConversationExample[] = [
  {
    id: 'check-approval', title: '批量复核交付附件', dateTime: '12T11:30:00',
    turns: [['user', '请核对签字页和附件版本。'], ['assistant', '是否允许两名子助理分别复核签字页和附件索引？本次仅演示复核流程，不修改文件。']],
  },
  {
    id: 'check-scope', title: '整理本周项目进展', dateTime: '12T10:00:00',
    turns: [['user', '帮我梳理这周的项目进展。'], ['assistant', '周报面向交付团队还是管理层？请补充汇报对象和本周的重点。']],
  },
  {
    id: 'review-current', title: '交付复核', dateTime: '07T09:15:00',
    assistantId: 'assistant-review', directory: reviewDirectory,
    turns: [
      ['user', '先找蓝鹭校准的旧记录，再按规范完成设计资料的交付复核。'],
      ['assistant', '找到了蓝鹭校准第一轮，结论是量具编号齐全，签字页需要复核。'],
      ['user', '补一条蓝鹭校准第二轮的结论，核对签字人与记录日期。'],
      ['assistant', '第二轮已登记签字人和日期，待补留档位置。'],
      ['user', '最后把需交接的材料整理成三条。'],
      ['assistant', '请交接第一轮记录、第二轮签字页和留档位置。'],
    ],
  },
  {
    id: 'review-drawing', title: '图纸版本对照', dateTime: '06T14:20:00',
    assistantId: 'assistant-review', directory: reviewDirectory,
    turns: [['user', '列一下两个版本的改动。'], ['assistant', '图层标识已统一，旧版的三处引线需要补注。']],
  },
  {
    id: 'review-checklist', title: '确认验收检查清单', dateTime: '05T11:20:00',
    assistantId: 'assistant-review', directory: reviewDirectory,
    turns: [['user', '复核清单的缺项。'], ['assistant', '缺材料签字页和现场照片。']],
  },
  {
    id: 'review-handover', title: '整理变更交接记录', dateTime: '04T16:00:00',
    assistantId: 'assistant-review', directory: reviewDirectory,
    turns: [['user', '提取还没有责任人的事项。'], ['assistant', '图层备注和清单编号尚未分配。']],
  },
  {
    id: 'review-attachments', title: '复核附件索引', dateTime: '03T14:00:00',
    directory: reviewDirectory,
    turns: [['user', '检查附件名称是否能对应交付记录。'], ['assistant', '两份附件需补版本后缀。']],
  },
  {
    id: 'review-materials', title: '材料表差异核对', dateTime: '02T10:00:00',
    directory: reviewDirectory,
    turns: [['user', '找出材料表中新增的项目。'], ['assistant', '新增两种端子和一项标识牌。']],
  },
  {
    id: 'review-owners', title: '补齐评审负责人', dateTime: '01T15:00:00',
    directory: reviewDirectory,
    turns: [['user', '检查是否有遗漏的责任分工。'], ['assistant', '材料替代项需要确认复核人。']],
  },
  {
    id: 'review-archived', title: '交付复核', dateTime: '03T14:00:00', archived: true,
    assistantId: 'assistant-review', directory: reviewDirectory,
    turns: [['user', '回看已完成的交付批次。'], ['assistant', '琥珀签收已完成，签字页随旧项目留档。']],
  },
  {
    id: 'service-current', title: '交付复核', dateTime: '07T08:40:00',
    assistantId: 'assistant-customer-writing', directory: serviceReviewDirectory,
    turns: [['user', '整理售后移交前还需确认的内容。'], ['assistant', '请核对设备序列号、到场时间和客户联系人。']],
  },
  {
    id: 'service-archived', title: '客户问题阶段汇总', dateTime: '01T09:45:00', archived: true,
    assistantId: 'assistant-customer-writing', directory: serviceReviewDirectory,
    turns: [['user', '总结已关闭的三条服务记录。'], ['assistant', '蓝鹭校准的客户答复和另外两条记录已收齐。']],
  },
  {
    id: 'archive-only-group', title: '回查例会决议', dateTime: '01T16:30:00', archived: true,
    directory: { folderId: 'folder-meetings' },
    turns: [['user', '对一下例会的交付时间。'], ['assistant', '例会将首批材料确认安排在本周五。']],
  },
  {
    id: 'shared-delivery', title: '补齐交接材料', dateTime: '06T15:05:00',
    assistantId: 'assistant-customer-writing', directory: sharedDeliveryDirectory,
    turns: [['user', '看看还缺哪些交接材料。'], ['assistant', '现场照片待归入交付准备目录。']],
  },
  {
    id: 'shared-drawing', title: '南区图纸评审意见', dateTime: '07T10:00:00',
    assistantId: 'assistant-org-et-design', directory: sharedDrawingDirectory,
    turns: [['user', '整理 ET-052 的审查意见。'], ['assistant', '三处端子编号待核对，可先登记到本轮意见。']],
  },
  {
    id: 'release-summary', title: '发布准备纪要', dateTime: '06T10:15:00',
    assistantId: 'assistant-report',
    turns: [['user', '帮我整理发布准备情况。'], ['assistant', '本轮发布标记为 Release-R7，仍需确认验收时间。']],
  },
  {
    id: 'release-questions', title: '发布前待答事项与技术、交付及客户支持团队的分工核对', dateTime: '06T10:15:00',
    assistantId: 'assistant-report',
    turns: [['user', '根据会上讨论整理待答问题。'], ['assistant', '请技术负责人核对升级窗口，交付负责人确认培训安排。']],
  },
  {
    id: 'unavailable-directory', title: '旧版客户资料交接', dateTime: '04T10:10:00',
    directory: { spaceId: 'retired-customer-delivery' },
    turns: [['user', '记录旧空间的交接结论。'], ['assistant', '本批材料已核对，接手人确认收到版本说明。']],
  },
  {
    id: 'named-unavailable-bindings', title: '回查一期交付', dateTime: '04T11:15:00',
    assistantId: 'assistant-retired-phase-one', assistantLabel: '一期交付助理',
    directory: { spaceId: 'retired-phase-one-delivery' },
    directoryLabel: { label: '一期交付资料', path: '共享空间 / 一期交付资料' },
    turns: [['user', '确认一期交付材料是否已签收。'], ['assistant', '已确认一期交付材料签收，补充说明也已留档。']],
  },
  {
    id: 'unavailable-assistant', title: '旧助理的交付提纲', dateTime: '04T09:40:00',
    assistantId: 'assistant-retired-delivery',
    turns: [['user', '保留交付汇报提纲。'], ['assistant', '提纲包含范围、风险、责任分工和确认时间。']],
  },
  {
    id: 'archived-unavailable', title: '旧项目历史复核', dateTime: '02T09:40:00', archived: true,
    assistantId: 'assistant-retired-delivery', directory: { spaceId: 'retired-customer-delivery' },
    turns: [['user', '追溯旧项目的签收结论。'], ['assistant', '纸本盖章已由交付组完成，可保留历史结论。']],
  },
  {
    id: 'zhou-drawing', title: '南区图纸评审意见', dateTime: '07T10:05:00', userId: 'zhou',
    assistantId: 'assistant-org-et-design', directory: sharedDrawingDirectory,
    turns: [['user', '记录我负责复核的内容。'], ['assistant', '周可欣负责补齐编号与材料索引的映射。']],
  },
  {
    id: 'zhou-archived', title: '客户沟通纪要', dateTime: '03T09:30:00', userId: 'zhou', archived: true,
    assistantId: 'assistant-customer-writing', directory: sharedDeliveryDirectory,
    turns: [['user', '整理给客户的最终答复。'], ['assistant', '客户已确认新材料会在交付日前收到。']],
  },
  {
    id: 'song-readonly', title: '交付清单只读复核', dateTime: '07T09:00:00', userId: 'song',
    directory: sharedDeliveryDirectory,
    turns: [['user', '根据共享材料记下我看到的缺项。'], ['assistant', '培训说明需补充，请由目录编辑成员处理。']],
  },
  {
    id: 'song-isolated-search', title: '个人盘点记录', dateTime: '06T11:00:00', userId: 'song',
    turns: [['user', '记录我经手的蓝鹭校准盘点。'], ['assistant', '盘点结果只在宋予安的会话中留存。']],
  },
]

export function addConversationHistorySamples(state: PlatformState) {
  if (state.conversationHistorySampleVersion >= sampleVersion) return false

  const memberIds = new Set(state.users.map(user => user.id))
  const serviceParent = state.workspaceFolders.find(folder => folder.id === 'folder-service' && folder.userId === 'lin')
  const existingReview = serviceParent && state.workspaceFolders.find(folder =>
    folder.userId === 'lin' && folder.parentId === serviceParent.id && folder.name === '评审资料')
  if (memberIds.has('lin') && serviceParent && !existingReview
    && !state.workspaceFolders.some(folder => folder.id === serviceReviewDirectory.folderId)) {
    state.workspaceFolders.push({ id: serviceReviewDirectory.folderId,
      userId: 'lin', name: '评审资料', parentId: serviceParent.id, updatedAt: '2026-12-01T09:00:00+08:00' })
  }

  const existingIds = new Set(state.conversations.map(conversation => conversation.id))
  for (const example of examples) {
    const { id, title, dateTime, userId = 'lin', assistantId = 'default', assistantLabel, archived, directory, directoryLabel, turns } = example
    const conversationId = `chat-history-${id}`
    if (!memberIds.has(userId) || existingIds.has(conversationId)) continue
    const start = Date.parse(`2026-12-${dateTime}+08:00`)
    const messages: Message[] = turns.map(([role, text], index) => ({
      id: `${conversationId}-${index + 1}`, role, text, createdAt: new Date(start + index * 60_000).toISOString(),
    }))
    if (id === 'check-approval') messages.at(-1)!.interaction = 'approval'
    if (id === 'check-scope') messages.at(-1)!.interaction = 'question'
    const boundDirectory = directory === serviceReviewDirectory && existingReview ? { folderId: existingReview.id } : directory
    state.conversations.push({ id: conversationId, userId, title, assistantId, assistantLabel, archived, directoryLabel,
      unread: id === 'review-drawing' ? 'done' : undefined,
      directory: boundDirectory && { ...boundDirectory }, createdAt: messages[0]!.createdAt,
      updatedAt: messages[messages.length - 1]!.createdAt, messages })
  }
  state.conversationHistorySampleVersion = sampleVersion
  return true
}
