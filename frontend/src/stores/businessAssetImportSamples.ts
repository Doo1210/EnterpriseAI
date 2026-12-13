import { readBusinessAssetPackage } from '@/businessAssetPackage'
import { buildAssetImport } from './businessAssetPlan'
import type { PlatformState } from './platform'

// Keep the historical packages distinct from the five interactive import examples.
const samples = [
  {
    at: '2026-12-12T16:25:00+08:00', id: 'sample-project-acceptance', name: '项目验收资产包', version: '1.2.0',
    description: '对照项目验收清单核实交付材料，汇总缺件和整改事项。',
    agents: [{ id: 'review', name: '验收材料核查助理', description: '检查交付材料是否齐全，生成整改清单。',
      instructions: '按交付批次核对验收清单，列出缺失文件、待补签字和整改负责人。', skills: ['check', 'follow-up'], knowledge: ['criteria'] }],
    skills: [
      { id: 'check', name: '交付附件清点', description: '比对交付目录和验收附件。', instructions: '按文件编号比对清单，标注缺失、重复与版本不一致的附件。' },
      { id: 'follow-up', name: '验收整改台账整理', description: '整理验收遗留事项。', instructions: '按问题编号汇总整改内容、负责人、计划完成日期与复查情况。' },
    ],
    knowledge: [{ id: 'criteria', name: '项目验收依据库', documents: [{ title: '验收材料要求', text: '交付清单、测试报告和验收确认单应标明同一项目编号及交付批次。' }] }],
  },
  {
    at: '2026-12-11T10:12:00+08:00', id: 'sample-equipment-rounds', name: '设备点检资产包', version: '1.0.1',
    description: '按设备编号汇总点检记录和待复核事项。',
    agents: [{ id: 'rounds', name: '设备点检记录助理', description: '整理各班次点检情况。',
      instructions: '从设备台账核对点检记录，按区域汇总已完成、未填写和待复核的项目。', mcps: ['ledger'], knowledge: ['rules'],
      slots: [{ id: 'maintenance', type: '连接器', name: '设备维护系统' }] }],
    knowledge: [{ id: 'rules', name: '设备点检记录规范', documents: [{ title: '班次交接记录', text: '记录设备编号、时间、班次、点检人和复核意见，未填写的项目应单独列出。' }] }],
    mcps: [{ id: 'ledger', name: '设备台账检索 MCP', transport: 'http' }],
  },
  {
    at: '2026-12-10T14:36:00+08:00', id: 'sample-contract-diff', name: '合同条款比对资产包', version: '2.1.0',
    description: '对照合同的两个版本，定位条款变化并保留原文出处。',
    agents: [{ id: 'diff', name: '合同版本比对助理', description: '核对合同修订前后的差异。',
      instructions: '标明版本、条款编号及页码，按新增、删除、变更分别列出原文与修订内容。', skills: ['match'] }],
    skills: [{ id: 'match', name: '合同条款配对', description: '匹配原合同与修订版条款。', instructions: '先按条款编号匹配，再按标题和段落内容核对移位条款，匹配不确定时单独标注。' }],
  },
  {
    at: '2026-12-09T09:48:00+08:00', id: 'sample-stocktake', name: '库存盘点资产包', version: '1.3.0',
    description: '整理分仓盘点结果，核对账面数量与实盘数量。',
    skills: [
      { id: 'merge', name: '分仓盘点表合并', description: '合并多个仓库的盘点表。', instructions: '按仓库、库位、物料编码和批次合并实盘记录，保留原表行号。' },
      { id: 'variance', name: '库存盘盈盘亏汇总', description: '按物料汇总盘点差异。', instructions: '统一计量单位后逐项计算实盘数量与账面数量的差额，分别汇总盘盈和盘亏。' },
    ],
  },
  {
    at: '2026-12-07T15:20:00+08:00', id: 'sample-document-vision', name: '技术文档解析资产包', version: '1.0.0',
    description: '为技术文档中的表格、图注和参数提取提供模型与配套技能。',
    models: [{ id: 'vision', name: '技术文档识读模型', modelIdentifier: 'technical-document-vision', capabilities: ['chat', 'vision'] }],
    skills: [{ id: 'parameters', name: '技术参数表提取', description: '提取技术文档中的参数和单位。', instructions: '按页码和表格编号提取参数、数值、单位和适用条件，模糊内容标记待核对。' }],
  },
  {
    at: '2026-12-05T11:05:00+08:00', id: 'sample-service-callback', name: '售后回访资产包', version: '1.1.0',
    description: '按客户反馈整理服务回访记录和后续跟进清单。',
    agents: [{ id: 'callback', name: '售后回访纪要助理', description: '归纳客户反馈和跟进事项。',
      instructions: '提取工单编号、处理结果和客户反馈，区分客户提出的要求和双方已确认的事项。', knowledge: ['guide'] }],
    knowledge: [{ id: 'guide', name: '客户回访记录指引', documents: [{ title: '回访要点', text: '核对工单编号、处理结果、客户意见与约定回访日期。未确认的问题保留原始描述。' }] }],
  },
]

export function addBusinessAssetImportSamples(state: PlatformState) {
  const admin = state.users.find(user => user.role === 'admin')!
  for (const { at, ...sample } of samples) {
    const pack = readBusinessAssetPackage(JSON.stringify({ ...sample, format: 'ai-worker-package/v1' }))
    let sequence = 0
    let time = Date.parse(at)
    const plan = buildAssetImport({
      id: 'import-' + pack.id, actor: admin.name, source: pack.name + '.zip', pack, values: {}, reuse: {},
    }, {
      makeId: prefix => pack.id + '-' + prefix + '-' + ++sequence,
      nowIso: () => new Date(time += 500).toISOString(),
      slotOptions: () => [],
    })
    let stage = plan.next()
    while (!stage.done) stage = plan.next()
    const { receipt, assistants, resources, connections, changes } = stage.value
    state.businessAssetImports.push(receipt)
    state.assistants.push(...assistants.map(item => ({ ...item, creatorId: admin.id })))
    state.resources.push(...resources)
    state.organizationConnections.push(...connections)
    state.organizationChanges.push(...changes)
  }
}
