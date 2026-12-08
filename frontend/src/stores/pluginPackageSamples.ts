import { pluginIssues } from '@/adminDependencies'
import { pluginPackageFeatureIds, type AdminPlugin } from './organizationAdminData'
import type { PlatformState } from './platform'

const pluginPackageSampleVersion = 1
const inventoryTrialId = 'plugin-sample-inventory-trial'
const engineeringFeatures = [
  'workbench-eid', 'demo-workbench-delivery-checklist', 'connection-demo-contract-archive',
  'knowledge', 'workflow', 'tool-file-read', 'tool-sheet',
]

type PluginPackageSample = Pick<AdminPlugin, 'id' | 'name' | 'description' | 'capabilityIds'>
  & Required<Pick<AdminPlugin, 'source' | 'deliveryType'>>
  & Partial<Pick<AdminPlugin, 'version' | 'enabled' | 'dependencyIds' | 'previousVersions' | 'versionManifests'>>

const samples: PluginPackageSample[] = [
  {
    id: 'plugin-sample-coding', name: 'AI Coding 工作台插件', deliveryType: 'Plugin', source: '平台预置',
    description: '提供代码文件浏览、编辑和改动审阅的工作台入口。',
    capabilityIds: ['workbench-coding'],
  },
  {
    id: 'plugin-sample-erp-material', name: 'ERP 物料连接插件', deliveryType: 'Plugin', source: '标准插件库（演示）',
    description: '接入 ERP 物料主数据，按物料编码查询规格与单位。',
    capabilityIds: ['connection-demo-erp-material'],
  },
  {
    id: 'plugin-sample-knowledge', name: '企业知识引擎插件', deliveryType: 'Plugin', source: '标准插件库（演示）',
    description: '提供知识目录、资料维护和授权引用能力。',
    capabilityIds: ['knowledge'],
  },
  {
    id: 'plugin-sample-project-system', name: '项目协作接入包', deliveryType: 'Bundle', source: '项目定制（演示）',
    description: '在项目管理工作台跟进交付计划，并从项目系统查询进度。',
    capabilityIds: ['workbench-project', 'connection-business'],
  },
  {
    id: 'plugin-sample-design-knowledge', name: '设计知识复用包', deliveryType: 'Bundle', source: '企业自研（演示）',
    description: '在界面设计工作台开展评审，并通过知识引擎查阅设计规范。',
    capabilityIds: ['workbench-design-studio', 'knowledge'],
    dependencyIds: ['plugin-sample-knowledge'],
  },
  {
    id: 'plugin-sample-bid-data', name: '招投标数据整理包', deliveryType: 'Bundle', source: '项目定制（演示）',
    description: '在招投标工作台整理报价材料，用表格工具汇总和复核数据。',
    capabilityIds: ['workbench-tender', 'tool-sheet'],
  },
  {
    id: 'plugin-sample-project-notification', name: '项目通知与流程包', deliveryType: 'Bundle', source: '项目定制（演示）',
    description: '通过项目通知连接器接收交付消息，以工作流处理审核和提醒。',
    capabilityIds: ['connection-demo-project-notifications', 'workflow'],
  },
  {
    id: 'plugin-sample-quality-reports', name: '质检报表接入包', deliveryType: 'Bundle', source: '企业自研（演示）',
    description: '查询质检结果接口并汇总抽检结论。',
    capabilityIds: ['connection-demo-quality-results', 'tool-sheet'],
  },
  {
    id: 'plugin-sample-knowledge-files', name: '知识资料整理包', deliveryType: 'Bundle', source: '标准插件库（演示）',
    description: '读取授权工作目录的资料，并在知识引擎中维护归档后的参考内容。',
    capabilityIds: ['knowledge', 'tool-file-read'],
  },
  {
    id: 'plugin-sample-production-delivery', name: '生产交付跟踪包', deliveryType: 'Bundle', source: '项目定制（演示）',
    description: '在交付清单工作台核对节点，结合生产进度接口和工作流跟进审核。',
    capabilityIds: ['demo-workbench-delivery-checklist', 'connection-demo-production-progress', 'workflow'],
  },
  {
    id: 'plugin-sample-supplier-comparison', name: '供应商比选包', deliveryType: 'Bundle', source: '企业自研（演示）',
    description: '在工程造价工作台对比报价，查询供应商档案并分析比选表。',
    capabilityIds: ['workbench-cost', 'connection-demo-supplier-directory', 'tool-sheet'],
  },
  {
    id: 'plugin-sample-process-review', name: '工艺文件校核包', deliveryType: 'Bundle', source: '项目定制（演示）',
    description: '编制工艺文件时读取授权资料，结合知识引擎核对作业规范。',
    capabilityIds: ['workbench-ao', 'knowledge', 'tool-file-read'],
    dependencyIds: ['plugin-sample-knowledge'],
  },
  {
    id: 'plugin-sample-material-governance', name: '物料主数据校核包', deliveryType: 'Bundle', source: '企业自研（演示）',
    description: '通过物料编码接口查询主数据，用本体梳理分类关系并分析差异表。',
    capabilityIds: ['connection-demo-material-lookup', 'ontology', 'tool-sheet'],
  },
  {
    id: 'plugin-sample-engineering-delivery', name: '工程交付综合包', deliveryType: 'Bundle', source: '项目定制（演示）',
    description: '组合辅助设计和交付清单工作台、归档连接、知识与流程能力及资料工具。',
    version: '2.0.0', capabilityIds: engineeringFeatures, previousVersions: ['1.9.0'],
    versionManifests: {
      '1.9.0': { dependencyIds: [], capabilityIds: ['workbench-eid', 'connection-demo-contract-archive', 'knowledge', 'tool-file-read'] },
      '2.1.0': {
        dependencyIds: ['plugin-sample-project-notification'],
        capabilityIds: [...engineeringFeatures.filter(id => id !== 'tool-file-read'), 'connection-demo-project-notifications', 'workbench-ao'],
      },
      '2.2.0': { dependencyIds: [inventoryTrialId], capabilityIds: [...engineeringFeatures, 'workbench-inventory'] },
    },
  },
  {
    id: inventoryTrialId, name: '库存盘点试点包', deliveryType: 'Bundle', source: '企业自研（演示）',
    description: '登记库存协同工作台，供库存盘点试点启用前核对配置。',
    capabilityIds: ['workbench-inventory'], enabled: false,
  },
]

export function addPluginPackageSamples(state: PlatformState) {
  if (state.pluginPackageSampleVersion >= pluginPackageSampleVersion) return false

  const ids = new Set(state.organizationPlugins.map(item => item.id))
  const names = new Set(state.organizationPlugins.map(item => item.name))
  const featureIds = pluginPackageFeatureIds(state)
  for (const sample of samples) {
    if (ids.has(sample.id) || names.has(sample.name) || sample.capabilityIds.some(id => !featureIds.has(id))) continue
    const { version = '1.0.0', enabled = true, dependencyIds = [], ...details } = sample
    if (enabled && dependencyIds.some(id => pluginIssues(id, state.organizationPlugins).length)) continue
    state.organizationPlugins.push({
      ...structuredClone(details),
      version, versions: [version, ...Object.keys(details.versionManifests ?? {})],
      dependencyIds: [...dependencyIds], enabled, loadStatus: enabled ? '已加载' : '未加载',
    })
    ids.add(sample.id)
    names.add(sample.name)
  }
  state.pluginPackageSampleVersion = pluginPackageSampleVersion
  return true
}
