import type { ToolCategory } from '@/toolPresentation'
import type { Resource } from './platform'

export const toolCatalogSamplePrefix = 'sample-tool-'

type ToolExample = [identifier: string, name: string, description: string, options?: Pick<Resource, 'risk' | 'status'>]

const examples: Partial<Record<ToolCategory, readonly ToolExample[]>> = {
  文件与文档: [
    ['workspace_search', '工作目录搜索', '按文件名、扩展名和目录范围查找会话可访问的资料。'],
    ['document_text_search', '文档正文检索', '在选定文档中查找关键词，返回匹配段落和所在页。'],
    ['extract_pdf_pages', 'PDF 页面提取', '把指定页面提取为独立文件，供评审或归档。'],
    ['compare_document_text', '文档修订对照', '逐段比对两个文档版本，标记新增、删除和修改的位置。'],
  ],
  表格与数据: [
    ['preview_csv', 'CSV 数据预览', '查看列名、示例行和字段类型，判断数据能否用于后续分析。'],
    ['summarize_pivot', '分组交叉汇总', '按选定行列维度统计数量、金额和平均值。'],
    ['inspect_json', 'JSON 结构检查', '核对必填字段、数据类型和嵌套结构，定位格式错误。'],
  ],
  工程与设计: [
    ['drawing_revision_check', '图纸变更定位', '按图号和修订标记列出两版图纸的变更区域。'],
    ['material_list_check', '用料清单一致性检查', '核对图纸物料标记与清单中的规格、单位和数量。'],
  ],
  网页与浏览器: [
    ['search_public_web', '公开网页搜索', '在组织允许的公开范围内找寻相关资料和原始出处。'],
    ['extract_web_article', '网页正文提取', '从获准访问的网页中提取标题、正文和发布日期。'],
    ['capture_web_page', '浏览器页面截图', '保存当前获准页面的可见区域，供核对和留档。'],
    ['read_web_table', '网页表格读取', '读取指定页面上的表格并保留列名及来源地址。'],
    ['check_document_links', '文档链接状态检查', '核对资料中链接是否可访问并记录失效地址。'],
  ],
  规划与任务: [
    ['write_task_checklist', '维护任务清单', '把工作目标拆成可核对的步骤，并记录当前完成状态。'],
    ['map_task_dependencies', '任务依赖梳理', '梳理步骤之间的前置关系，指出影响后续办理的缺项。'],
    ['extract_action_items', '行动项提取', '从会议记录提取待办、责任人、期限和原文依据。'],
  ],
  用户交互: [
    ['ask_user_question', '向用户提问', '遇到缺少条件或有多种处理方式时，向用户收集选择和补充说明。'],
    ['request_user_review', '请求人工复核', '将拟执行事项和影响范围交给用户确认。'],
    ['present_deliverables', '交付成果展示', '在会话中展示已生成的文档及其用途，供用户查阅。'],
  ],
  媒体处理: [
    ['generate_image_draft', '生成图片草稿', '按文字要求生成封面或流程示意图草稿，供人工审阅。'],
    ['transcribe_recording', '录音转写', '将用户提交的录音转成带时间点的文字稿。'],
    ['extract_image_text', '图片文字识别', '提取扫描件或业务截图中的文字，保留原图位置。'],
  ],
  知识检索: [
    ['search_knowledge', '知识库检索', '在获授权的知识库中检索条款、操作指引和案例。'],
    ['read_knowledge_excerpt', '读取知识库引文', '按引用编号读取原文片段，供核对答案依据。'],
    ['find_related_documents', '查找相关知识文档', '根据当前条款和主题查找同一知识库中的相关文档。'],
  ],
  记忆管理: [
    ['search_assistant_memory', '检索助理记忆', '在当前助理允许的范围内查找已保存的偏好和事项。'],
    ['read_assistant_memory', '查阅记忆条目', '查看指定记忆的内容、来源和保存时间。'],
    ['save_assistant_memory', '保存已确认偏好', '将用户确认的偏好记录至当前助理的记忆。', { risk: '高敏', status: '停用' }],
  ],
  定时任务: [
    ['list_scheduled_tasks', '查询定时任务', '列出当前用户可查看的定时任务及下次运行时间。'],
    ['inspect_scheduled_task', '查看调度详情', '读取指定任务的触发周期、执行位置和最新结果。'],
    ['create_scheduled_reminder', '登记定时提醒', '按确认的时间、时区和内容保存提醒。', { risk: '高敏', status: '可用' }],
    ['preview_schedule', '预览调度时间', '按给定周期和时区预计算下一批触发时间。'],
  ],
  移动端: [
    ['mobile_screenshot', '移动端截图', '记录已连接演示设备的当前页面，供界面核对。'],
    ['mobile_read_view', '移动端界面读取', '读取已连接设备的可见控件名称和当前页面信息。'],
    ['mobile_handoff', '移交移动端操作', '将需要用户确认的操作交回用户，并记录暂停原因。'],
  ],
  助理协作: [
    ['list_available_assistants', '查询可用助理', '查找当前成员有权使用且适合本任务的助理。'],
    ['delegate_review', '委派专项复核', '将指定材料交给获准的助理复核并归集结果。'],
    ['collect_review_results', '汇总协作结果', '汇总各助理反馈、引用及仍需人工确认的分歧。'],
  ],
  其他工具: [
    ['current_time', '查询当前时间', '按指定时区返回日期、时间和时区偏移。'],
    ['normalize_business_identifier', '业务标识规范化', '统一录入的编号、分隔符和大小写格式。'],
    ['mask_text_fields', '文本敏感字段遮盖', '遮盖文本中指定的姓名、联系方式等字段。'],
  ],
}

export function makeToolCatalogSamples(): Resource[] {
  return Object.entries(examples).flatMap(([category, tools]) => tools.map(([toolIdentifier, name, description, options]) => ({
    id: `${toolCatalogSamplePrefix}${toolIdentifier}`, toolIdentifier, toolCategory: category as ToolCategory,
    name, description, type: '工具', scope: 'organization', ownerId: 'org', allowedUserIds: [], grants: [],
    risk: '常规', status: '可用', ...options,
  })))
}
