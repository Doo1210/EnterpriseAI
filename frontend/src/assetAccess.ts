import type { Resource } from '@/stores/platform'
import type { ModelCategory } from '@/modelConfiguration'

export type ConnectorType = '业务系统' | '业务 API' | '企业消息' | 'MCP'

interface ConnectorCatalogEntry {
  id: string
  type: ConnectorType
  name: string
  description: string
  connectionId?: string
}

interface ConnectorExample extends ConnectorCatalogEntry {
  connectionId: string
  connectionName: string
  endpoint: string
  sampleVersion: number
  preapproved?: boolean
  members?: readonly string[]
}

const allConnectorDemoMembers = ['lin', 'zhou', 'song'] as const
const enterpriseConnectorExamples: (Pick<ConnectorExample, 'type' | 'name' | 'description' | 'members'> & { key: string })[] = [
  { key: 'office-approvals', type: '业务系统', name: 'OA 办公审批', members: allConnectorDemoMembers,
    description: '查询请假、用印和采购申请的审批进度及当前待办。' },
  { key: 'erp-procurement', type: '业务系统', name: 'ERP 采购与库存', members: ['lin', 'zhou'],
    description: '查询采购订单、供应商交期和物料可用库存。' },
  { key: 'crm-sales', type: '业务系统', name: 'CRM 客户与销售', members: ['lin', 'song'],
    description: '查看客户档案、销售机会阶段和最近的跟进记录。' },
  { key: 'plm-engineering', type: '业务系统', name: 'PLM 图纸与变更', members: ['lin', 'zhou'],
    description: '按图号查阅已发布版本、物料清单和工程变更记录。' },
  { key: 'mes-production', type: '业务系统', name: 'MES 生产执行', members: ['lin', 'zhou'],
    description: '按生产工单跟踪工序进度、报工数量与产线异常。' },
  { key: 'wms-warehouse', type: '业务系统', name: 'WMS 仓储管理', members: ['lin', 'zhou'],
    description: '按物料或批次查找库位、可用数量及出入库流水。' },
  { key: 'qms-quality', type: '业务系统', name: 'QMS 质量管理', members: ['lin', 'zhou'],
    description: '查阅批次检验报告及不合格项的整改和复核进度。' },
  { key: 'hr-employee', type: '业务系统', name: 'HR 人事自助', members: allConnectorDemoMembers,
    description: '查询本人假期余额、考勤记录和人事申请进度。' },
  { key: 'finance-expenses', type: '业务系统', name: '财务费控与报销', members: allConnectorDemoMembers,
    description: '查询本人报销单、费用审批和付款进度。' },
  { key: 'it-service-desk', type: '业务系统', name: 'IT 服务台', members: allConnectorDemoMembers,
    description: '查阅本人报修、账号权限申请及其处理进度。' },
  { key: 'after-sales', type: '业务系统', name: '售后服务工单', members: ['lin', 'song'],
    description: '查询客户服务工单、处理节点和回访记录。' },
  { key: 'wecom-notifications', type: '企业消息', name: '企业微信业务通知', members: allConnectorDemoMembers,
    description: '从企业微信接收审批待办、工单派发和异常提醒。' },
]

export const discoveryConnectorExamples: readonly ConnectorExample[] = [
  {
    id: 'demo-connector-erp-material', type: '业务系统', name: 'ERP 物料连接器',
    description: '对接物料主数据，按物料编码查询规格、单位和停用状态。',
    connectionId: 'connection-demo-erp-material', connectionName: 'ERP 物料系统（演示）', endpoint: 'https://erp-material.example.com/api', sampleVersion: 1,
  },
  {
    id: 'demo-connector-quality-results', type: '业务 API', name: '质检结果 API 连接器',
    description: '按批次查询检验结论、异常项目和复核进度。',
    connectionId: 'connection-demo-quality-results', connectionName: '质检结果接口（演示）', endpoint: 'https://quality-results.example.com/api', sampleVersion: 1,
  },
  {
    id: 'demo-connector-project-notifications', type: '企业消息', name: '项目通知连接器',
    description: '对接项目消息渠道，按授权接收里程碑和交付提醒。',
    connectionId: 'connection-demo-project-notifications', connectionName: '项目通知渠道（演示）', endpoint: 'https://project-notifications.example.com/api', sampleVersion: 1,
  },
  {
    id: 'demo-connector-supplier-directory', type: '业务系统', name: '供应商档案连接器',
    description: '查询供应商档案、合作类别及资质有效期，用于采购复核。',
    connectionId: 'connection-demo-supplier-directory', connectionName: '供应商档案系统（演示）', endpoint: 'https://supplier-directory.example.com/api', sampleVersion: 2, preapproved: true,
  },
  {
    id: 'demo-connector-material-lookup', type: '业务 API', name: '物料编码查询连接器',
    description: '通过编码查询规格、计量单位和替代物料。',
    connectionId: 'connection-demo-material-lookup', connectionName: '物料编码查询接口（演示）', endpoint: 'https://material-lookup.example.com/api', sampleVersion: 2, preapproved: true,
  },
  {
    id: 'demo-connector-department-bulletins', type: '企业消息', name: '部门公告连接器',
    description: '查看本部门已发布的通知和公告。',
    connectionId: 'connection-demo-department-bulletins', connectionName: '部门公告渠道（演示）', endpoint: 'https://department-bulletins.example.com/api', sampleVersion: 2, preapproved: true,
  },
  {
    id: 'demo-connector-contract-archive', type: '业务系统', name: '合同档案连接器',
    description: '按合同编号查询归档状态、版本和签署日期。',
    connectionId: 'connection-demo-contract-archive', connectionName: '合同档案系统（演示）', endpoint: 'https://contract-archive.example.com/api', sampleVersion: 2,
  },
  {
    id: 'demo-connector-production-progress', type: '业务 API', name: '生产进度 API 连接器',
    description: '按生产批次查询工序进展、计划完成日期和延误记录。',
    connectionId: 'connection-demo-production-progress', connectionName: '生产进度接口（演示）', endpoint: 'https://production-progress.example.com/api', sampleVersion: 2,
  },
  {
    id: 'demo-connector-ticket-alerts', type: '企业消息', name: '工单通知连接器',
    description: '接收服务工单的派发、待复核和结案提醒。',
    connectionId: 'connection-demo-ticket-alerts', connectionName: '工单通知渠道（演示）', endpoint: 'https://ticket-alerts.example.com/api', sampleVersion: 2,
  },
  ...enterpriseConnectorExamples.map(({ key, ...example }) => ({
    ...example, id: `demo-connector-${key}`, connectionId: `connection-demo-${key}`,
    connectionName: `${example.name}（演示）`, endpoint: `https://${key}.example.com/api`, sampleVersion: 11,
  })),
]

export const connectorCatalog: readonly ConnectorCatalogEntry[] = [
  { id: '业务系统', type: '业务系统', name: '业务系统连接器', description: '接入 PLM、ERP 和项目系统，按业务权限查询图纸、单据及项目状态。' },
  { id: '业务 API', type: '业务 API', name: '业务 API 连接器', description: '接入企业业务接口，为助理或工作台提供查询、校验及获授权的写回操作。' },
  { id: '企业消息', type: '企业消息', name: '企业消息连接器', description: '接入企业消息渠道，用于发送业务通知或接收获授权的消息事件。' },
  ...discoveryConnectorExamples.map(({ id, type, name, description, connectionId }) => ({ id, type, name, description, connectionId })),
]

export type AssetType = Resource['type'] | '工作台' | '连接器' | '能力扩展' | '会话扩展'
export type AssetKind = 'resource' | 'workbench' | 'connector' | 'extension'

export const assetUsageGuidance: Record<AssetType, string> = {
  模型: '在助理配置中选择模型，供会话理解与内容生成使用。',
  技能: '在助理配置中绑定技能，助理可按该技能的指令处理对应任务。',
  工具: '在助理配置中绑定工具，用于查询、计算或处理任务所需的数据。',
  MCP: '在助理配置中选择 MCP 服务，使用所需的工具和数据能力。',
  知识: '在助理配置中绑定知识库，用于查找业务资料并在回答时引用。',
  可调用服务: '在助理配置中选择服务，用于执行服务支持的业务操作。',
  工作台: '可从资源库的「我可用的」或工作区侧栏打开，并在同一入口继续处理业务。',
  连接器: '开通后可在「我可用的」查看接入方式和当前账号可见的连接状态。',
  会话扩展: '开启后可在会话右侧栏使用。',
  能力扩展: '可从「能力扩展 → 我可用的」打开已开通的扩展。',
}

export interface DiscoverableAsset {
  id: string
  kind: AssetKind
  type: AssetType
  name: string
  description: string
  modelCategory?: ModelCategory
}

export const mcpDirectoryExtension = {
  id: 'mcp-directory',
  kind: 'extension',
  type: '能力扩展',
  name: 'MCP',
  defaultEnabled: true,
  description: '查看已获授权的 MCP 服务及各服务提供的工具数量。',
} as const satisfies DiscoverableAsset & { defaultEnabled: boolean }

export const capabilityExtensionCatalog = [
  { id: 'knowledge', kind: 'extension', type: '能力扩展', name: '知识引擎', defaultEnabled: true, description: '集中浏览和维护可用的知识库，为助理提供可引用的资料。' },
  { id: 'ontology', kind: 'extension', type: '能力扩展', name: '本体引擎', defaultEnabled: false, directoryName: '本体', description: '用实体、属性与关系组织业务知识，统一对象之间的关联。' },
  { id: 'workflow', kind: 'extension', type: '能力扩展', name: '工作流', defaultEnabled: false, directoryName: '工作流', description: '将资料处理、审核和发布组织成可重复的流程。' },
] as const satisfies readonly (DiscoverableAsset & { defaultEnabled: boolean; directoryName?: string })[]

export const capabilityExtensionDirectories = capabilityExtensionCatalog.filter(item => 'directoryName' in item)

export const assetRequestStatus = { pending: '审核中', approved: '已通过', rejected: '未通过' } as const

export interface AssetAccessRequest {
  id: string
  asset: Omit<DiscoverableAsset, 'description'>
  memberId: string
  purpose: string
  submittedAt: string
  status: keyof typeof assetRequestStatus
  reviewedAt?: string
  reviewerId?: string
  note?: string
}

export const resourceApplicationsEnabled: boolean = false

export const defaultWorkbenchIds = new Set(['workbench-coding', 'workbench-eid', 'workbench-ao'])
export const demoWorkbenchIds = new Set([
  'workbench-design', 'workbench-cost', 'workbench-tender', 'workbench-trade', 'workbench-design-studio', 'workbench-project',
])

export function isDemoWorkbench(asset: Pick<DiscoverableAsset, 'kind' | 'id'>) {
  return asset.kind === 'workbench' && demoWorkbenchIds.has(asset.id)
}

const sampleDiscoverableAssets = new Set([
  'model-deepseek', 'skill-summary', 'tool-sheet', 'mcp-files', 'knowledge-design',
  ...defaultWorkbenchIds, ...demoWorkbenchIds,
])

export function isAssetDiscoverable(asset: { id: string; discoverable?: boolean }) {
  return asset.discoverable ?? sampleDiscoverableAssets.has(asset.id)
}
