import type { PlatformState, Resource } from './platform'
import { organizationUserSamplePrefix } from './organizationUserSample'
import { makeToolCatalogSamples } from './toolCatalogSample'

const sampleVersion = 4

interface MemberExample {
  id: string
  ownerId: string
  assistant: string
  skill: string
  model: string
  description: string
  instructions: string
}

const memberExamples: readonly (MemberExample & { recipientId: string })[] = [
  {
    id: 'business-review', ownerId: 'sample-user-hq-1', recipientId: 'sample-user-corporate-1',
    assistant: '经营例会准备助理', skill: '经营指标变动归纳', model: '经营月报模型（个人）',
    description: '根据月度经营材料汇总指标变动和待确认事项。',
    instructions: '按指标、上期值、本期值和变化原因整理。缺少统计口径时列出待补资料。',
  },
  {
    id: 'finance-reconciliation', ownerId: 'sample-user-finance-1', recipientId: 'sample-user-finance-2',
    assistant: '月末对账助理', skill: '往来账差异明细', model: '账务对照模型（个人）',
    description: '整理账簿与往来明细间的未达项，并形成对账说明。',
    instructions: '按凭证号与日期比对借贷记录，保留差额及来源。对缺少依据的条目单独列出。',
  },
  {
    id: 'recruiting-handover', ownerId: 'sample-user-hr-1', recipientId: 'sample-user-hr-2',
    assistant: '招聘流程交接助理', skill: '招聘进度清单', model: '人事材料整理模型（个人）',
    description: '将岗位进度、面试安排和未完成事项整理成内部交接清单。',
    instructions: '按岗位统计流程阶段，列出下一步和负责人。交接摘要只保留与安排有关的信息。',
  },
  {
    id: 'release-readiness', ownerId: 'sample-user-product-1', recipientId: 'sample-user-product-2',
    assistant: '产品发布准备助理', skill: '版本发布条件核对', model: '版本说明模型（个人）',
    description: '汇总版本变更、验收结果和发布前的待关闭事项。',
    instructions: '逐条对应需求版本和验收记录，区分影响上线的问题与可继续跟进的事项。',
  },
  {
    id: 'plugin-check', ownerId: 'sample-user-lumingzhe', recipientId: 'sample-user-shenzhixia',
    assistant: '插件联调助理', skill: '插件依赖检查', model: '插件开发模型（个人）',
    description: '根据插件清单和调试日志，整理依赖缺失和入口异常。',
    instructions: '核对入口、依赖版本和所需权限，逐项列出日志依据和复现步骤。',
  },
  {
    id: 'agent-evaluation', ownerId: 'sample-user-shenzhixia', recipientId: 'sample-user-lumingzhe',
    assistant: '助理评测助手', skill: '对话用例复核', model: '助理评测模型（个人）',
    description: '对照预期结果，检查测试会话的回复与工具调用。',
    instructions: '按用例记录预期结果和实际结果，列出有差异的对话轮次与待复测项。',
  },
  {
    id: 'drawing-issue', ownerId: 'sample-user-design-1', recipientId: 'sample-user-design-2',
    assistant: '图纸变更说明助理', skill: '图纸变更条目整理', model: '工程规范对照模型（个人）',
    description: '从图纸版本和评审记录中提取变更位置、原因和影响。',
    instructions: '使用图号与版本定位变更，列出受影响图纸和需复核的配套材料。',
  },
  {
    id: 'project-milestones', ownerId: 'sample-user-projects-1', recipientId: 'sample-user-projects-2',
    assistant: '项目里程碑跟进助理', skill: '阶段交付物盘点', model: '交付验收模型（个人）',
    description: '整理阶段节点、交付责任人和有延期风险的交付物。',
    instructions: '按里程碑归集交付物，核对计划日期、当前状态与验收依据。',
  },
  {
    id: 'channel-review', ownerId: 'sample-user-sales-1', recipientId: 'sample-user-sales-2',
    assistant: '渠道经营复盘助理', skill: '渠道机会归类', model: '市场资料归纳模型（个人）',
    description: '汇总渠道机会、客户反馈和下一轮需要推进的事项。',
    instructions: '按机会阶段和需求主题分组，分别记录已确认信息和跟进计划。',
  },
  {
    id: 'operations-handover', ownerId: 'sample-user-operations-1', recipientId: 'sample-user-operations-2',
    assistant: '运营值班交接助理', skill: '值班异常交接', model: '运营交接模型（个人）',
    description: '整理本班异常、处理进度及下一班需要接手的工作。',
    instructions: '按事件编号和影响范围整理，给出当前结论以及需要下一班核实的条目。',
  },
  {
    id: 'supplier-qualification', ownerId: 'sample-user-procurement-1', recipientId: 'sample-user-procurement-2',
    assistant: '供应商准入复核助理', skill: '供应商证照核对', model: '供应商材料复核模型（个人）',
    description: '核对准入清单、资质证照及待补充的供应商材料。',
    instructions: '用材料清单逐项对照证照、有效期和签发主体，注明需要人工复核的项目。',
  },
  {
    id: 'quality-acceptance', ownerId: 'sample-user-quality-1', recipientId: 'sample-user-quality-2',
    assistant: '来料异常复核助理', skill: '来料复检记录整理', model: '质检记录比对模型（个人）',
    description: '梳理异常批次、抽检结果和复检安排。',
    instructions: '按批次记录初检与复检结果、判定依据和遗留问题。保留原始记录编号。',
  },
  {
    id: 'customer-commitments', ownerId: 'zhou', recipientId: 'sample-user-service-1',
    assistant: '客户承诺事项跟进助理', skill: '回访承诺清单', model: '客户回访整理模型（个人）',
    description: '把回访中的答复、承诺和待补材料归入跟进清单。',
    instructions: '按工单号记录答复和截止时间，标出仍须与客户确认的承诺。',
  },
  {
    id: 'service-escalation', ownerId: 'song', recipientId: 'zhou',
    assistant: '跨班组升级协调助理', skill: '升级工单影响核对', model: '工单交接模型（个人）',
    description: '汇总待升级的工单、业务影响和后续责任班组。',
    instructions: '按影响等级列出升级理由、已有处置和接手班组，保留需确认的排期。',
  },
]

const additionalMemberExamples = [
  ['lin', '发布变更复核', '核对版本清单、灰度范围和回滚条件，归纳待确认的发布风险。'],
  ['sample-user-hq-2', '决议跟办', '按决议编号汇总责任人、承诺期限和最新反馈。'],
  ['sample-user-corporate-1', '跨部门事项协调', '梳理待协调事项、负责部门、依赖和下一个确认节点。'],
  ['sample-user-corporate-2', '制度版本对照', '逐条比较制度修订内容，标注生效日期和受影响的流程。'],
  ['sample-user-hr-2', '入职交接', '按入职日核对授权、培训和交接待办，标记待完成的事项。'],
  ['sample-user-admin-services-1', '会务筹备', '检查会议室、设备、参会名单和会前材料的准备状态。'],
  ['sample-user-admin-services-2', '档案归档验收', '按卷宗编号核对目录、文件版本和签收记录。'],
  ['sample-user-finance-2', '预算执行核对', '比对预算与实际支出，列出超预算项和差异依据。'],
  ['sample-user-finance-3', '费用归因', '按成本中心归纳费用变化，将异常项关联到原始凭证。'],
  ['sample-user-delivery-1', '交付批次核对', '按交付批次核对材料齐备性、验收口径和遗留问题。'],
  ['sample-user-delivery-2', '试用反馈归纳', '按场景整理试用反馈，将重复问题归并并列出复现条件。'],
  ['sample-user-delivery-3', '交付排期协调', '对照合同节点和团队排期，记录冲突与协调方案。'],
  ['sample-user-product-2', '研发变更交接', '按模块记录接口变化、兼容范围和回归项。'],
  ['sample-user-product-3', '测试覆盖复核', '将需求与测试用例对应，标注漏测项和待确认边界。'],
  ['sample-user-design-2', '结构会审准备', '按构件编号整理图纸、碰撞问题和待复核尺寸。'],
  ['sample-user-design-3', '设计评审意见归并', '汇总各轮设计意见，区分已关闭项与待修订项。'],
  ['sample-user-projects-2', '现场交付复核', '核对现场签收、缺件与验收结论，标记需补齐的材料。'],
  ['sample-user-projects-3', '项目文控交接', '按文档编号和版本检查受控目录及签发记录。'],
  ['sample-user-customer-1', '客户续约跟进', '整理续约意向、关键时间点和已沟通的服务事项。'],
  ['sample-user-customer-2', '市场线索复盘', '按来源归并线索，核对转化阶段和跟进结果。'],
  ['sample-user-sales-2', '渠道资料交接', '核对渠道联系人、报价版本和需要交接的承诺。'],
  ['sample-user-service-1', '售后排班交接', '按班次梳理开放工单、负责人和预计处理时间。'],
  ['sample-user-service-2', '客户回访整理', '整理反馈结论、客户待确认项和下一次联系安排。'],
  ['sample-user-service-3', '现场维修复查', '对照设备与备件编号，核对维修结论和现场复查结果。'],
  ['sample-user-operations-2', '流程变更复核', '比较流程改动前后的责任和校验条件，列出受影响的环节。'],
  ['sample-user-procurement-2', '投标补件跟进', '按提交要求核对缺项、负责人和招标截止时间。'],
  ['sample-user-quality-2', '验收整改跟进', '分类列出验收问题、整改记录和重新验证的结果。'],
] as const

type PublicModelSample = Pick<Resource, 'name' | 'description' | 'modelCategory'> & { id: string; departmentId?: string }

const publicModels: readonly PublicModelSample[] = [
  { id: 'corporate-brief', name: '综合事务问答模型', modelCategory: 'chat', departmentId: 'department-corporate', description: '整理制度问答和日常行政指引。' },
  { id: 'finance-analysis', name: '财务表格分析模型', modelCategory: 'chat', departmentId: 'department-finance', description: '比较对账数据并定位口径差异。' },
  { id: 'delivery-document', name: '项目资料审阅模型', modelCategory: 'chat', departmentId: 'department-delivery', description: '汇总项目技术资料中的验收要求和变更事项。' },
  { id: 'customer-service', name: '客户服务问答模型', modelCategory: 'chat', departmentId: 'department-customer', description: '根据工单摘要起草服务回复和回访问题。' },
  { id: 'operations-analysis', name: '运营台账分析模型', modelCategory: 'chat', departmentId: 'department-operations', description: '归纳运营台账中的指标异常和待跟进事项。' },
  { id: 'archive-embedding', name: '制度归档向量模型', modelCategory: 'embedding', description: '为制度文档和业务手册生成检索向量。' },
  { id: 'sales-transcript', name: '客户回访录音转写', modelCategory: 'voice', departmentId: 'department-sales', description: '将回访录音转为文字，供销售人员核对。' },
  { id: 'interview-transcript', name: '访谈录音转写模型', modelCategory: 'voice', departmentId: 'department-hr', description: '将模拟访谈录音转写成可编辑文本。' },
  { id: 'supplier-routing', name: '供应商来件分类模型', modelCategory: 'decision', description: '按来件内容提供采购归类与分派建议。' },
]

const departmentTools = [
  { id: 'meeting-document-check', name: '经营会议材料核对', description: '按议题检查会前材料的编号和版本。', departments: ['department-hq'] },
  { id: 'archive-file-check', name: '归档文件命名检查', description: '按档案目录的命名规则标出需要更正的文件。', departments: ['department-corporate', 'department-hr', 'department-admin-services'] },
  { id: 'budget-ledger-check', name: '预算台账字段校验', description: '核对预算表的成本中心、期间和金额字段。', departments: ['department-finance'] },
  { id: 'delivery-document-check', name: '交付文档版本比对', description: '核对交付清单与文档版本，标出版本不一致的条目。', departments: ['department-delivery', 'department-product', 'department-design', 'department-projects'] },
  { id: 'service-ticket-check', name: '服务工单编号校验', description: '检查工单编号格式并标出重复项。', departments: ['department-customer', 'department-sales', 'department-service'] },
  { id: 'inspection-table-check', name: '验收记录字段核对', description: '检查验收记录中的批次、抽检结果和签收日期。', departments: ['department-operations', 'department-procurement', 'department-quality'] },
]

export function addResourceCatalogSamples(state: PlatformState) {
  if (state.resourceCatalogSampleVersion >= sampleVersion) return false

  const activeUsers = new Set(state.users.filter(user => user.status !== 'disabled').map(user => user.id))
  const resourceIds = new Set(state.resources.map(item => item.id))
  const assistantIds = new Set([...state.assistants, ...(state.retiredAssistants ?? [])].map(item => item.id))
  const departmentIds = new Set(state.organizationDepartments.map(item => item.id))
  const modelConnection = state.organizationConnections.find(item => item.id === 'connection-demo-discovery-models' && item.type === '模型')

  function addResource(resource: Resource) {
    if (resourceIds.has(resource.id)) return false
    state.resources.push(resource)
    resourceIds.add(resource.id)
    return true
  }

  function addResourceWithMemberGrants(resource: Omit<Resource, 'allowedUserIds' | 'grants'>, recipients: string[]) {
    if (!addResource({
      ...resource, allowedUserIds: [...recipients],
      grants: recipients.map(id => ({ subject: 'member', id, permission: 'use' })),
    })) return
    for (const id of recipients) {
      const grants = state.organizationDirectGrants[id]
      if (grants && !grants.includes(resource.id)) grants.push(resource.id)
    }
  }

  function addTool(id: string, name: string, description: string, recipients: string[]) {
    addResourceWithMemberGrants({
      id: `sample-catalog-tool-${id}`, toolIdentifier: id.replaceAll('-', '_'), name, description, type: '工具', scope: 'organization', ownerId: 'org',
      status: '可用', risk: '常规',
    }, recipients)
  }

  function addMemberResources(example: MemberExample, recipients: string[]) {
    const skillId = `sample-catalog-skill-${example.id}`
    addResource({
      id: skillId, name: example.skill, description: example.description, skillInstructions: example.instructions,
      type: '技能', scope: recipients.length ? 'shared' : 'personal', ownerId: example.ownerId,
      allowedUserIds: recipients, status: '可用',
    })
    const modelId = `sample-catalog-personal-model-${example.id}`
    addResource({
      id: modelId, name: example.model, description: example.description,
      type: '模型', modelCategory: 'chat', scope: 'personal', ownerId: example.ownerId, allowedUserIds: [], status: '可用',
      modelIdentifier: example.id, modelProtocol: 'openai-chat', personalEndpoint: 'https://personal-models.example.com/v1',
      personalCredentialRef: `sample-credential-${example.id}`,
    })
    const assistantId = `sample-catalog-assistant-${example.id}`
    if (assistantIds.has(assistantId)) return
    state.assistants.push({
      id: assistantId, name: example.assistant, description: example.description, instructions: example.instructions,
      userId: example.ownerId, scope: 'personal', allowedUserIds: [...recipients], resourceIds: [skillId],
    })
  }

  if (state.resourceCatalogSampleVersion < 1) {
    for (const example of memberExamples) {
      if (activeUsers.has(example.ownerId)) addMemberResources(example, activeUsers.has(example.recipientId) ? [example.recipientId] : [])
    }

    for (const { id, departmentId, ...model } of publicModels) {
      addResource({
        ...model, id: `sample-catalog-model-${id}`, type: '模型', scope: 'organization', ownerId: 'org', allowedUserIds: [],
        status: modelConnection ? '可用' : '未连接', connectionId: modelConnection?.id, discoverable: false,
        grants: departmentId && departmentIds.has(departmentId) ? [{ subject: 'department', id: departmentId, permission: 'use' }] : [],
      })
    }

    if (activeUsers.has('sample-user-quality-1')) addResource({
      id: 'sample-catalog-skill-archived-inspection', name: '旧版来料验收检查',
      description: '按原版来料验收清单核对历史批次的检查结果。',
      type: '技能', scope: 'personal', ownerId: 'sample-user-quality-1', allowedUserIds: [], status: '可用',
    })
  }

  const demoMembers = state.users.filter(({ id }) => activeUsers.has(id)
    && (id.startsWith(organizationUserSamplePrefix) || ['lin', 'zhou', 'song'].includes(id)))
  const demoUserIds = demoMembers.map(user => user.id)
  if (state.resourceCatalogSampleVersion < 2) {
    const coverageExamples = additionalMemberExamples.filter(([id]) => activeUsers.has(id))
    const recipientsByOwner = new Map<string, string[]>(coverageExamples.map(([id]) => [id, []]))
    // Spread the new shares across the demo roster without changing any saved grants.
    if (coverageExamples.length) {
      for (const [index, recipientId] of demoUserIds.entries()) {
        const exampleIndex = index % coverageExamples.length
        const [ownerId] = coverageExamples[exampleIndex]![0] === recipientId
          ? coverageExamples[(exampleIndex + 1) % coverageExamples.length]!
          : coverageExamples[exampleIndex]!
        if (ownerId !== recipientId) recipientsByOwner.get(ownerId)!.push(recipientId)
      }
    }

    for (const [ownerId, topic, instructions] of coverageExamples) {
      addMemberResources({
        id: `workspace-${ownerId}`, ownerId, assistant: `${topic}助理`, skill: `${topic}清单`, model: `${topic}模型（个人）`,
        description: instructions, instructions,
      }, recipientsByOwner.get(ownerId)!)
    }

    addResourceWithMemberGrants({
      id: 'sample-catalog-model-office-collaboration', name: '办公协作对话模型',
      description: '供演示用户整理工作资料、起草说明及跟进协作事项。',
      type: '模型', modelCategory: 'chat', scope: 'organization', ownerId: 'org',
      status: modelConnection ? '可用' : '未连接', connectionId: modelConnection?.id, discoverable: false,
    }, demoUserIds)
  }

  if (state.resourceCatalogSampleVersion < 3) {
    addTool('collaboration-ids', '协作事项编号校对', '查找重复或格式有误的协作事项编号。', demoUserIds)
    for (const { id, name, description, departments } of departmentTools) {
      const recipients = demoMembers.filter(member => member.departmentId && departments.includes(member.departmentId))
      addTool(id, name, description, recipients.map(member => member.id))
    }
    // Give colleagues different extras while leaving each person one of these tools without access.
    const orderedDemoUserIds = [...demoUserIds].sort()
    addTool('table-column-order', '表格列顺序校验', '标出与模板列顺序不一致的位置。',
      orderedDemoUserIds.filter((_, index) => index % 2 === 0))
    addTool('date-format-audit', '日期字段格式校验', '找出日期格式不一致或缺少值的字段。',
      orderedDemoUserIds.filter((_, index) => index % 2 === 1))
  }

  if (state.resourceCatalogSampleVersion < 4) {
    for (const tool of makeToolCatalogSamples()) addResource(tool)
  }

  state.resourceCatalogSampleVersion = sampleVersion
  return true
}
