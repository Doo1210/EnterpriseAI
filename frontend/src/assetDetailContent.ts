import { assetUsageGuidance, capabilityExtensionDirectories, type AssetType, type DiscoverableAsset } from '@/assetAccess'
import { mcpOperations, type ConnectorTool } from '@/connectorTools'
import { mcpTransportLabels } from '@/mcpConnection'
import type { AdminConnection } from '@/stores/organizationAdminData'
import type { Resource } from '@/stores/platform'

export const connectionModes = { member: '成员本人身份', organization: '组织共享身份', none: '无需凭据', environment: '环境配置' } as const

export interface AssetDetailFact {
  label: string
  value: string
}

interface AssetDetailEntry {
  title: string
  text: string
  meta?: string
  paragraphs?: { heading: string; body: string }[]
}

export type KnowledgeDocument = AssetDetailEntry

export interface AssetDetailSection {
  title: string
  description?: string
  columns?: string[]
  rows?: string[][]
  entries?: AssetDetailEntry[]
  steps?: string[]
  code?: string
}

export function connectorIdentityFacts(item: { id: string; type: string }): AssetDetailFact[] {
  return [
    { label: '类型', value: '连接器' },
    { label: '接入类型', value: item.type },
    { label: '实例标识', value: item.id },
  ]
}

export function connectorToolSection(tools: ConnectorTool[]): AssetDetailSection {
  return {
    title: '工具列表',
    description: tools.length ? '演示工具清单' : '暂无已登记的工具。',
    entries: tools.map(([title, text, parameters]) => ({ title, text, meta: parameters ? `参数：${parameters}` : undefined })),
  }
}

// 只传入当前查看范围可查阅的连接。成员共享的个人服务只展示工具和使用说明。
export function connectorDetailSections({ category, connection, memberId, personal, tools }: {
  category?: string; connection?: AdminConnection; memberId?: string; personal?: boolean; tools?: ConnectorTool[]
}): AssetDetailSection[] {
  if (personal) {
    const toolList = connectorToolSection(tools ?? [])
    if (!connection) return [toolList,
      { title: '使用说明', description: '可在个人助理中引用此服务。连接配置和凭据由服务归属人维护。' }]
    const { endpoint, mcpConfig, checks, lastCheckedAt } = connection
    const probe = lastCheckedAt ? checks?.[0] : undefined
    return [{ title: '连接配置', entries: [
      { title: '连接方式', text: mcpTransportLabels[mcpConfig?.transport ?? 'http'] },
      mcpConfig?.transport === 'stdio' ? { title: '启动程序', text: mcpConfig.command } : { title: '服务地址', text: endpoint },
      ...(probe ? [{ title: '最近检测', text: probe.message }] : []),
    ] }, toolList]
  }
  const sections: AssetDetailSection[] = [
    { title: '支持范围', entries: [{ title: '接入类型', text: category ?? '按组织接入配置确定' }] },
  ]
  if (tools) {
    sections.push(connectorToolSection(tools))
    if (connection) {
      const name = connection.id.startsWith('connection-demo-') || connection.id === 'connection-business'
        ? connection.name.replace(/（演示）$/, '') : connection.name
      let state: string = connection.status
      if (state === '正常') {
        if (memberId && connection.credentialMode === 'member' && !connection.memberCredentialRefs?.[memberId]) state = '需配置本人凭据'
        if (connection.credentialMode === 'organization' && !connection.credentialRef) state = '待管理员配置'
      }
      sections.push({ title: '相关连接', columns: ['连接名称', '状态', '调用身份'],
        rows: [[name, state, connectionModes[connection.credentialMode ?? 'environment']]] })
      if (connection.mcpConfig?.transport === 'stdio') {
        if (!memberId) sections.push({ title: '启动程序', description: connection.mcpConfig.command })
      } else if (connection.endpoint) sections.push({ title: '接入地址', description: connection.endpoint })
    } else sections.push({ title: '相关连接', description: '当前没有可查看的连接。' })
  }
  sections.push({ title: '开通与使用', steps: ['由管理员配置连接、完成检测并开放具体实例的使用权。', '需要成员身份时，通过「绑定本人凭据」补齐本人身份。', '在助理配置中绑定已就绪的实例；具体业务操作仍受原系统权限约束。'] })
  return sections
}

export function skillResourceSections(resource: Resource, canReadOriginal: boolean): AssetDetailSection[] {
  if (!canReadOriginal) return [{ title: '使用方式', description: assetUsageGuidance.技能 }]
  return [
    { title: '使用指令', code: resource.skillInstructions || '尚未填写技能指令。' },
    ...(resource.skillFiles?.length ? [{ title: '参考资料', entries: resource.skillFiles.map(file => ({
      title: file.name, text: file.encoding === 'base64' ? '已保留二进制附件，当前提供文件名。' : file.content,
    })) }] : []),
    ...(resource.skillMetadata ? [{ title: '附带元数据 · 只读', code: JSON.stringify(resource.skillMetadata, null, 2) }] : []),
  ]
}

interface DirectoryAsset {
  id: string
  name: string
  description: string
  discover?: boolean
  overview: AssetDetailSection[]
  sections: AssetDetailSection[]
}

export const knowledgeDirectoryAssets: Record<'ontology' | 'workflow', DirectoryAsset[]> = {
  ontology: [
    {
      id: 'project-delivery', name: '项目交付本体', description: '关联项目、交付物和评审记录，支持从交付物追溯评审结论。',
      overview: [{ title: '适用查询', entries: [
        { title: '待评审交付物', text: '按项目和交付阶段查看待审文件，核对责任人与计划日期。' },
        { title: '评审结论溯源', text: '从某个交付物版本查到对应评审意见与处理结果。' },
      ] }],
      sections: [
        { title: '对象类型', columns: ['对象', '主键', '业务字段'], rows: [
          ['项目', 'project_code', '项目名称、组织、交付阶段'], ['交付物', 'deliverable_id', '文件类别、版本、责任人、验收状态'],
          ['评审记录', 'review_id', '对应版本、评审人、结论、处理时间'],
        ] },
        { title: '关联关系', columns: ['起点', '关系', '终点', '基数'], rows: [
          ['项目', '包含', '交付物', '一对多'], ['交付物', '接受', '评审记录', '一对多'],
        ] },
        { title: '查询路径', steps: ['按项目编号定位项目。', '筛选交付阶段与文件版本。', '沿评审关系查看对应版本的结论。'] },
      ],
    },
    {
      id: 'equipment-maintenance', name: '设备维保本体', description: '追踪设备、部件和维保工单，了解检修措施及未关闭问题。',
      overview: [{ title: '适用查询', entries: [{ title: '按设备追溯', text: '查看设备关联的部件、换件信息及重复故障。' }] }],
      sections: [
        { title: '对象类型', columns: ['对象', '主键', '业务字段'], rows: [
          ['设备', 'equipment_code', '所在产线、责任班组'], ['部件', 'part_code', '规格、装配位置'], ['维保工单', 'ticket_id', '故障分类、换件记录、处理状态'],
        ] },
        { title: '关联关系', columns: ['起点', '关系', '终点', '基数'], rows: [['设备', '包含', '部件', '一对多'], ['设备', '产生', '维保工单', '一对多']] },
        { title: '常用查询', steps: ['按设备编号查找设备。', '筛选近一周期未关闭的工单。', '通过部件编号核对相关换件记录。'] },
      ],
    },
    {
      id: 'procurement-materials', name: '采购物料本体', description: '关联物料、规格、供应商与采购合同。', discover: true, sections: [],
      overview: [
        { title: '覆盖对象', columns: ['对象', '覆盖范围'], rows: [['物料与规格', '物料编号、单位、规格'], ['供应商与合同', '供货关系、采购约定与有效期']] },
        { title: '适用查询', steps: ['按规格查找可供货的供应商。', '追溯对应采购合同及有效范围。'] },
      ],
    },
    {
      id: 'service-tickets', name: '服务工单本体', description: '关联客户、工单、责任人和处理记录。', discover: true, sections: [],
      overview: [
        { title: '覆盖对象', columns: ['对象', '覆盖范围'], rows: [['客户与工单', '客户标识、受理渠道、问题类型'], ['处理记录', '交接节点、责任人、关闭结论']] },
        { title: '适用查询', steps: ['查询某个客户的未处理工单。', '回溯交接人及最后一次处理记录。'] },
      ],
    },
  ],
  workflow: [
    {
      id: 'knowledge-ingestion', name: '知识入库流程', description: '提交资料并校验后写入知识目录。',
      overview: [{ title: '运行条件', entries: [
        { title: '触发', text: '成员提交新资料并指定归属知识库。' }, { title: '产出', text: '可检索的知识条目、归属目录和入库记录。' },
      ] }],
      sections: [
        { title: '流程步骤', columns: ['节点', '处理内容', '转向'], rows: [
          ['收件', '登记标题、版本和归属', '进入内容校验'], ['内容校验', '核对文件格式、命名和重复项', '通过时提交入库，不通过时退回补充'],
          ['更新目录', '保存内容、来源和版本编号', '生成入库记录'],
        ] },
        { title: '输入与产出', columns: ['字段', '方向', '规则'], rows: [['文件及归属知识库', '输入', '必须填写'], ['知识条目标识', '产出', '入库成功时生成'], ['退回原因', '产出', '校验失败时记录']] },
      ],
    },
    {
      id: 'knowledge-review', name: '知识更新审核', description: '让知识负责人核对变更材料后发布新版。',
      overview: [{ title: '运行条件', entries: [
        { title: '触发', text: '维护者发起知识变更并附上差异说明。' }, { title: '产出', text: '新版知识与审核结论。' },
      ] }],
      sections: [
        { title: '流程步骤', columns: ['节点', '职责', '处理规则'], rows: [
          ['发起变更', '维护者', '附上变更说明和待审版本'], ['负责人审核', '知识负责人', '比对影响范围，通过或退回'], ['发布', '维护者', '记录审核结论并更新生效版本'],
        ] },
        { title: '分支规则', entries: [{ title: '退回补充', text: '保留原条目和当前版本，记录缺失材料或待修订内容。' }, { title: '审批通过', text: '通知知识库维护者，待发布后提供新版引用。' }] },
      ],
    },
    {
      id: 'delivery-archive', name: '交付资料归档', description: '按清单收齐项目材料，通过校验后写入归档目录。', discover: true, sections: [],
      overview: [{ title: '所需材料', entries: [{ title: '输入', text: '项目编号、交付清单、已定版文件。' }, { title: '产出', text: '带完整性结论的归档清单。' }] }, { title: '流程梗概', steps: ['收集材料', '校验文件与版本', '登记归档结果'] }],
    },
    {
      id: 'policy-notice', name: '规范变更通知', description: '识别规范变更涉及的项目并通知相关成员。', discover: true, sections: [],
      overview: [{ title: '所需材料', entries: [{ title: '输入', text: '规范版本、变更说明和适用范围。' }, { title: '产出', text: '受影响项目及通知对象清单。' }] }, { title: '流程梗概', steps: ['登记规范变更', '核验项目适用范围', '整理并发送通知'] }],
    },
  ],
}

export function knowledgeDirectoryItems(kind: 'ontology' | 'workflow', search: string, discover = false) {
  const term = search.trim().toLowerCase()
  return knowledgeDirectoryAssets[kind].filter(item => {
    if (!!item.discover !== discover) return false
    if (!term) return true
    const values = [...item.overview, ...item.sections].flatMap(section => [
      section.description, ...(section.rows ?? []).flat(), ...(section.steps ?? []),
      ...(section.entries ?? []).flatMap(entry => [entry.title, entry.text, entry.meta]),
    ])
    return [item.name, item.description, ...values].join(' ').toLowerCase().includes(term)
  }).map(item => {
    if (item.discover) return { ...item, summary: '目录模板' }
    if (kind === 'workflow') {
      const steps = item.sections.find(section => section.title === '流程步骤')?.rows?.length ?? 0
      return { ...item, summary: `${steps} 个步骤` }
    }
    const objects = item.sections.find(section => section.title === '对象类型')?.rows?.length ?? 0
    const relations = item.sections.find(section => section.title === '关联关系')?.rows?.length ?? 0
    return { ...item, summary: `${objects} 类对象 · ${relations} 种关系` }
  })
}

export const assistantExtensionInstances = new Map(capabilityExtensionDirectories.flatMap(extension =>
  knowledgeDirectoryAssets[extension.id].filter(item => !item.discover).map(({ id, name, description }) => {
    const bindingId = `${extension.id}:${id}`
    return [bindingId, { id: bindingId, extensionId: extension.id, entryId: id, type: extension.directoryName, name, description }] as const
  }),
))

const deliveryDocuments: AssetDetailEntry[] = [
  {
    title: '设计交付前检查', meta: '交付清单 · V2.1',
    text: '交付前按项目清单核对图纸、材料表和评审记录，确认交付包使用已批准的版本。',
    paragraphs: [
      { heading: '图纸一致性', body: '以项目编号与交付范围定位图纸，核对图号、版次、专业及签审状态。图纸目录和实际文件应一一对应，已撤回版次不得混入当前交付包。' },
      { heading: '材料表核对', body: '材料表必须填写物料编码、规格、数量与单位。发现图纸与材料表不一致时，记录图号、页码、物料编码及差异数量，交由责任人确认。' },
      { heading: '缺项处置', body: '在交付清单记录缺项名称、影响范围、补充期限与复核人。资料补齐并复核后，更新清单状态及可定位的归档位置。' },
    ],
  },
  {
    title: '图纸命名与版次', meta: '归档规则 · V1.4',
    text: '文件名由项目号、专业代码、图纸标题和版次组成，便于从归档清单定位。',
    paragraphs: [
      { heading: '名称检查', body: '项目号与目录保持一致，专业代码按项目规定填写。标题使用图纸正式名称，版次与标题栏核对。统一后的命名应可从清单追溯至原图号。' },
      { heading: '版本变更', body: '提交新版时同步更新目录索引与变更说明。保留已审批文件及其签审记录，记录新版替换的交付范围和生效日期。' },
    ],
  },
  {
    title: '评审与归档', meta: '操作规范 · V1.2',
    text: '把评审结论、对应文件和后续责任节点一并归档，保留形成结论的业务依据。',
    paragraphs: [
      { heading: '归档要求', body: '按评审编号保留会议纪要、对应图纸版次、涉及页码和最终处理意见。复核人确认后，将结论随交付清单归档。' },
      { heading: '未关闭事项', body: '单列遗留问题的影响范围、责任人、下一次检查时间及复核入口。保留初次登记和最终关闭记录。' },
    ],
  },
]

const knowledgeDocuments: Record<string, NonNullable<AssetDetailSection['entries']>> = {
  'knowledge-design': deliveryDocuments,
  'knowledge-writing': [
    { title: '客户问题确认', meta: '对外沟通 · V1.2', text: '开头确认客户所述现象和影响范围。区分已查证事实、待确认信息和下一次反馈时间。' },
    { title: '整改进度反馈', meta: '邮件模板 · V1.1', text: '按已完成、处理中、待客户确认三类说明。引用工单编号，并列明后续责任人。' },
  ],
  'demo-knowledge-project-templates': [
    { title: '项目交付清单', meta: '交付模板 · V2.0', text: '每条交付记录包含文件名、版本、责任人、验收状态与签收日期。', paragraphs: [
      { heading: '编制口径', body: '每项交付物使用唯一编号。必交项按合同或评审约定登记，变更交付项时记录调整理由及确认人。' },
      { heading: '签收与跟进', body: '签收人逐份比对文件、清单与版次。需要补交的条目需填写原因、责任人和期限。' },
    ] },
    { title: '阶段验收确认单', meta: '验收模板 · V1.4', text: '列出验收范围、核查依据、遗留问题与约定关闭日期，记录参加方及签字时间。' },
    { title: '项目复盘提纲', meta: '项目模板 · V1.2', text: '按目标和结果对照，解释延期或返工影响，再落实下次交付的改进动作。' },
  ],
  'demo-knowledge-quality-manual': [
    { title: '来料检验登记', meta: '质量手册 · V2.0', text: '登记物料号、供应商及批次，按抽样计划复核尺寸、外观与材料证明。' },
    { title: '异常隔离与复核', meta: '现场流程 · V1.3', text: '异常批次标注隔离状态，填写缺陷描述和复核责任人。复核通过前禁止转入正常库存。' },
  ],
  'demo-mine-assigned-knowledge': deliveryDocuments,
  'demo-mine-assigned-knowledge-reference': [
    { title: '验收准备清单', meta: '验收要求 · V2.0', text: '确认验收范围、交付版本、参与人和验收依据。会前收齐业务确认、质量记录和未结项清单。' },
    { title: '补件与复核', meta: '问题跟踪 · V1.3', text: '关键材料缺失时，记录责任人、最迟补交日期及复核人。补件关闭后在确认单中更新验收状态。' },
    { title: '签收要求', meta: '归档规则 · V1.2', text: '记录签收范围、文件清单与生效日期。未结事项不得以签收替代关闭。' },
  ],
  'demo-mine-assigned-knowledge-handover': [
    { title: '资料分类说明', meta: '目录规范 · V1.1', text: '按项目、组织和业务分类维护资料。归档时保留文档标识、版本、分类和可见范围。' },
    { title: '检索与引用', meta: '使用指引 · V1.4', text: '先用项目编号或文档标题查找，再用业务关键词定位条目。引用时保留资料标题、版本及章节位置。' },
  ],
  'demo-knowledge-process-guides': [
    { title: '装配前条件确认', meta: '作业准备 · V2.2', text: '核对工装、图纸版本、物料数量和批次，记录缺件或替代料。关键条件缺失时暂停并通知负责人。' },
    { title: '装配质量检查', meta: '检验要求 · V1.8', text: '核验装配顺序、固定点和最终检验结果。检查记录关联工单和作业批次。' },
  ],
  'demo-knowledge-service-handbook': [
    { title: '服务工单受理', meta: '受理规程 · V1.5', text: '登记客户、产品编号、故障现象及受影响业务。先区分故障影响和恢复紧迫度，再选择处理组。' },
    { title: '现场恢复与回访', meta: '关闭规范 · V1.2', text: '完成处理后记录恢复验证结果、尚未关闭的问题及下次回访时间。由客户或服务负责人确认关闭。' },
  ],
  'demo-knowledge-purchasing-policies': [
    { title: '供应商准入清单', meta: '采购制度 · V2.0', text: '审核主体资质、服务范围、合规材料和联系人。资格证变更时记录有效范围，并由采购负责人复核。' },
    { title: '报价与审批规则', meta: '采购流程 · V1.6', text: '明确询价的物料规格、交期和含税口径。按审批额度提交对照表及选型理由，保留受影响合同条款。' },
  ],
  'demo-knowledge-project-casebook': [
    { title: '节点延期复盘', meta: '复盘案例 · V1.2', text: '先用计划与实际日期确认偏差，再区分前置任务、资源排期和外部依赖。为每项纠正措施设定验证节点。' },
    { title: '交付件返工分析', meta: '整改跟进 · V1.1', text: '保留问题首次出现时间、发现环节及关联版本。评估修正后的问题复现率，再更新交付前核对清单。' },
  ],
  'demo-mine-shared-knowledge': [
    { title: '服务验收核对表', meta: '交付验收 · V1.5', text: '依据原工单核对目标、处理内容、结果和验证方式。确认客户签收以及尚需跟进的交付材料。' },
    { title: '客户回访提纲', meta: '服务回访 · V1.2', text: '核实修复后运行状态、异常是否再次出现及解决体验。将未解决事项返回原工单跟踪。' },
  ],
  'demo-mine-shared-knowledge-reference': [
    { title: '交付版次复核', meta: '问题案例 · V1.2', text: '设计文件与签审表使用不同版次时，确认最后批准记录，将不一致的文件移出待签收清单。' },
    { title: '缺项补件跟进', meta: '复核记录 · V1.1', text: '将缺项与责任人、截止时间及复核标准形成对照表。待补件完成后重新发布核对结果。' },
  ],
  'demo-mine-shared-knowledge-handover': [
    { title: '多人协作文档规范', meta: '协作指引 · V1.4', text: '共享前明确维护人与成员的查看和编辑权限。记录结构性调整及影响章节，保留最近一次审阅结论。' },
    { title: '文档改版交接', meta: '版本约定 · V1.1', text: '改版时标出替换章节与迁移路径。完成交接后确认新旧链接、沟通对象和生效日期。' },
  ],
}

const personalKnowledgeDocuments: Record<string, AssetDetailEntry[]> = {
  knowledge: [
    { title: '会议纪要模板', meta: '工作模板 · V1.2', text: '按议题记录背景、决定和行动项。每个行动项写明责任人、截止时间及下一次检查节点。' },
    { title: '协作沟通记录', meta: '沟通指引 · V1.1', text: '记录请求背景、目标、所需协助和约定反馈时间。对尚未确认的内容标明依据与跟进人。' },
  ],
  'knowledge-reference': [
    { title: '工作材料核对', meta: '常用规范 · V1.2', text: '对照交付对象和时间范围核对材料。在提交前检查版本、引用位置和涉及的业务权限。' },
    { title: '资料引用记录', meta: '参考资料 · V1.0', text: '为可复用材料保留标题、日期、版本与访问位置。引用时核对出处和适用条件。' },
  ],
  'knowledge-handover': [
    { title: '交接检查项', meta: '交接清单 · V1.3', text: '列出在办事项、已确认节点、业务联系人和已存放材料。明确接手后第一次复核的时间。' },
    { title: '待办移交记录', meta: '交接模板 · V1.0', text: '每条待办注明当前进展、阻塞条件、责任归属与下个动作。接手人核对资料访问后完成确认。' },
  ],
}

interface ToolContract {
  inputs: string[][]
  outputs: string[][]
  errors: string[][]
  example: object
}

const toolContracts: Record<string, ToolContract> = {
  'tool-sheet': {
    inputs: [['table', '表格', '必填·包含列名'], ['group_by', '列名', '选填·分组维度'], ['measures', '字段列表', '必填·待汇总指标']],
    outputs: [['totals', '分组结果'], ['anomalies', '缺失值、异常项和对应行号']],
    errors: [['列不存在', '核对字段名，修正后重新提交'], ['数据为空', '补充明细后再汇总']],
    example: { table: '项目交付台账.xlsx', group_by: '交付阶段', measures: ['交付数量', '逾期数量'] },
  },
  'demo-tool-unit-conversion': {
    inputs: [['value', '数值', '必填'], ['from', '单位', '必填·原单位'], ['to', '单位', '必填·目标单位']],
    outputs: [['value', '换算数值'], ['unit', '目标单位']],
    errors: [['量纲不一致', '选择同类长度、面积或质量单位'], ['单位不识别', '检查单位缩写']], example: { value: 250, from: 'cm', to: 'm' },
  },
  'demo-tool-file-name-check': {
    inputs: [['files', '文件名列表', '必填'], ['rule', '命名模板', '必填·按项目约定']],
    outputs: [['passed', '通过检查的文件数'], ['issues', '问题文件和不符合的命名字段']],
    errors: [['规则缺失', '先选择当前项目的命名约定']], example: { files: ['PRJ104-EL-图纸-R04.pdf'], rule: '项目-专业-标题-版次' },
  },
  'demo-mine-assigned-tool': {
    inputs: [['rows', '台账行', '必填'], ['code_columns', '字段列表', '必填·按当前台账要求']],
    outputs: [['missing', '编码缺失的行号与字段'], ['invalid', '格式不符合要求的编码']],
    errors: [['字段不存在', '确认台账表头和编码列配置']], example: { rows: [{ 行号: 18, 交付物编码: 'PRJ104-D008' }], code_columns: ['交付物编码'] },
  },
  'demo-mine-assigned-tool-files': {
    inputs: [['paths', '交付路径列表', '必填'], ['archive_root', '目录前缀', '必填·相对路径']],
    outputs: [['outside_root', '位于指定归档目录之外的文件'], ['duplicates', '归档路径重复项']],
    errors: [['路径无效', '使用当前工作目录中的相对路径']], example: { paths: ['04-归档/验收单.pdf'], archive_root: '04-归档/' },
  },
  'demo-tool-table-deduplication': {
    inputs: [['rows', '明细列表', '必填'], ['keys', '字段名列表', '必填·组合主键']],
    outputs: [['duplicates', '重复组合及相关行号'], ['summary', '检查行数和重复组数']],
    errors: [['选择字段为空', '指定能区分业务记录的字段']], example: { rows: [{ 图号: 'A-401', 版本: 'R02' }, { 图号: 'A-401', 版本: 'R02' }], keys: ['图号', '版本'] },
  },
  'demo-tool-ledger-columns': {
    inputs: [['headers', '当前表头', '必填'], ['required_headers', '必填列清单', '必填']],
    outputs: [['missing_headers', '缺失列'], ['unexpected_headers', '需核对的其他列']],
    errors: [['表头不可识别', '确认首行是台账列名']], example: { headers: ['物料号', '数量'], required_headers: ['物料号', '单位', '数量'] },
  },
}

const mcpResources: Record<string, string[][]> = {
  'mcp-files': [['工作目录', '目录名称、相对路径和文件类型'], ['文档内容', '已绑定工作目录内可读取的文件']],
  'demo-mcp-project-search': [['项目目录', '项目资料分类及版本'], ['文档摘要', '文档标题、摘要和来源位置']],
  'demo-mcp-document-versions': [['文档版本', '版本编号、更新日期及状态'], ['变更记录', '变更说明、审核状态及来源']],
  'demo-mine-assigned-mcp-collaboration': [['团队计划', '团队、计划日期和负责人'], ['里程碑', '目标时间、完成状态和关联项目']],
}

const skillInstructions: Record<string, AssetDetailSection[]> = {
  'skill-weekly': [
    { title: '本周进展', steps: ['收集本周计划、工作记录和交付结果，按项目归并。', '对照上周承诺，分别列出已完成、进行中和延期的事项。'] },
    { title: '风险与协调', steps: ['说明风险影响、待协调事项和需要支持的时间。', '日期或责任人缺失时标注「待确认」。'] },
    { title: '下周计划', columns: ['事项', '填写要求'], rows: [['主要目标', '列出最重要的三项交付'], ['完成条件', '注明负责人、验收条件和计划日期']] },
  ],
  'skill-summary': [
    { title: '输入材料', entries: [{ title: '待整理文档', text: '使用任务提供的文档、会议纪要或评审记录，保留每份材料的日期与版本。' }, { title: '交付对象', text: '给项目负责人时突出结论和待办，给评审人时补充依据、分歧与待核对条件。' }] },
    { title: '使用指令', steps: ['确认摘要读者、时间范围和资料版本。', '逐份提取原文结论、决定和待办，保留页码或小节。', '合并重复观点。将冲突和缺少依据的内容列入待确认清单。'] },
    { title: '交付结构', columns: ['部分', '内容要求'], rows: [['关键结论', '一条结论配一个出处'], ['行动项', '责任人、截止时间、验收条件'], ['待确认', '标出缺失材料或需要复核的口径']] },
    { title: '参考资料', entries: [
      { title: '摘要清单', meta: 'references/summary-checklist.md', text: '提交摘要前逐条核对结论、数字和责任人。', paragraphs: [
        { heading: '依据核对', body: '数字、时间和责任分工必须能追到原文标题或页码。跨文件口径不一致时，两处出处都要保留。' },
        { heading: '结论分类', body: '将已经确认的决定、讨论中的建议和待补充事实分开记录。若结论只适用于某个版本或时间范围，把条件写进同一条。' },
        { heading: '行动核对', body: '缺少责任人或期限的行动项归入待确认。请勿用推测替原文补齐处置决定。' },
        { heading: '提交前检查', body: '按资料顺序逐条抽查出处，合并重复待办。附件或链接需要额外权限时，标明资料名称与版本，便于收件人沿授权路径查阅。' },
      ] },
      { title: '摘要结构', meta: 'assets/document-summary.md', text: '适合输出摘要、待办与待确认项的三段式模板。', paragraphs: [
        { heading: '关键结论', body: '按业务主题归并。每条按「结论｜适用范围｜资料、版本与原文位置」填写。存在不同口径时，分别列出出处与适用条件。' },
        { heading: '待办事项', body: '每条按「行动｜责任人｜期限｜验收条件」填写。描述验收条件时说明应交付什么、由谁确认。' },
        { heading: '待确认事项', body: '每条按「缺失信息｜需要谁确认｜影响的结论或行动」填写。资料版本冲突时，列明需要确认的生效版本。' },
      ] },
    ] },
  ],
  'demo-skill-delivery-review': [
    { title: '使用指令', steps: ['取得最新图纸、材料清单与评审纪要。', '按图号、专业、数量和版本逐项对照。', '区分必修正缺项和待澄清问题，并附原资料位置。'] },
    { title: '交付结构', columns: ['问题', '对应依据', '跟进字段'], rows: [['版本不一致', '图纸和材料清单版次', '影响范围、责任人'], ['必交资料缺失', '交付清单必填项', '补充材料、期限']] },
    { title: '参考资料', entries: [{ title: '交付核对表', meta: 'assets/delivery-checklist.md', text: '交付提交前按项记录核对结果、依据和待处理问题。', paragraphs: [
      { heading: '图纸版本', body: '用交付清单逐项核对图号、版次和签审状态。图纸目录与正文不一致时，记录两个版次并提交负责人确认。' },
      { heading: '物料对齐', body: '按物料编码核对规格、计量单位和数量。记录差异所在的图纸页码和材料表行号。' },
      { heading: '签收与归档', body: '确认收件人、交付日期和交付范围。将签收记录与最终清单一并归档，未签收材料单列负责人和跟进期限。' },
    ] }] },
  ],
  'demo-mine-assigned-skill': [
    { title: '使用指令', steps: ['归集上周约定的节点和本周实际进展。', '按正常、风险和延期区分里程碑。', '为待协调事项补齐下次更新时间及责任人。'] },
    { title: '交付结构', columns: ['结构', '内容要求'], rows: [['节点', '计划日期、实际状态、偏差说明'], ['趋势', '已关闭问题、本周新增风险'], ['下周安排', '责任归属、最晚处理时间、验收条件']] },
  ],
  'demo-skill-procurement-comparison': [
    { title: '使用指令', steps: ['根据采购清单统一物料、规格、数量和含税口径。', '拆分价格、交付期、付款条件和服务条款。', '单列不可直接比较的缺项并明确询价动作。'] },
    { title: '交付结构', columns: ['维度', '结果'], rows: [['报价', '分项价、合计、税率'], ['履约', '交付期、保修和付款要求'], ['需确认', '来源差异、缺项与对应供应商']] },
  ],
}

// 只在生成演示数据时写入原件，详情、编辑、复制和会话都读取同一份已保存内容。
export function seedSkillPackage(skill: Resource) {
  const example = skillInstructions[skill.id]
  skill.skillSlug ??= skill.id === 'skill-summary' ? 'document-summary' : skill.id === 'skill-weekly' ? 'weekly-report'
    : skill.id.replace(/^(demo-|sample-catalog-)/, '').replace(/^skill-/, '')
  if (skill.skillInstructions !== undefined) return
  const sections = example ?? [
    { title: '执行步骤', steps: ['核对输入材料的范围、日期和来源。', skill.description, '保留原文依据，将信息缺失或有冲突的内容列为待确认项。'] },
  ]
  const blocks: string[] = []
  for (const part of sections) {
    if (part.title === '参考资料') {
      skill.skillFiles = part.entries?.map(entry => ({
        name: entry.meta ?? entry.title,
        content: ['# ' + entry.title, entry.text, ...entry.paragraphs?.map(p => '## ' + p.heading + '\n\n' + p.body) ?? []].join('\n\n'),
      }))
      blocks.push(part.entries?.map(entry => '[' + entry.title + '](' + entry.meta + ')').join(' · ') ?? '')
      continue
    }
    blocks.push('## ' + part.title)
    if (part.entries) blocks.push(part.entries.map(entry => '**' + entry.title + '**　' + entry.text).join('\n\n'))
    if (part.steps) blocks.push(part.steps.map((step, i) => (i + 1) + '. ' + step).join('\n'))
    if (part.columns && part.rows) {
      blocks.push([part.columns, part.columns.map(() => '---'), ...part.rows].map(row => '| ' + row.join(' | ') + ' |').join('\n'))
    }
  }
  skill.skillInstructions = blocks.join('\n\n')
}

const modelTasks: Record<string, [string, string, string]> = {
  'model-deepseek': ['项目问题归纳', '读取近期三份协作记录，按问题、负责人和期限形成清单。', '结论清单、出处、缺失责任人与期限'],
  'demo-model-long-document': ['长文档条款复核', '按技术协议章节核对接口、交付物和验收条款，逐条列出约定和待确认要求。', '章节引用、约定字段、缺失内容、待核对项'],
  'demo-model-visual-document': ['图文资料核查', '结合文字说明和截图，识别表头、关键数据及疑似不一致处。', '资料位置、识别字段、需人工确认的模糊内容'],
  'demo-model-engineering-reasoning': ['工程约束梳理', '从设备条件、空间要求和交付节点中提取限制，区分给定条件与需要补充的假设。', '已知条件、设计约束、待确认项'],
  'demo-model-table-analysis': ['交付台账复核', '比较按月的交付数量与逾期件数，核对口径变化并为异常波动附上原始行。', '分组结果、异常清单、数据依据'],
  'demo-model-code-review': ['代码改动复核', '对照需求和变更列表，按影响文件、预期行为和待验证项归纳改动。', '影响范围、关键变化、验证清单'],
  'demo-mine-assigned-model-kimi': ['资料与图文归纳', '归纳交付文件与图文说明，核对正文和附图间的对应位置。', '文档摘要、引用位置、待确认点'],
}

const resourcePublicGuidance: Record<Extract<AssetType, '模型' | '技能' | '工具' | 'MCP' | '知识' | '可调用服务'>, [string, string, string]> = {
  模型: ['选择条件', '根据资料类型、任务复杂度和对输出的要求选择配置。', '输入可由短指令和已获授权的上下文组成。对关键数字和结论保留复核。'],
  技能: ['适用任务', '适合有固定步骤和可复核交付标准的日常工作。', '准备原资料、输出对象和业务约束。输出应包含可追溯的结论及待确认项。'],
  工具: ['适用任务', '适合边界清晰、输入可明确的查询、校验和计算。', '调用前核对字段、格式和业务范围。异常响应需保留原始数据。'],
  MCP: ['接入条件', '适合需要通过助理统一访问外部数据与工具的场景。', '需具备服务连接和对应业务权限。调用按服务契约和账号身份校验。'],
  知识: ['收录与使用范围', '适合查询规范、流程和业务资料，并在答复中引用来源。', '优先依据生效版本。涉及条款或冲突时请同时核对文档标题、版本与条款位置。'],
  可调用服务: ['接入条件', '适合把已部署的专业处理能力接入助理或业务流程。', '输入和返回遵循服务契约，调用权限由组织接入配置决定。'],
}

export function publicResourceSections(asset: DiscoverableAsset): AssetDetailSection[] {
  if (!(asset.type in resourcePublicGuidance)) return []
  const [title, scenario, boundary] = resourcePublicGuidance[asset.type as keyof typeof resourcePublicGuidance]
  const overview: AssetDetailSection = { title, entries: [{ title: '业务场景', text: modelTasks[asset.id]?.[0] ?? scenario }, { title: '采用条件', text: boundary }] }
  const contract = asset.type === '工具' ? toolContracts[asset.id] : undefined
  if (contract) return [overview, { title: '输入输出概览', entries: [{ title: '输入', text: contract.inputs.map(row => row[1]).join('、') }, { title: '输出', text: contract.outputs.map(row => row[1]).join('、') }] }]
  const deliverables = asset.type === '技能' ? skillInstructions[asset.id]?.find(section => section.title === '交付结构')?.rows : undefined
  if (deliverables) return [overview, { title: '预期交付', columns: ['交付项', '内容范围'], rows: deliverables }]
  const operations = asset.type === 'MCP' ? mcpOperations[asset.id] : undefined
  if (operations) return [overview, { title: '能力范围', steps: operations.map(row => row[1]) }]
  const topics = asset.type === '知识' ? knowledgeDocuments[asset.id] : undefined
  return topics ? [overview, { title: '主题目录', columns: ['文档', '分类与版本'], rows: topics.map(topic => [topic.title, topic.meta ?? '']) }] : [overview]
}

export function knowledgeDocumentsFor(asset: Pick<Resource, 'id' | 'knowledgeDocuments'>): KnowledgeDocument[] {
  const personalGroup = /^demo-mine-personal-(knowledge(?:-reference|-handover)?)-(?:lin|zhou|song)$/.exec(asset.id)?.[1]
  return asset.knowledgeDocuments ?? knowledgeDocuments[asset.id] ?? (personalGroup ? personalKnowledgeDocuments[personalGroup] : undefined) ?? []
}

export function hasKnowledgeContent(asset: Pick<Resource, 'id' | 'knowledgeDocuments'>) {
  return knowledgeDocumentsFor(asset).length > 0
}

export function ownedResourceSections(asset: DiscoverableAsset & Pick<Resource, 'knowledgeDocuments'>): AssetDetailSection[] {
  switch (asset.type) {
    case '模型': return [
      ...(modelTasks[asset.id] ? [{ title: '参考任务', entries: [
        { title: modelTasks[asset.id][0], text: modelTasks[asset.id][1] }, { title: '预期输出', text: modelTasks[asset.id][2] },
      ] }] : []),
      { title: '使用边界', entries: [{ title: '模型规格', text: '上下文长度、输出限制、实际接入参数与许可，以组织登记的发布信息和供应方说明为准。' }, { title: '敏感资料', text: '使用已授权的工作目录与文件，确认模型部署环境允许处理该类资料。' }] },
    ]
    case '技能': return skillInstructions[asset.id] ?? [
      { title: '执行要求', steps: ['明确业务对象、目标和期限。', asset.description || '依据已登记用途整理材料。', '整理交付内容，附上依据和待确认项。'] },
      { title: '交付要求', columns: ['项目', '核对内容'], rows: [['输入材料', '使用当前任务提供的获授权资料'], ['交付物', '涵盖结论、证据和后续行动'], ['复核', '敏感结论由业务负责人确认']] },
    ]
    case '工具': {
      const contract = toolContracts[asset.id]
      return contract ? [
        { title: '输入参数', columns: ['字段', '类型', '约束'], rows: contract.inputs },
        { title: '返回结果', columns: ['字段', '含义'], rows: contract.outputs },
        { title: '参考输入', code: JSON.stringify(contract.example, null, 2) },
        { title: '异常处理', columns: ['情况', '处理方式'], rows: contract.errors },
      ] : [{ title: '调用与复核', steps: ['从助理配置选择该工具。', '核对输入格式、业务范围和所需字段。', '检查返回结果和异常信息，保留原始数据。'] }]
    }
    case 'MCP': return [
      ...(mcpOperations[asset.id] ? [{ title: '工具目录', columns: ['工具', '用途', '参数'], rows: mcpOperations[asset.id] }] : []),
      ...(mcpResources[asset.id] ? [{ title: '可读资源', columns: ['资源', '内容范围'], rows: mcpResources[asset.id] }] : []),
      { title: '连接与使用', steps: ['选择可用的 MCP 连接。', '根据已登记的工具说明提供参数。', '核对返回数据是否处于当前账号的业务范围。'] },
    ]
    case '知识': {
      const documents = knowledgeDocumentsFor(asset)
      return [
        ...(documents.length ? [{ title: '知识文档', entries: documents }] : []),
        { title: '使用与引用', steps: ['在助理配置中选择此知识库。', '按资料标题、章节或业务关键词检索。', '引用结果时注明来源和版本，遇到冲突按业务流程复核。'] },
      ]
    }
    default: return publicResourceSections(asset)
  }
}
