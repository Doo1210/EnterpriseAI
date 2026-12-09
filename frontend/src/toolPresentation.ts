import { Calculator, FileCheck2, FilePenLine, FileSearch, Globe, Table2, Wrench } from 'lucide-vue-next'
import type { Resource } from '@/stores/platform'

export const toolCategories = ['文件与文档', '表格与数据', '网页与浏览器', '其他工具'] as const

const legacyDataTool = /^demo-mine-(?:assigned-tool|shared-tool|personal-tool-(?:lin|zhou|song))$/

export function toolPresentation(id: string) {
  if (/network|browser|web/.test(id)) return { category: '网页与浏览器', icon: Globe } as const
  if (/sheet|table|ledger|column/.test(id) || legacyDataTool.test(id)) return { category: '表格与数据', icon: Table2 } as const
  if (/unit|interval/.test(id)) return { category: '表格与数据', icon: Calculator } as const
  if (/file|document/.test(id)) {
    const icon = /write|edit/.test(id) ? FilePenLine : /check/.test(id) ? FileCheck2 : FileSearch
    return { category: '文件与文档', icon } as const
  }
  return { category: '其他工具', icon: Wrench } as const
}

const toolGuidance: Record<string, { scope: string; limit: string }> = {
  'tool-file-read': { scope: '查找和读取当前工作目录内可访问的文件。', limit: '沿用当前会话的工作目录和文件访问权限。' },
  'tool-file-write': { scope: '在当前工作目录中创建或更新有写入权限的文件。', limit: '成员须有目标目录的写入权限，并遵循当前会话的操作审批策略。' },
  'tool-external-network': { scope: '按当前任务读取组织允许访问的外部网页。', limit: '访问范围受组织网络策略约束。' },
  'tool-sheet': { scope: '读取已授权的表格并按任务要求生成汇总。', limit: '仅处理当前会话有权访问的文件。' },
}

export function toolUsage(tool: Resource) {
  return toolGuidance[tool.id] ?? {
    scope: tool.description || '使用范围以平台提供的工具说明为准。',
    limit: '工具须在当前助理中启用，调用时校验助理创建人的工具权限和当前会话策略。',
  }
}

export function toolUnavailableReason(tool?: Resource) {
  if (!tool) return '当前账号未获得该工具的使用权。'
  if (tool.status === '停用') return '此工具已由管理员停用。'
  if (tool.status !== '可用') return tool.unavailableReason || '工具暂不可用，请联系管理员。'
  return ''
}
