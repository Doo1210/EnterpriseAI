import type { ConnectorTool } from '@/connectorTools'
import { parseMcpImport, savedMcpConfig, type McpImportDraft } from '@/mcpConnection'
import type { AdminConnection } from './organizationAdminData'
import type { PlatformState } from './platform'

interface McpExample {
  key: string
  name: string
  description: string
  tools: ConnectorTool[]
  sampleVersion?: number
  setup?: Omit<McpImportDraft, 'name' | 'description'>
}

function manualSse(key: string, channel: string): McpExample['setup'] {
  return { endpoint: `https://${key}.example.com/sse`, credentialMode: 'organization',
    mcpConfig: { transport: 'sse', headers: [{ key: 'X-Channel', value: channel, secret: false }] } }
}

function manualLocal(index: string): McpExample['setup'] {
  return { endpoint: '', credentialMode: 'none', mcpConfig: { transport: 'stdio', command: 'node',
    args: ['search.mjs', '--index', index], cwd: '/opt/mcp/document-search',
    env: [{ key: 'SEARCH_LOCALE', value: 'zh-CN', secret: false }, { key: 'INDEX_TOKEN', value: 'demo-only', secret: true }] } }
}

function pastedHttp(key: string, region: string) {
  return parseMcpImport(JSON.stringify({ mcpServers: { [key]: {
    type: 'streamable-http', url: `https://${key}.example.com/mcp`, headers: { 'X-Region': region, 'X-API-Key': 'demo-only' },
  } } }))
}

// 未预置工具的服务在原型中用同一组数据模拟测试发现和保存后的清单。
export const importedMcpTools: ConnectorTool[] = [
  ['search_records', '按关键词查找记录', '关键词'],
  ['get_record', '按编号读取记录详情', '记录编号'],
]

const enterprise: McpExample[] = [
  { key: 'project-calendar', name: '项目日历 MCP', description: '查询跨项目的里程碑、交付日期和延期待办。', tools: [
    ['list_milestones', '按时间段列出项目里程碑', '项目编号、起止日期'],
    ['get_delivery_plan', '查看交付计划和负责人', '里程碑编号'],
    ['list_overdue_tasks', '列出已逾期的任务', '项目编号'],
  ] },
  { key: 'drawing', name: '图纸版本 MCP', description: '按图号查找设计图纸，核对发布版次和变更原因。', tools: [
    ['find_drawing', '查找已发布的图纸', '图号、项目编号'],
    ['compare_revisions', '读取两个版本之间的变更记录', '图号、起止版次'],
  ] },
  { key: 'supplier', name: '供应商资质 MCP', setup: pastedHttp('supplier', 'east'), description: '核对供应商的准入品类、证书和到期时间。', tools: [
    ['find_suppliers', '按名称或品类检索供应商', '名称、品类'],
    ['list_certificates', '列出资质证书及有效期', '供应商编号'],
  ] },
  { key: 'inventory', name: '库存流水 MCP', description: '按仓库、物料和批次追溯出入库明细及可用余量。', tools: [
    ['get_stock', '查询可用库存和预留量', '仓库、物料编码'],
    ['list_movements', '查询出入库流水', '物料编码、日期范围'],
    ['get_batch', '查询批次来源和库位', '批次号'],
  ] },
  { key: 'meetings', name: '会议纪要 MCP', setup: manualLocal('minutes'), description: '检索项目会议的决议、责任人和后续行动。', tools: [
    ['search_minutes', '查找相关会议纪要', '项目编号、关键词'],
    ['list_actions', '列出会议行动项和跟进状态', '会议编号'],
  ] },
  { key: 'support', name: '售后回访 MCP', setup: manualSse('support', 'follow-ups'), description: '查询工单解决情况、客户反馈和待回访事项。', tools: [
    ['list_followups', '查找待回访的客户工单', '服务区域、日期范围'],
    ['get_feedback', '查阅回访记录与处理结果', '工单编号'],
  ] },
]
const personal: McpExample[] = [
  { key: 'notes', name: '工作笔记 MCP', description: '按项目标签和关键词查找笔记，读取记录摘要。', tools: [
    ['search_notes', '按标签和关键词检索笔记', '标签、关键词'],
    ['read_note_summary', '查看笔记摘要', '笔记编号'],
  ] },
  { key: 'tasks', name: '待办清单 MCP', description: '汇总本周待办，按截止日期和优先级筛选任务。', tools: [
    ['list_tasks', '列出待办事项', '起止日期、优先级'],
    ['get_task', '查阅单项任务的进度和截止日期', '任务编号'],
  ] },
  { key: 'sheets', name: '表格分析 MCP', description: '读取工作表结构，按字段汇总数据并检查重复行。', tools: [
    ['list_sheets', '列出工作表和字段名', '文件标识'],
    ['summarize_column', '统计列值分布', '工作表、列名'],
    ['find_duplicates', '找出关键字段重复的记录', '工作表、关键字段'],
  ] },
  { key: 'travel', sampleVersion: 13, name: '出差行程 MCP', description: '查看近期的出差安排，核对车次、航班和住宿信息。',
    setup: { endpoint: 'https://travel.example.com/mcp', credentialMode: 'oauth',
      mcpConfig: { transport: 'http', oauth: { clientId: 'travel-assistant', scope: 'trips.read bookings.read' } } },
    tools: [
      ['list_trips', '列出指定时间内的出差行程', '起止日期'],
      ['get_booking', '查阅车票、航班或酒店预订信息', '行程编号'],
    ] },
  { key: 'tickets', sampleVersion: 13, name: '工单提醒 MCP', description: '查看指派给我的工单，追踪处理进展和临期提醒。',
    setup: manualSse('tickets', 'assigned-to-me'), tools: [
      ['list_my_tickets', '按状态和优先级查询我的工单', '状态、优先级'],
      ['get_ticket_updates', '查看工单的处理记录', '工单编号'],
      ['list_due_tickets', '列出即将到期的工单', '截止时间'],
    ] },
  { key: 'documents', sampleVersion: 13, name: '本地文档检索 MCP', description: '在个人 dsh 的文档索引中搜索资料，查看匹配段落。',
    setup: manualLocal('personal-documents'), tools: [
      ['search_documents', '查找包含指定关键词的文档', '关键词、文档类型'],
      ['read_excerpt', '读取命中内容及上下文', '文档编号、段落编号'],
    ] },
  { key: 'rates', sampleVersion: 13, name: '汇率查询 MCP', description: '查询指定日期的汇率，换算差旅报销金额。',
    setup: pastedHttp('rates', 'global'), tools: [
      ['get_exchange_rate', '查询指定币种的历史汇率', '原币种、目标币种、日期'],
      ['convert_amount', '按当日汇率换算金额', '金额、原币种、目标币种'],
    ] },
]

const members = ['lin', 'zhou', 'song']
const examples = new Map<string, McpExample & { ownerId?: string }>()
for (const item of enterprise) examples.set(`connection-demo-mcp-${item.key}`, item)
for (const item of personal) {
  for (const id of members) examples.set(`personal-mcp-demo-${item.key}-${id}`, { ...item, ownerId: id })
}

export function mcpExample(id: string) {
  return examples.get(id)
}

const legacyDescriptions = new Map([
  ['connection-mcp-files', '查阅获授权的企业文档与制度资料。'],
  ['connection-demo-discovery-mcp', '查询项目资料、采购台账、质检记录和内部制度。'],
])

export function mcpServiceDescription(item: Pick<AdminConnection, 'id' | 'description'>) {
  // 已清空的描述保留空字符串，只有未填写过的服务才沿用预置内容。
  return item.description ?? mcpExample(item.id)?.description ?? legacyDescriptions.get(item.id) ?? ''
}

export function makeMcpSamples(previousVersion = 0) {
  const connections: AdminConnection[] = []
  const personalMcpConnections: PlatformState['personalMcpConnections'] = []
  for (const [id, item] of examples) {
    if ((item.sampleVersion ?? 12) <= previousVersion) continue
    const setup = item.setup ?? { endpoint: `https://${item.key}.example.com/mcp`, credentialMode: 'none', mcpConfig: { transport: 'http' } }
    const common = {
      id, name: item.name, type: 'MCP' as const, status: '正常' as const, lastCheckedAt: '2026-12-13T09:00:00+08:00',
      endpoint: setup.endpoint, mcpImportMode: setup.mcpImportMode ?? 'manual',
      credentialMode: setup.credentialMode, credentialRef: setup.credentialMode === 'none' ? undefined : `demo-credential-${id}`,
      mcpConfig: savedMcpConfig(setup.mcpConfig, prefix => `${prefix}-${id}`),
    }
    if (!item.ownerId) {
      connections.push({ ...common, grants: members.map(id => ({ subject: 'member', id, permission: 'use' })) })
    } else {
      personalMcpConnections.push({ ...common, ownerId: item.ownerId, grants: [] })
    }
  }
  return { connections, personalMcpConnections }
}
