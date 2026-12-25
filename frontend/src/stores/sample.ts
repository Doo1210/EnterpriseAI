import type { Assistant, Conversation, Employee, EmployeeThread, Message, PlatformState, Resource, Task, Workbench, WorkspaceFile, WorkspaceFolder } from './platform'
import { makeScenarioWorkbenches } from './workbenchScenarios'
import { makeAdminChanges, makeAdminConnections, organizationRoleLabels } from './organizationAdminData'
import { makeOrganizationRoles, resourceMenus, type ManagementPermission } from './organizationRoles'
import { makeSampleOrganizationDepartments, organizationDepartmentSampleVersion } from './organizationDepartmentSample'
import { assetDiscoverySampleVersion, makeAssetDiscoverySamples, makePendingAssetRequests } from './assetDiscoverySample'
import { addAssistantCatalogSamples } from './assistantCatalogSample'
import { addConversationHistorySamples } from './conversationHistorySample'
import { addOrganizationUserSamples, organizationUserSamplePrefix } from './organizationUserSample'
import { addResourcePermissionSamples } from './resourcePermissionSample'
import { addResourceCatalogSamples } from './resourceCatalogSample'
import { toolCatalogSamplePrefix } from './toolCatalogSample'
import { addPluginPackageSamples } from './pluginPackageSamples'
import { addBusinessAssetImportSamples } from './businessAssetImportSamples'
import { seedSkillPackage } from '@/assetDetailContent'
import { addCadSample } from './sessionExtensionSample'
import { initialPluginDirectory } from '@/pluginDirectory'
import { connectorDirectorySampleIds } from '@/assetAccess'

const date = (day: number, time = '09:30:00') => `2026-11-${String(day).padStart(2, '0')}T${time}+08:00`
const memberIds = ['lin', 'zhou', 'song']
export const ET_DESIGN_WORKBENCH_ID = 'workbench-design'
export const ET_DESIGN_ASSISTANT_ID = 'assistant-org-et-design'
export const ET_DESIGN_DESCRIPTION = '查看 CAD 图纸、转换格式，并针对当前图纸或框选范围提问。'

// 仅给默认演示账号预置办公配置，其他成员保留可从空白开始的通用助理。
export function generalAssistantSample(userId: string): Pick<Assistant, 'icon' | 'instructions' | 'resourceIds'> {
  if (userId !== 'lin') return { icon: 'star', instructions: '', resourceIds: [] }
  return {
    icon: 'smiling-bot',
    instructions: `你是我的日常办公助理，善于把零散的消息和材料整理成能直接使用的文稿。用简洁、自然的中文回答，先给出我最需要的结果。

整理会议时，先写已经达成的决定，再按负责人列出下一步和截止日期。讨论中的建议单独列出。起草邮件时，给出主题和正文，让收件人一眼看出需要回复什么。

人员、时间或数字缺少依据时标明“待确认”。涉及发送消息、创建待办或提交审批时，先让我核对内容。`,
    resourceIds: [
      'skill-summary', 'demo-skill-meeting-actions', 'demo-mine-personal-skill-lin',
      'connection-demo-mcp-meetings', 'personal-mcp-demo-tasks-lin',
      'knowledge-writing', 'demo-mine-personal-knowledge-lin',
      'tool-file-read', 'sample-tool-workspace_search', 'sample-tool-extract_action_items', 'sample-tool-ask_user_question',
    ],
  }
}

export function makeSampleTenderAssistant(): Assistant {
  return {
    id: 'assistant-org-tender-review', userId: 'org', creatorId: 'lin', scope: 'organization', allowedUserIds: ['lin', 'zhou'],
    name: '招投标合规审查助理', icon: 'advisor', description: '提取招标文件中的资格条件、关键日期和响应要求，对照供应商证照与投标材料，列出缺件和待复核条款。',
    instructions: `你负责投标前的材料预审。先确认项目名称、标段及招标文件版本，优先核对补遗和澄清公告中变更的条款。

按资格证明、商务响应和交付要求逐项比对。每项列出条款编号、原文出处、响应材料及核对结果。把即将到期的证照、缺失的签章和临近的截止时间放在最前面。

遇到条款冲突，保留两处原文并说明差异，交给项目负责人判断。仅凭材料齐全不能认定审查通过。`,
    resourceIds: [
      'model-deepseek', 'skill-summary', 'demo-mine-assigned-skill-document',
      'connection-demo-mcp-supplier', 'demo-mine-assigned-knowledge-handover',
    ],
    maintainerId: 'lin', publisherIds: ['lin'],
  }
}

export function makeSampleEtDesignAssistant(): Assistant {
  return {
    id: ET_DESIGN_ASSISTANT_ID, userId: 'org', creatorId: 'lin', scope: 'organization', allowedUserIds: ['lin', 'zhou'],
    name: 'ET 设计助理', icon: 'spark-bot', description: '围绕当前图纸或框选区域核对版次、标注和交付规范，关联变更记录，整理出图前检查清单。',
    instructions: `你是设计人员的图纸助手。先说明正在查看的图号、版次和范围。用户圈选了局部区域时，先回答该区域的问题。

核对图纸时，将当前版次与发布记录比对，再按设计交付规范检查图层、尺寸标注和材料表。逐条写明图纸位置、观察结果、依据及建议。

没有看到的区域不下结论。图纸比例或单位不清时，先请设计人员确认，不从预览图推算实际尺寸。`,
    resourceIds: [
      'knowledge-design', 'model-deepseek', 'skill-summary', 'connection-demo-mcp-drawing',
      'connection-demo-mcp-meetings', 'demo-mine-assigned-knowledge-reference',
    ],
    maintainerId: 'lin',
  }
}

export function makeSampleSharedAssistants(): Assistant[] {
  return [
    { id: 'assistant-customer-writing', userId: 'zhou', scope: 'personal', allowedUserIds: ['lin'], name: '客户沟通助理', description: '起草客户回复和服务跟进说明。', instructions: '用简明措辞说明当前进展、下一步和需要客户补充的信息。', resourceIds: ['knowledge-writing', 'model-deepseek'] },
    {
      id: 'assistant-shared-handover', userId: 'lin', scope: 'personal', allowedUserIds: ['zhou'],
      name: '交付准备助理', icon: 'team', description: '整理交付材料并生成交接清单。',
      instructions: `你负责协助项目组准备交接。先核对交付批次、接收方和约定日期，再对照项目日历和交付规范盘点文件。

按“已齐备、待补件、待接收方确认”整理清单。每份资料注明文件名、版次和负责人。涉及多个版本时指出差异，保留待确认项。

最后列出可能影响交付日期的事项，给出建议跟进顺序。没有签收记录时，不能把已发送写成已验收。`,
      resourceIds: [
        'knowledge-design', 'model-deepseek', 'demo-mine-shared-skill', 'demo-mine-shared-skill-review', 'demo-mine-assigned-skill-document',
        'connection-demo-mcp-project-calendar', 'connection-demo-mcp-drawing',
        'demo-mine-assigned-tool-files', 'sample-tool-write_task_checklist', 'sample-tool-present_deliverables',
        'connection-demo-erp-procurement',
      ],
    },
    {
      id: 'assistant-org-documents', userId: 'org', creatorId: 'lin', scope: 'organization', allowedUserIds: ['lin', 'zhou'],
      name: '文档整理助理', icon: 'secretary', description: '整理工作资料，提炼结论和后续事项。',
      instructions: `你是项目组的文档秘书。把会议记录、往来文件和项目资料整理成同事能快速核对的简报，保留原始文件名和会议日期。

先概括本次讨论的结果，再分开列出决议、尚有分歧的问题和行动项。每个行动项写清负责人、约定完成时间和交付物，未明确的字段标记为“待确认”。

相同事项只写一次。不同来源的说法有冲突时，并列给出出处和差异，方便负责人回查。`,
      resourceIds: [
        'model-deepseek', 'skill-summary', 'demo-mine-assigned-skill-review', 'demo-mine-assigned-skill-document',
        'mcp-files', 'connection-demo-mcp-meetings', 'demo-mine-assigned-knowledge-handover', 'demo-mine-assigned-knowledge',
      ],
    },
  ]
}

function message(id: string, role: Message['role'], text: string, extra: Partial<Message> = {}): Message {
  return { id, role, text, createdAt: date(11), ...extra }
}

const report = '本周进展\n• 已完成客户访谈与需求梳理。\n• 已整理设计评审意见，待补充交付检查项。\n\n下周安排\n1. 复核各项需求的优先级。\n2. 跟进两项待确认的交付事项。'

export function makeSampleState(): PlatformState {
  const discovery = makeAssetDiscoverySamples()
  const resources: Resource[] = [
    { id: 'model-deepseek', name: 'DeepSeek-V4.1-Flash-1017', type: '模型', description: '组织提供的通用对话与分析模型配置。', scope: 'organization', ownerId: 'org', allowedUserIds: [...memberIds], status: '可用' },
    { id: 'skill-summary', name: '文档总结', type: '技能', description: '提取关键结论、待办事项和需要补充的信息。', scope: 'organization', ownerId: 'org', allowedUserIds: [...memberIds], status: '可用' },
    { id: 'mcp-files', name: '企业文档服务', type: 'MCP', description: '检索授权范围内的企业文档与制度。', scope: 'organization', ownerId: 'org', allowedUserIds: ['lin', 'song'], status: '可用' },
    {
      id: 'knowledge-process', name: '厂内工艺规范', type: '知识', scope: 'organization', ownerId: 'org',
      description: '工序编排、参数复核和工艺卡填写要求。', status: '可用', allowedUserIds: ['lin', 'zhou'],
      grants: [{ subject: 'member', id: 'lin', permission: 'edit' }, { subject: 'member', id: 'zhou', permission: 'use' }],
      knowledgeDocuments: [
        { title: '工序编排规范', text: '按定位基准、粗加工、精加工、检验的顺序编排。关键工序需记录检验依据。' },
        { title: '工艺卡填写要求', text: '回填前核对图号与版次。参数须标注单位，变更须附上依据。' },
      ],
    },
    {
      id: 'tool-process-parameters', name: '工艺参数校核', toolIdentifier: 'check_process_parameters',
      type: '工具', description: '核对工艺卡中的参数单位、取值范围和缺失项。', scope: 'organization',
      ownerId: 'org', status: '可用', risk: '常规', allowedUserIds: ['lin', 'zhou'],
    },
    { id: 'knowledge-design', name: '设计交付规范', type: '知识', description: '图纸命名、评审、归档与交付检查清单。', scope: 'organization', ownerId: 'org', allowedUserIds: ['lin', 'zhou'], status: '可用' },
    { id: 'tool-file-read', builtInTool: true, name: '工作目录读取', toolIdentifier: 'read_workspace', type: '工具', description: '读取当前会话已授权工作目录中的资料。', scope: 'organization', ownerId: 'org', allowedUserIds: [], defaultAccess: true, risk: '常规', status: '可用' },
    { id: 'tool-external-network', builtInTool: true, name: '联网访问', type: '工具', description: '在组织允许的范围内访问外部信息。', scope: 'organization', ownerId: 'org', allowedUserIds: [], defaultAccess: false, risk: '高敏', status: '可用' },
    { id: 'tool-file-write', builtInTool: true, name: '工作目录写入', type: '工具', description: '向有写入权限的当前工作目录保存产物。', scope: 'organization', ownerId: 'org', allowedUserIds: [], defaultAccess: false, risk: '高敏', status: '可用' },
    { id: 'tool-sheet', builtInTool: true, name: '表格分析', toolIdentifier: 'analyze_sheet', type: '工具', description: '读取表格并汇总指标、异常与变化。', scope: 'organization', ownerId: 'org', allowedUserIds: [...memberIds], status: '可用' },
    { id: 'skill-weekly', name: '周报撰写', type: '技能', description: '按进展、风险和下周计划组织周报。', scope: 'personal', ownerId: 'lin', allowedUserIds: [], status: '可用' },
    { id: 'knowledge-writing', name: '业务邮件范例', type: '知识', description: '周可欣共享的邮件措辞和服务沟通示例。', scope: 'shared', ownerId: 'zhou', allowedUserIds: ['lin'], status: '可用' },
    { id: 'mcp-local', name: '个人资料连接', type: 'MCP', description: '待完善的个人文档连接配置。', scope: 'personal', ownerId: 'lin', allowedUserIds: [], status: '未连接' },
    ...discovery.resources,
  ]

  const workspaceFolders: WorkspaceFolder[] = [
    { id: 'folder-meetings', userId: 'lin', name: '会议纪要', updatedAt: date(11) },
    { id: 'folder-service', userId: 'lin', name: '售后资料', updatedAt: date(9) },
    { id: 'folder-delivery', userId: 'lin', name: '设计交付', updatedAt: date(8) },
    { id: 'folder-review', userId: 'lin', name: '评审资料', updatedAt: date(8), parentId: 'folder-delivery' },
  ]

  const files: WorkspaceFile[] = [
    { id: 'file-meeting', userId: 'lin', name: '11 月项目例会纪要.md', type: 'text', size: 1384, content: '项目例会 · 11 月 11 日\n\n一、进展\n本周完成了业务流程初步梳理和交付材料清点。\n\n二、后续事项\n• 设计组补充评审清单。\n• 售后组整理近一周工单，并标记高频问题。', updatedAt: date(11), source: 'sample', folderId: 'folder-meetings' },
    { id: 'file-weekly', userId: 'lin', name: '产品组工作周报.md', type: 'text', size: 2048, content: report, updatedAt: date(10, '16:40:00'), source: 'assistant' },
    { id: 'file-customer', userId: 'lin', name: '售后工单统计.csv', type: 'sheet', size: 514, content: '问题类型,已受理,已完成\n设备使用,12,10\n备件更换,8,6\n上门服务,5,4\n账户问题,6,6', updatedAt: date(9), source: 'sample', folderId: 'folder-service' },
    { id: 'file-checklist', userId: 'lin', name: '设计交付检查清单.md', type: 'document', size: 3152, content: '设计交付检查清单\n\n- 核对项目名称、图纸编号与版本。\n- 检查图纸与材料清单是否一致。\n- 补齐评审意见和变更记录。\n- 确认归档目录和交付责任人。', updatedAt: date(8), source: 'sample', folderId: 'folder-review' },
    { id: 'file-zhou', userId: 'zhou', name: '客户沟通记录.md', type: 'text', size: 410, content: '客户沟通记录\n\n已与客户约定补充设备序列号和使用环境。', updatedAt: date(10), source: 'sample' },
  ]

  const conversations: Conversation[] = [
    { id: 'chat-weekly', userId: 'lin', title: '整理本周产品工作进展', assistantId: 'assistant-report', createdAt: date(11), updatedAt: date(11, '09:46:00'), messages: [message('weekly-q', 'user', '帮我整理本周产品工作进展，按进展和下一步输出。'), message('weekly-a', 'assistant', report, { createdAt: date(11, '09:46:00'), artifactName: '产品组工作周报.md' })] },
    { id: 'chat-meeting', userId: 'lin', title: '提炼项目例会纪要', assistantId: 'default', createdAt: date(10), updatedAt: date(10, '15:20:00'), messages: [message('meeting-q', 'user', '请从例会记录中提炼会后行动项。', { createdAt: date(10, '15:18:00'), references: ['file-meeting'] }), message('meeting-a', 'assistant', '需要跟进两项工作：\n\n1. 设计组补充评审清单。\n2. 售后组汇总工单并标记高频问题。\n\n可以为每项补充负责人及完成时间。', { createdAt: date(10, '15:20:00'), artifactName: '例会行动项.md' })] },
    { id: 'chat-check', userId: 'lin', title: '准备交付评审检查清单', assistantId: 'assistant-review', createdAt: date(8), updatedAt: date(8), messages: [message('check-q', 'user', '帮我整理交付评审前要检查的事项。', { createdAt: date(8) }), message('check-a', 'assistant', '建议检查图纸版本、材料清单、变更记录、责任人和归档位置。', { createdAt: date(8), artifactName: '交付评审检查清单.md' })] },
  ]

  const employees: Employee[] = [
    { id: 'employee-service', name: '售后服务专员', role: '客户服务', description: '协助核对售后工单、整理问题并跟进交付。', instructions: '根据工单信息定位问题，记录处理进度。遇到资料缺失时请发起人补充。', ownerId: 'song', configuratorIds: ['lin'], publisherIds: ['lin'], status: 'published', allowedUserIds: [...memberIds], resourceIds: ['model-deepseek', 'skill-summary', 'tool-sheet'], color: '#3b65d4', trainingNotes: ['先确认工单编号和设备型号，再给出处理建议。'] },
    { id: 'employee-design', name: '设计交付专员', role: '工程设计', description: '检查设计资料完整性，整理评审意见和交付清单。', instructions: '按设计交付规范核对文件版本、评审意见、材料清单。', ownerId: 'lin', status: 'published', allowedUserIds: ['lin', 'zhou'], resourceIds: ['model-deepseek', 'knowledge-design'], color: '#7270bb', trainingNotes: ['检查交付文件时保留文件版本号。'] },
    { id: 'employee-office', name: '综合事务专员', role: '综合办公', description: '整理会议材料、汇总进展和更新例行工作记录。', instructions: '识别材料中的待办和负责人，按时点汇总。', ownerId: 'lin', status: 'published', allowedUserIds: ['lin', 'song'], resourceIds: ['model-deepseek', 'mcp-files', 'skill-summary'], color: '#328578', trainingNotes: [] },
    { id: 'employee-inventory', name: '库存协同专员', role: '供应链', description: '核对库存差异并整理补货建议。', instructions: '', ownerId: 'song', status: 'draft', allowedUserIds: [], resourceIds: [], color: '#b97544', trainingNotes: [] },
  ]

  const threads: EmployeeThread[] = [
    { id: 'thread-service', userId: 'lin', employeeId: 'employee-service', updatedAt: date(11, '09:24:00'), messages: [
      message('svc-welcome', 'assistant', '你好，我是售后服务专员。可以向我咨询工单，也可以交办售后整理或跟进工作。'),
      message('svc-order', 'user', '请帮我整理这一周的售后工单，列出高频问题。', { taskId: 'task-service' }),
      message('svc-accepted', 'assistant', '已受理。工单已经按问题分类，目前还需要确认是否包含未关闭的工单。', { taskId: 'task-service' }),
    ] },
    { id: 'thread-design', userId: 'lin', employeeId: 'employee-design', updatedAt: date(10), messages: [
      message('design-q', 'user', '帮我准备设计交付检查清单。', { taskId: 'task-design' }),
      message('design-a', 'assistant', '清单已整理完毕，可以查看结果。', { taskId: 'task-design' }),
    ] },
    { id: 'thread-zhou', userId: 'zhou', employeeId: 'employee-service', updatedAt: date(11), messages: [
      message('zhou-q', 'user', '帮我复核客户现场服务材料。', { taskId: 'task-zhou' }),
      message('zhou-a', 'assistant', '现场服务材料已核对。', { taskId: 'task-zhou' }),
    ] },
  ]

  const tasks: Task[] = [
    { id: 'task-service', userId: 'lin', employeeId: 'employee-service', threadId: 'thread-service', title: '整理本周售后工单', status: '待补充', progress: 65, detail: '已按问题分类。请确认是否包含未关闭的工单。', updatedAt: date(11, '09:24:00') },
    { id: 'task-design', userId: 'lin', employeeId: 'employee-design', threadId: 'thread-design', title: '准备设计交付检查清单', status: '已完成', progress: 100, detail: '已完成检查清单，可用于下次设计评审。', result: '设计交付检查清单\n1. 核对图纸和材料清单版本。\n2. 整理评审意见。\n3. 确认归档位置和责任人。', updatedAt: date(10) },
    { id: 'task-zhou', userId: 'zhou', employeeId: 'employee-service', threadId: 'thread-zhou', title: '复核客户现场服务材料', status: '已完成', progress: 100, detail: '已确认服务单与现场记录一致。', result: '材料齐全，等待客户确认现场服务结果。', updatedAt: date(11) },
  ]

  const workbenches: Workbench[] = [
    { id: ET_DESIGN_WORKBENCH_ID, name: 'ET 设计工作台', description: ET_DESIGN_DESCRIPTION, status: 'active', allowedUserIds: ['zhou'], pairedAssistantId: ET_DESIGN_ASSISTANT_ID, icon: 'pen-tool', color: '#7a68be', records: [
      { id: 'ET-052', title: '南区产线 · 电气图纸评审', category: '设计评审', status: '处理中', updatedAt: date(11), detail: '电气图纸第二版已更新，需按评审清单复核接线标识与部件编号。' },
      { id: 'ET-046', title: '远程监控单元 · 交付文件归档', category: '交付归档', status: '待处理', updatedAt: date(10), detail: '需要收集图纸、材料清单、评审记录与版本说明，并确认归档位置。' },
      { id: 'ET-039', title: '自动检测站 · 变更记录核对', category: '设计变更', status: '已完成', updatedAt: date(8), detail: '变更已登记，图纸与材料清单版本一致。' },
    ] },
    ...makeScenarioWorkbenches(),
    ...discovery.workbenches,
    { id: 'workbench-inventory', name: '库存协同工作台', description: '盘点差异、库存核对与补货跟进。', status: 'disabled', allowedUserIds: [], icon: 'package', color: '#3c907e', records: [
      { id: 'INV-016', title: 'A 区备件 · 库存差异复核', category: '库存盘点', status: '待处理', updatedAt: date(11), detail: '等待复核系统数量和本周盘点记录。' },
    ] },
  ]

  const organizationConnections = [...makeAdminConnections(), ...discovery.connections]
  const state: PlatformState = {
    currentUserId: 'lin',
    assistantSharingVersion: 1,
    assistantCatalogSampleVersion: 0,
    resourceCatalogSampleVersion: 0,
    conversationHistorySampleVersion: 0,
    businessAssetImports: [],
    assetAccessRequests: [...makePendingAssetRequests(resources, workbenches, organizationConnections), ...discovery.approvals],
    assetDiscoverySampleVersion,
    pluginPackageSampleVersion: 0,
    organizationConnections,
    personalMcpConnections: discovery.personalMcpConnections,
    organizationExtensions: [],
    disabledPresetExtensionIds: [],
    clearedExtensionData: [],
    organizationPlugins: [],
    pluginDirectory: initialPluginDirectory(),
    organizationChanges: makeAdminChanges(),
    organizationRoles: makeOrganizationRoles(),
    organizationRoleAssignments: [],
    organizationDirectGrants: {},
    organizationExtensionGrants: {
      ontology: [
        { subject: 'member', id: 'lin', permission: 'use' },
        { subject: 'member', id: 'zhou', permission: 'use' },
      ],
      workflow: [
        { subject: 'member', id: 'lin', permission: 'use' },
        { subject: 'member', id: 'zhou', permission: 'use' },
      ],
    },
    organizationGroups: [],
    organizationDepartments: makeSampleOrganizationDepartments(),
    organizationDepartmentSampleVersion,
    organizationUserSampleVersion: 0,
    resourcePermissionSampleVersion: 0,
    users: [
      { id: 'lin', loginName: 'lin', name: '林知远', role: 'admin', department: '产品与交付中心', departmentId: 'department-delivery', title: '系统管理员', initials: '林' },
      { id: 'zhou', loginName: 'zhou', name: '周可欣', role: 'member', department: '客户服务部', departmentId: 'department-service', title: organizationRoleLabels.member, initials: '周' },
      { id: 'song', loginName: 'song', name: '宋予安', role: 'member', department: '客户服务部', departmentId: 'department-service', title: 'AI 员工负责人', initials: '宋' },
    ],
    assistants: [
      {
        id: 'assistant-report', userId: 'lin', scope: 'personal', allowedUserIds: [],
        name: '报告助理', icon: 'chart-column', description: '整理工作材料，撰写周报和汇报初稿。',
        instructions: `你是我的工作汇报编辑。根据汇报周期内的笔记、会议记录和数据表，给项目负责人起草一页以内的周报。

开头用两句话说明本周最重要的进展和需要协调的问题。正文按项目列出已完成的成果、偏离计划的原因和下周安排。能量化的结果写清统计周期、单位和比较基准。

缺少数值时保留“待补充”，不要用零代替。计划中的事项与已完成的成果分开写。`,
        resourceIds: ['skill-weekly', 'tool-sheet', 'model-deepseek', 'personal-mcp-demo-notes-lin', 'connection-demo-mcp-project-calendar', 'demo-mine-personal-knowledge-reference-lin'],
      },
      {
        id: 'assistant-review', userId: 'lin', scope: 'personal', allowedUserIds: [],
        name: '设计评审助理', icon: 'owl', description: '按交付规范检查资料与评审要点。',
        instructions: `你负责准备设计评审会。先按图号和版次整理送审文件，核对变更记录、用料清单与上次评审遗留项。

将评审意见按图纸位置归并。每条保留问题描述、对应规范、建议修改方式和复核人。对同一位置的不同意见并列展示，避免遗漏少数意见。

优先列出影响出图或交付的问题，再列一般建议。只有找到复核依据后才将问题标记为已解决。`,
        resourceIds: [
          'knowledge-design', 'model-deepseek', 'demo-expanded-drawing-review', 'demo-skill-delivery-review', 'demo-expanded-review-comments',
          'connection-demo-mcp-drawing', 'connection-demo-mcp-meetings', 'demo-mine-shared-knowledge-reference',
          'tool-file-read', 'sample-tool-compare_document_text', 'sample-tool-drawing_revision_check',
          'sample-tool-material_list_check', 'sample-tool-request_user_review',
          'connection-demo-qms-quality',
        ],
      },
      {
        id: 'assistant-process', userId: 'lin', scope: 'personal', allowedUserIds: ['zhou'],
        name: '工艺编制助理', icon: 'owl', description: '查阅厂内工艺规范，核对图纸和参数，编排工序。',
        instructions: '引用厂内规范的具体条款核对工艺参数，确认后回填工艺卡。只查阅资料，不执行入库。',
        resourceIds: ['knowledge-process', 'tool-process-parameters'],
      },
      {
        id: 'assistant-library', userId: 'lin', scope: 'personal', allowedUserIds: [],
        name: '资料维护助理', icon: 'smiling-bot', description: '维护厂内工艺规范，整理并收录文档、网页和文本。',
        instructions: '先检索现有规范并比对版次，核对来源、标题和内容，确认后将资料加入目标库。',
        resourceIds: ['knowledge-process'],
      },
      ...makeSampleSharedAssistants(),
      makeSampleTenderAssistant(),
      makeSampleEtDesignAssistant(),
    ],
    resources, files, workspaceFolders, conversations, employees, threads, tasks, workbenches,
  }
  addOrganizationUserSamples(state)
  state.users.push(
    { id: organizationUserSamplePrefix + 'lumingzhe', loginName: 'lumingzhe', name: '陆明哲', role: 'developer', department: '产品研发部', departmentId: 'department-product', title: '插件开发工程师', initials: '陆', status: 'active' },
    { id: organizationUserSamplePrefix + 'shenzhixia', loginName: 'shenzhixia', name: '沈知夏', role: 'developer', department: '产品研发部', departmentId: 'department-product', title: 'Agent 开发工程师', initials: '沈', status: 'active' },
  )
  addRoleSamples(state)
  for (const [index, user] of state.users.entries()) {
    user.roleAssignedAt ??= '2026-12-01T09:00:00+08:00'
    user.mobile = `1380000${1001 + index}`
    user.email = `${user.id.replace(organizationUserSamplePrefix, '')}@example.com`
  }
  addAssistantCatalogSamples(state)
  addResourceCatalogSamples(state)
  // 只在新建演示环境时模拟下发。目录升级和助理编辑均不补授工具。
  for (const tool of state.resources) {
    if (tool.type !== '工具' || !tool.id.startsWith(toolCatalogSamplePrefix)
      || tool.risk !== '常规' || tool.status !== '可用') continue
    tool.allowedUserIds = [...memberIds]
    tool.grants = memberIds.map(id => ({ subject: 'member', id, permission: 'use' }))
  }
  addResourcePermissionSamples(state)
  addConversationHistorySamples(state)
  addPluginPackageSamples(state)
  addCadSample(state)
  addBusinessAssetImportSamples(state)
  // 插件包、业务资产和 MCP 专项演示仍需各自的底层连接。
  for (const connection of state.organizationConnections) {
    if (connection.type === '模型') continue
    const index = connectorDirectorySampleIds.indexOf(connection.id)
    connection.connectorSample = index < 0 ? 'dependency' : index
  }
  for (const assistant of state.assistants) assistant.disabledCapabilityIds = []
  for (const resource of state.resources) {
    if (resource.type === '技能') seedSkillPackage(resource)
    if (resource.type !== '模型') continue
    if (resource.scope !== 'organization' && resource.status === '可用' && !resource.personalEndpoint) {
      resource.personalEndpoint = 'https://personal-models.example.com/v1'
      resource.modelProtocol = 'openai-chat'
      resource.personalCredentialRef = `sample-credential-${resource.id}`
    }
    if (resource.modelIdentifier) continue
    resource.modelIdentifier = /^[A-Za-z0-9._-]+$/.test(resource.name) ? resource.name.toLowerCase()
      : resource.id.replace(/^(demo|sample-catalog)-model-/, '')
  }
  return state
}

function addRoleSamples(state: PlatformState) {
  const examples: [string, string, string, ManagementPermission[], string[]][] = [
    ['role-resource', '资源管理员', '配置企业资源，向个人、部门或用户分组分配和撤回资源使用权。', resourceMenus.map(item => item.id), ['product-1', 'delivery-2']],
    ['role-hr', '人事管理员', '维护部门、普通用户账号和用户分组。', ['members', 'groups'], ['hr-1', 'hr-2']],
    ['role-maintenance', '平台运维人员', '安装和升级插件，导入业务资产包。', ['platform', 'assets'], ['delivery-1']],
    ['role-knowledge', '知识管理员', '管理企业知识库的使用和编辑授权。', ['knowledge'], []],
  ]
  for (const [id, name, description, managementPermissions, users] of examples) {
    const enabled = id !== 'role-knowledge'
    const version = id === 'role-resource' ? 2 : 1
    state.organizationRoles.push({ id, name, description, kind: 'management', systemRole: 'member',
      enabled, managementPermissions, capabilityIds: [], version })
    const members = state.users.filter(member => users.some(key => member.id === organizationUserSamplePrefix + key))
    const at = '2026-12-11T10:15:00+08:00'
    for (const member of members) {
      state.organizationRoleAssignments.push({ memberId: member.id, roleId: id, capabilityIds: [], version })
      member.roleAssignedAt = at
    }
    const target = { targetId: id, target: name, targetType: 'role' as const, actor: '林知远' }
    state.organizationChanges.unshift({ ...target, id: id + '-created', at: '2026-12-10T09:30:00+08:00',
      action: '新建角色', before: '无', after: id === 'role-resource' ? '助理、模型、技能、MCP、知识、工具、连接器'
        : id === 'role-hr' ? '用户管理、用户分组' : id === 'role-maintenance' ? '插件管理、资源包管理' : '知识' })
    if (members.length) state.organizationChanges.unshift({ ...target, id: id + '-assigned', at, action: '分配角色',
      before: organizationRoleLabels.member, after: members.map(member => member.name).join('、'), relatedIds: members.map(member => member.id) })
    if (!enabled) state.organizationChanges.unshift({ ...target, id: id + '-disabled', at, action: '停用角色', before: '已启用', after: '已停用' })
    if (version === 2) state.organizationChanges.unshift({ ...target, id: id + '-updated', at: '2026-12-13T14:20:00+08:00',
      action: '调整菜单权限', before: '', after: '资源扩展、工作台' })
  }
}
