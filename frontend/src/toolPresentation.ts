import {
  AppWindow, BookMarked, Brain, CalendarDays, CalendarPlus, ChartColumn, CheckCheck, CircleHelp, Clock,
  Columns3, FileCode2, FileDiff, FileText, FolderCheck, FolderOpen, FolderSearch, Handshake, Hash,
  ImagePlus, ListChecks, ListTodo, MessageSquareText, Mic, MonitorSmartphone, Network, Paperclip, RefreshCw,
  ScanText, Search, Send, ShieldCheck, SquareMousePointer, TableProperties, TextSearch, UserRoundCheck,
  type LucideIcon,
  BookOpen, CalendarClock, CircuitBoard, ClipboardList, FileCheck2, FilePenLine, FileSearch, Globe,
  Image, MessageCircle, NotebookPen, Smartphone, Table2, UsersRound, Wrench,
} from 'lucide-vue-next'
import type { Resource } from '@/stores/platform'

const categoryIcons = {
  文件与文档: FileSearch,
  表格与数据: Table2,
  工程与设计: CircuitBoard,
  网页与浏览器: Globe,
  规划与任务: ClipboardList,
  用户交互: MessageCircle,
  媒体处理: Image,
  知识检索: BookOpen,
  记忆管理: NotebookPen,
  定时任务: CalendarClock,
  移动端: Smartphone,
  助理协作: UsersRound,
  通用工具: Wrench,
}
export type ToolCategory = keyof typeof categoryIcons
export const toolCategories = Object.keys(categoryIcons) as ToolCategory[]

const legacyDataTool = /^demo-mine-(?:assigned-tool|shared-tool|personal-tool-(?:lin|zhou|song))$/
const legacyCategories: Partial<Record<string, ToolCategory>> = {
  'demo-tool-unit-conversion': '工程与设计',
  'demo-expanded-bom-frequency': '工程与设计',
  'demo-expanded-engineering-code': '工程与设计',
  'demo-expanded-dxf-layer-list': '工程与设计',
  'demo-expanded-dimension-tolerance': '工程与设计',
  'demo-expanded-image-size': '媒体处理',
  'demo-expanded-ocr-fields': '媒体处理',
  'demo-expanded-version-sort': '文件与文档',
  'demo-expanded-amount-reconciliation': '表格与数据',
  'demo-expanded-csv-format': '表格与数据',
  'demo-expanded-tax-quote': '表格与数据',
  'demo-expanded-difference-filter': '表格与数据',
  'sample-catalog-tool-date-format-audit': '表格与数据',
  'demo-expanded-work-hours': '规划与任务',
  'demo-tool-date-interval': '规划与任务',
  'demo-expanded-workday-counter': '规划与任务',
  'sample-catalog-tool-collaboration-ids': '规划与任务',
  'sample-catalog-tool-service-ticket-check': '规划与任务',
}

function legacyToolCategory(id: string): ToolCategory {
  if (legacyCategories[id]) return legacyCategories[id]
  if (/network|browser|web/.test(id)) return '网页与浏览器'
  if (/sheet|table|ledger|column/.test(id) || legacyDataTool.test(id)) return '表格与数据'
  if (/file|document/.test(id)) return '文件与文档'
  return '通用工具'
}

const toolIcons: Record<string, LucideIcon> = {
  read_workspace: FolderOpen, list_attachments: Paperclip, suggest_filename: FilePenLine, check_archive: FolderCheck,
  workspace_search: FolderSearch, document_text_search: TextSearch, extract_pdf_pages: FileText,
  compare_document_text: FileDiff, delivery_document_check: FileCheck2,
  analyze_sheet: ChartColumn, check_ticket_id: Hash, check_delivery_id: CheckCheck, count_rows: ListChecks,
  format_dates: CalendarClock, extract_form_id: ScanText, table_column_order: Columns3,
  inspect_json: FileCode2, preview_csv: TableProperties, summarize_pivot: ChartColumn,
  drawing_revision_check: FileDiff, material_list_check: ClipboardList,
  search_public_web: Search, extract_web_article: FileText, capture_web_page: AppWindow, read_web_table: Table2,
  write_task_checklist: ListTodo, map_task_dependencies: Network, extract_action_items: ListChecks,
  ask_user_question: CircleHelp, request_user_review: UserRoundCheck, present_deliverables: Send,
  generate_image_draft: ImagePlus, transcribe_recording: Mic, extract_image_text: ScanText,
  list_knowledge_bases: BookMarked, search_knowledge: TextSearch, read_knowledge_document: FileSearch, knowledge_qa: MessageCircle,
  import_document: FileText, import_webpage: Globe, import_text: FilePenLine, cad_open: FolderOpen,
  cad_read_entities: CircuitBoard, cad_get_selection: SquareMousePointer, cad_split: Columns3, cad_export: Send,
  ao_read_steps: ClipboardList, ao_insert_step: ListTodo, ao_fill_card: FilePenLine, check_process_parameters: FileCheck2,
  search_assistant_memory: Brain, read_assistant_memory: BookOpen, list_scheduled_tasks: CalendarDays,
  create_scheduled_reminder: CalendarPlus, preview_schedule: Clock, mobile_read_view: MonitorSmartphone,
  mobile_handoff: Handshake, mobile_screenshot: SquareMousePointer, delegate_review: MessageSquareText,
  collect_review_results: ListChecks, current_time: Clock, normalize_business_identifier: RefreshCw, mask_text_fields: ShieldCheck,
}

export function toolIdentifier(tool: Pick<Resource, 'id' | 'toolIdentifier'>) {
  return tool.toolIdentifier?.trim() || tool.id
}

export function toolPresentation(tool: Pick<Resource, 'id' | 'toolCategory' | 'toolIdentifier'>) {
  const category = tool.toolCategory ?? legacyToolCategory(tool.id)
  let icon = categoryIcons[category]
  if (category === '文件与文档') {
    if (/write|edit/.test(tool.id)) icon = FilePenLine
    else if (/check/.test(tool.id)) icon = FileCheck2
  }
  const identifier = toolIdentifier(tool)
  return { category, icon: Object.hasOwn(toolIcons, identifier) ? toolIcons[identifier] : icon }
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
