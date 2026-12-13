import type { ConnectorTool } from '@/connectorTools'
import type { AdminConnection } from './organizationAdminData'
import type { PlatformState } from './platform'

interface McpExample {
  key: string
  name: string
  description: string
  tools: ConnectorTool[]
}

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
  { key: 'supplier', name: '供应商资质 MCP', description: '核对供应商的准入品类、证书和到期时间。', tools: [
    ['find_suppliers', '按名称或品类检索供应商', '名称、品类'],
    ['list_certificates', '列出资质证书及有效期', '供应商编号'],
  ] },
  { key: 'inventory', name: '库存流水 MCP', description: '按仓库、物料和批次追溯出入库明细及可用余量。', tools: [
    ['get_stock', '查询可用库存和预留量', '仓库、物料编码'],
    ['list_movements', '查询出入库流水', '物料编码、日期范围'],
    ['get_batch', '查询批次来源和库位', '批次号'],
  ] },
  { key: 'meetings', name: '会议纪要 MCP', description: '检索项目会议的决议、责任人和后续行动。', tools: [
    ['search_minutes', '查找相关会议纪要', '项目编号、关键词'],
    ['list_actions', '列出会议行动项和跟进状态', '会议编号'],
  ] },
  { key: 'support', name: '售后回访 MCP', description: '查询工单解决情况、客户反馈和待回访事项。', tools: [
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

export function makeMcpSamples() {
  const connections: AdminConnection[] = []
  const personalMcpConnections: PlatformState['personalMcpConnections'] = []
  for (const [id, item] of examples) {
    const common = {
      id, name: item.name, type: 'MCP' as const, status: '正常' as const, credentialMode: 'none' as const,
      lastCheckedAt: '2026-12-13T09:00:00+08:00', endpoint: `https://${item.key}.example.com/mcp`, mcpConfig: { transport: 'http' as const },
    }
    if (!item.ownerId) {
      connections.push({ ...common, grants: members.map(id => ({ subject: 'member', id, permission: 'use' })) })
    } else {
      personalMcpConnections.push({ ...common, ownerId: item.ownerId, grants: [] })
    }
  }
  return { connections, personalMcpConnections }
}
