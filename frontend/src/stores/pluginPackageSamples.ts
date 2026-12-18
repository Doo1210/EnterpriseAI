import { capabilityExtensionCatalog, capabilityExtensionDirectories } from '@/assetAccess'
import { pluginFeatureId, type BundlePluginEntry, type PluginPackage } from '@/pluginPackage'
import { makeAdminPlugins, pluginManifest, pluginPackageFeatureIds, type AdminPlugin } from './organizationAdminData'
import type { PlatformState } from './platform'
import { toolCatalogSamplePrefix } from './toolCatalogSample'
import { mcpExample } from './mcpCatalogSample'

const pluginPackageSampleVersion = 7
const inventoryTrialId = 'plugin-sample-inventory-trial'
const splitBundleId = (capabilityId: string) => `plugin-sample-${capabilityId}`
const engineeringFeatures = [
  'workbench-eid', 'demo-workbench-acceptance-review', 'connection-demo-contract-archive',
  'demo-tool-file-name-check', 'demo-tool-document-checksum',
  'demo-expanded-dxf-layer-list', 'sample-catalog-tool-delivery-document-check',
]

type PluginPackageSample = Pick<AdminPlugin, 'id' | 'name' | 'description' | 'capabilityIds'>
  & Required<Pick<AdminPlugin, 'source' | 'deliveryType'>>
  & Partial<Pick<AdminPlugin, 'version' | 'enabled' | 'dependencyIds' | 'previousVersions' | 'versionManifests'>>

const samples: PluginPackageSample[] = [
  {
    id: 'plugin-process-parameters', name: '工艺参数校核插件', deliveryType: 'Bundle', source: '企业自研（演示）',
    description: '核对工艺参数的单位与取值范围。', capabilityIds: ['tool-process-parameters'],
  },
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
    description: '提供界面设计工作台和图片尺寸核对工具，评审时引用知识引擎中的设计规范。',
    capabilityIds: ['workbench-design-studio', 'demo-expanded-image-size'],
    dependencyIds: ['plugin-sample-knowledge'],
  },
  {
    id: 'plugin-sample-bid-data', name: '招投标数据整理包', deliveryType: 'Bundle', source: '项目定制（演示）',
    description: '在招投标工作台整理报价材料，换算报价税额并复核金额合计。',
    capabilityIds: ['workbench-tender', 'demo-expanded-tax-quote', 'demo-expanded-amount-reconciliation'],
  },
  {
    id: 'plugin-sample-project-notification', name: '项目通知与工单包', deliveryType: 'Bundle', source: '项目定制（演示）',
    description: '接收项目通知和工单提醒，在工单复核工作台核对处理记录。',
    capabilityIds: ['connection-demo-project-notifications', 'connection-demo-ticket-alerts', 'demo-workbench-ticket-review', 'sample-catalog-tool-service-ticket-check'],
  },
  {
    id: 'plugin-sample-quality-reports', name: '质检报表接入包', deliveryType: 'Bundle', source: '企业自研（演示）',
    description: '查询质检记录，并核对尺寸容差、批次和签收字段。',
    capabilityIds: ['connection-demo-quality-results', 'connection-demo-qms-quality', 'demo-expanded-dimension-tolerance', 'sample-catalog-tool-inspection-table-check'],
  },
  {
    id: 'plugin-sample-knowledge-files', name: '知识资料整理包', deliveryType: 'Bundle', source: '标准插件库（演示）',
    description: '提供工作目录、文档整理工具和资料连接器，归档资料可在知识引擎查阅。',
    capabilityIds: [
      'tool-file-read', 'tool-file-write', 'demo-expanded-document-page-count', 'demo-expanded-version-sort',
      'demo-expanded-ocr-fields', 'demo-expanded-file-inventory', 'demo-mine-assigned-tool-files', 'sample-catalog-tool-archive-file-check',
      'connection-mcp-files', 'connection-demo-discovery-mcp',
    ],
    dependencyIds: ['plugin-sample-knowledge'],
  },
  {
    id: 'plugin-sample-production-delivery', name: '生产交付跟踪包', deliveryType: 'Bundle', source: '项目定制（演示）',
    description: '在交付清单工作台跟进生产、工时差异和交付节点。',
    capabilityIds: ['demo-workbench-delivery-checklist', 'connection-demo-production-progress', 'connection-demo-mes-production', 'demo-expanded-work-hours'],
  },
  {
    id: 'plugin-sample-supplier-comparison', name: '供应商比选包', deliveryType: 'Bundle', source: '企业自研（演示）',
    description: '在工程造价和供应商评审工作台核对报价、供应商档案和采购台账。',
    capabilityIds: ['demo-workbench-supplier-review', 'workbench-cost', 'connection-demo-supplier-directory', 'connection-demo-erp-procurement', 'demo-expanded-ledger-join'],
  },
  {
    id: 'plugin-sample-process-review', name: '工艺文件校核包', deliveryType: 'Bundle', source: '项目定制（演示）',
    description: '编制工艺文件时汇总物料、换算单位并校验工程编码，引用已授权的作业规范。',
    capabilityIds: ['workbench-ao', 'demo-tool-unit-conversion', 'demo-expanded-bom-frequency', 'demo-expanded-engineering-code'],
    dependencyIds: ['plugin-sample-knowledge-files'],
  },
  {
    id: 'plugin-sample-material-governance', name: '物料主数据校核包', deliveryType: 'Bundle', source: '企业自研（演示）',
    description: '通过物料编码接口查询主数据并筛查台账差异。',
    capabilityIds: ['connection-demo-material-lookup', 'demo-expanded-difference-filter', 'demo-mine-assigned-tool'],
  },
  {
    id: 'plugin-sample-engineering-delivery', name: '工程交付综合包', deliveryType: 'Bundle', source: '项目定制（演示）',
    description: '提供辅助设计、阶段验收、合同档案连接与交付文档核对工具。',
    version: '2.0.0', capabilityIds: engineeringFeatures, previousVersions: ['1.9.0'],
    versionManifests: {
      '1.9.0': { dependencyIds: [], capabilityIds: engineeringFeatures.filter(id => id !== 'demo-tool-document-checksum') },
      '2.1.0': {
        dependencyIds: ['plugin-sample-project-notification'],
        capabilityIds: engineeringFeatures.filter(id => id !== 'demo-tool-file-name-check'),
      },
      '2.2.0': { dependencyIds: [inventoryTrialId], capabilityIds: engineeringFeatures },
    },
  },
  {
    id: inventoryTrialId, name: '库存盘点试点包', deliveryType: 'Bundle', source: '企业自研（演示）',
    description: '登记库存协同工作台，供库存盘点试点启用前核对配置。',
    capabilityIds: ['workbench-inventory'], enabled: false,
  },
  {
    id: 'plugin-sample-office-tools', name: '通用办公工具包', deliveryType: 'Bundle', source: '平台预置',
    description: '提供联网访问、办公台账、字段校验及日程计算工具。',
    capabilityIds: [
      'tool-external-network', 'demo-tool-table-deduplication', 'demo-tool-ledger-columns', 'demo-tool-date-interval',
      'demo-expanded-csv-format', 'demo-expanded-workday-counter', 'demo-expanded-table-mask', 'demo-mine-assigned-tool-tables',
      'sample-catalog-tool-collaboration-ids', 'sample-catalog-tool-meeting-document-check', 'sample-catalog-tool-budget-ledger-check',
      'sample-catalog-tool-table-column-order', 'sample-catalog-tool-date-format-audit',
    ],
  },
  {
    id: 'plugin-sample-enterprise-connectors', name: '企业系统连接包', deliveryType: 'Bundle', source: '标准插件库（演示）',
    description: '提供企业办公、服务、仓储、图纸和消息等系统的连接器。',
    capabilityIds: [
      'connection-demo-discovery-services', 'connection-demo-department-bulletins', 'connection-demo-office-approvals',
      'connection-demo-crm-sales', 'connection-demo-plm-engineering', 'connection-demo-wms-warehouse',
      'connection-demo-hr-employee', 'connection-demo-finance-expenses', 'connection-demo-it-service-desk',
      'connection-demo-after-sales', 'connection-demo-wecom-notifications',
    ],
  },
]

export const pluginDeliverySamples = [
  { id: 'procurement', name: '采购协同项目交付包', description: '查询 ERP 物料、核对供应商档案，在供应商评审工作台完成采购比选。',
    members: [{ id: 'plugin-sample-erp-material', deliveredVersion: '1.0.0' }, { id: splitBundleId('connection-demo-supplier-directory'), deliveredVersion: '1.0.0' }, { id: 'plugin-sample-supplier-comparison', deliveredVersion: '1.0.0' }] },
  { id: 'engineering-delivery', name: '工程交付项目包', description: '串起辅助设计、阶段验收和合同归档。',
    members: [{ id: 'plugin-sample-engineering-delivery', deliveredVersion: '1.9.0' }, { id: splitBundleId('demo-workbench-acceptance-review'), deliveredVersion: '1.0.0' }, { id: splitBundleId('connection-demo-contract-archive'), deliveredVersion: '1.0.0' }] },
  { id: 'production-tracking', name: '生产跟踪项目交付包', description: '从生产系统查进度，在交付清单工作台核对节点与工时。',
    members: [{ id: 'plugin-sample-production-delivery', deliveredVersion: '1.0.0' }, { id: splitBundleId('connection-demo-mes-production'), deliveredVersion: '1.0.0' }, { id: splitBundleId('demo-expanded-work-hours'), deliveredVersion: '1.0.0' }] },
  { id: 'process-planning', name: '工艺编制项目交付包', description: '在工艺编制工作台使用物料数据、换算单位并查阅工艺规范。',
    members: [{ id: 'plugin-sample-process-review', deliveredVersion: '1.0.0' }, { id: 'plugin-sample-erp-material', deliveredVersion: '1.0.0' }, { id: splitBundleId('demo-tool-unit-conversion'), deliveredVersion: '1.0.0' }, { id: 'plugin-sample-knowledge', deliveredVersion: '1.0.0' }] },
  { id: 'quality-followup', name: '质量跟进项目交付包', description: '接入质检结果，复核尺寸容差，在质量跟进工作台办理异常。',
    members: [{ id: 'plugin-sample-quality-reports', deliveredVersion: '1.0.0' }, { id: splitBundleId('demo-expanded-dimension-tolerance'), deliveredVersion: '1.0.0' }, { id: splitBundleId('demo-workbench-quality-followup'), deliveredVersion: '1.0.0' }] },
]

const runtimeRoles = {
  工作台: ['工作台服务', '业务界面'],
  连接器: ['连接配置与身份', '业务接口适配'],
  工具: ['参数校验', '工具执行'],
  能力扩展: ['引擎服务', '实例管理'],
  会话扩展: ['会话服务', '侧栏界面'],
} as const

function sampleRuntimePlugins(capability: { name: string; type: keyof typeof runtimeRoles }): BundlePluginEntry[] {
  const [service, client] = runtimeRoles[capability.type]
  return [
    { id: 'service', name: `${capability.name} · ${service}`, requires: [] },
    { id: 'entry', name: `${capability.name} · ${client}`, requires: ['service'] },
  ]
}

const equipmentId = 'plugin-sample-inspection-equipment'
const pendingExtensions = {
  ontology: { version: '1.1.0', source: '企业自研（演示）' },
  workflow: { version: '1.3.0', source: '项目定制（演示）' },
}
type InstallationSample = {
  id: string
  name: string
  description: string
  groupId?: string
  version?: string
  source?: string
} & (
  | { type: '工具' | '工作台'; dependencies: PluginPackage['dependencies'] }
  | { type: '能力扩展'; extensionId: string; directoryName: string; dependencies: PluginPackage['dependencies'] }
  | { type: '工具' | '连接器'; lastError: string }
)

const installationSamples: InstallationSample[] = [
  ...capabilityExtensionDirectories.map(({ id, name, type, description, directoryName }) => ({
    id: splitBundleId(id), name, type, description, directoryName, extensionId: id,
    ...pendingExtensions[id], dependencies: [],
  })),
  {
    id: 'plugin-sample-packing-check', type: '工具', name: '装箱清单核对',
    description: '对照发货单核对箱号、物料编码和装箱数量，列出差异项。',
    dependencies: [{ id: 'plugin-sample-knowledge-files' }],
  },
  {
    id: 'plugin-sample-drawing-compare', type: '工具', name: '图纸版本比对',
    description: '按图号比对两版图纸，标出新增、修改和删除的图纸。',
    lastError: '图纸解析组件启动超时，请重新加载插件。',
  },
  {
    id: 'plugin-sample-receiving', type: '工作台', name: '到货验收工作台', groupId: 'procurement',
    description: '读取 ERP 物料信息，核对采购订单与到货批次并登记验收结果。',
    dependencies: [{ id: 'plugin-sample-erp-material', versions: ['1.3.1'] }],
  },
  {
    id: equipmentId, type: '连接器', name: '检验设备连接器', groupId: 'quality-followup',
    description: '接收检验设备上传的测量值，按批次查询原始检验记录。',
    lastError: '设备通信模块初始化失败，请重新加载插件。',
  },
  {
    id: 'plugin-sample-measurement-check', type: '工具', name: '检验数据比对', groupId: 'quality-followup',
    description: '对照检验标准核对设备测量值，列出超出公差的项目。',
    dependencies: [{ id: equipmentId }],
  },
]

function addInstallationSamples(state: PlatformState) {
  const added: AdminPlugin[] = []
  const catalogs = { 工具: state.resources, 连接器: state.organizationConnections, 能力扩展: state.organizationExtensions, 会话扩展: state.organizationExtensions, 工作台: state.workbenches }
  for (const sample of installationSamples) {
    const { id, name, type, description, groupId, version = '1.0.0', source = '项目定制（演示）' } = sample
    const pluginName = `${name}插件`
    const presetExtensionId = type === '能力扩展' ? sample.extensionId : undefined
    const featureId = presetExtensionId ?? pluginFeatureId(id, 'main')
    if (state.organizationPlugins.some(item => item.id === id || item.name === pluginName || item.capabilityIds.includes(featureId))) continue
    if (catalogs[type].some(item => item.id === featureId || item.name === name)) continue

    // A pending plugin keeps its manifest only. A failed load keeps its registered instance.
    const pending = 'dependencies' in sample
    const manifest: PluginPackage = {
      format: 'ai-worker-plugin/v1', id, name: pluginName, description, deliveryType: 'Bundle', version,
      dependencies: pending ? structuredClone(sample.dependencies) : [],
      features: [{ id: presetExtensionId ?? 'main', type, name, description, requires: [], optional: [],
        ...(type === '能力扩展' ? { directoryName: sample.directoryName } : {}) }],
      plugins: sampleRuntimePlugins(sample),
    }
    if (!pending) {
      const deployment = { kind: 'plugin' as const, packageId: id }
      if (type === '连接器') {
        state.organizationConnections.push({ id: featureId, name, deployment, type: '业务 API', status: '已停用', endpoint: '', grants: [] })
      } else {
        state.resources.push({ id: featureId, name, description, deployment, type: '工具', scope: 'organization',
          ownerId: 'org', status: '停用', allowedUserIds: [], grants: [], risk: '常规' })
      }
    }
    added.push({
      id, name: pluginName, description, deliveryType: 'Bundle', source, presetExtensionId,
      version, versions: [version], packageManifests: { [version]: manifest }, plugins: manifest.plugins,
      dependencyIds: manifest.dependencies.map(item => item.id), capabilityIds: pending ? [] : [featureId],
      pendingInstallation: pending, enabled: !pending, loadStatus: pending ? '未加载' : '加载失败',
      lastError: pending ? undefined : sample.lastError,
    })
    const groups = state.pluginDirectory.groups
    if (groupId && !groups.some(group => group.pluginIds.includes(id))) {
      groups.find(group => group.id === groupId)?.pluginIds.push(id)
    }
  }
  state.organizationPlugins.unshift(...added)
}

export function addPluginPackageSamples(state: PlatformState) {
  if (state.pluginPackageSampleVersion >= pluginPackageSampleVersion) return false
  if (state.pluginPackageSampleVersion < 6) addCatalogPlugins(state)
  addInstallationSamples(state)
  state.pluginPackageSampleVersion = pluginPackageSampleVersion
  return true
}

function addCatalogPlugins(state: PlatformState) {
  const includePreviousSamples = state.pluginPackageSampleVersion < 4
  const toolSamples = state.resources
    .filter(tool => tool.type === '工具' && tool.scope === 'organization' && tool.id.startsWith(toolCatalogSamplePrefix))
    .map((tool): PluginPackageSample => ({
      id: splitBundleId(tool.id), name: tool.name, description: tool.description,
      capabilityIds: [tool.id], deliveryType: 'Bundle', source: '平台预置',
    }))
  const mcpSamples = state.organizationConnections.flatMap((item): PluginPackageSample[] => {
    const example = mcpExample(item.id)
    if (!example || item.type !== 'MCP') return []
    return [{ id: splitBundleId(item.id), name: item.name, description: example.description,
      capabilityIds: [item.id], deliveryType: 'Bundle', source: '标准插件库（演示）' }]
  })
  const presetsToAdd = [...(includePreviousSamples ? samples : []), ...(state.pluginPackageSampleVersion < 5 ? toolSamples : []), ...mcpSamples]
  const groups = [...(includePreviousSamples ? makeAdminPlugins() : []), ...presetsToAdd.map((sample): AdminPlugin => {
    const { version = '1.0.0', enabled = true, dependencyIds = [], ...details } = structuredClone(sample)
    return {
      ...details, version, versions: [version, ...Object.keys(details.versionManifests ?? {})],
      dependencyIds, enabled, loadStatus: enabled ? '已加载' : '未加载',
    }
  })]
  const existing = new Map(state.organizationPlugins.map(item => [item.id, item]))
  const names = new Set(state.organizationPlugins.map(item => item.name))
  const validFeatures = pluginPackageFeatureIds(state)
  const presetFeatures = new Set(groups.flatMap(preset => preset.capabilityIds))
  const capabilities = new Map([
    ...state.workbenches.map(item => ({ ...item, type: '工作台' as const })),
    ...state.organizationConnections.filter(item => item.type !== '模型').map(item => ({ ...item, type: '连接器' as const, description: '' })),
    ...state.resources.flatMap(item => item.type === '工具' ? [{ ...item, type: '工具' as const }] : []),
    ...capabilityExtensionCatalog,
    ...(state.organizationExtensions ?? []),
  ].map(item => [item.id, item]))
  const presets = groups.flatMap(group => group.capabilityIds.flatMap((id, index) => {
    const capability = capabilities.get(id)
    if (!capability || !validFeatures.has(id)) return []
    const name = `${capability.name}插件`
    const bundle: AdminPlugin = {
      ...group, id: index === 0 ? group.id : splitBundleId(id), name,
      description: capability.description || `提供${capability.name}的企业连接能力。`,
      capabilityIds: [id], deliveryType: 'Bundle', plugins: sampleRuntimePlugins(capability),
      version: index === 0 ? group.version : '1.0.0',
      versions: index === 0 ? group.versions : ['1.0.0'],
      previousVersions: index === 0 ? group.previousVersions : undefined,
      versionManifests: index === 0 && group.versionManifests ? Object.fromEntries(Object.entries(group.versionManifests)
        .map(([version, manifest]) => [version, { ...manifest, capabilityIds: [id] }])) : undefined,
    }
    return [{ bundle, group }]
  }))
  const presetById = new Map(presets.map(({ bundle }) => [bundle.id, bundle]))
  const isManagedSample = (item: AdminPlugin) => !item.packageManifests && presetById.get(item.id)?.versions.includes(item.version)
    && item.capabilityIds.every(id => !validFeatures.has(id) || presetFeatures.has(id))
  const registeredFeatures = new Set(state.organizationPlugins
    .filter(item => !isManagedSample(item))
    .flatMap(item => item.capabilityIds))

  for (const { bundle: preset, group } of presets) {
    const saved = existing.get(preset.id)
    if (saved ? !isManagedSample(saved) : names.has(preset.name)) continue
    if (!saved && registeredFeatures.has(preset.capabilityIds[0]!)) continue
    const plugin = saved ?? preset
    const originalGroup = !saved && existing.get(group.id)
    if (originalGroup && isManagedSample(originalGroup)) {
      plugin.enabled = originalGroup.enabled
      plugin.loadStatus = originalGroup.loadStatus
    }
    if ((plugin.name === group.name || plugin.name === '项目通知与流程包') && !names.has(preset.name)) {
      names.delete(plugin.name)
      names.add(preset.name)
      plugin.name = preset.name
      plugin.description = preset.description
    }
    plugin.deliveryType = 'Bundle'
    plugin.plugins = preset.plugins
    const manifests = [[plugin.version, plugin] as const, ...Object.entries(plugin.versionManifests ?? {})]
    for (const [version, manifest] of manifests) {
      if (!preset.versions.includes(version)) continue
      const defaults = pluginManifest(preset, version)
      manifest.capabilityIds = defaults.capabilityIds.filter(id => !registeredFeatures.has(id))
      manifest.dependencyIds = [...new Set([...manifest.dependencyIds, ...defaults.dependencyIds])]
    }
    if (!saved) {
      state.organizationPlugins.push(plugin)
      names.add(plugin.name)
    }
  }
}
