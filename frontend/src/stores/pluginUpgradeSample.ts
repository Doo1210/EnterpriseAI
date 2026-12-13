import type { AdminChange, AdminPlugin } from './organizationAdminData'
import type { PlatformState } from './platform'

type UpgradeExample = readonly [
  capabilityId: string,
  versions: readonly [string, string, string, ...string[]],
  authorizedVersion: string | undefined,
  bundleId?: string,
]

const featureReleases = ['1.0.0', '1.1.0', '1.2.0', '1.3.0'] as const
const maintenanceReleases = ['1.0.0', '1.0.2', '1.1.0'] as const
const majorReleases = ['1.0.0', '1.2.0', '1.4.2', '2.0.0'] as const
const designReleases = ['1.6.0', '1.8.0', '1.9.0', '2.0.0'] as const

const examples: readonly UpgradeExample[] = [
  // 工具
  ['tool-file-read', featureReleases, '1.1.0', 'plugin-sample-knowledge-files'],
  ['demo-mine-assigned-tool-files', maintenanceReleases, '1.0.2'],
  ['demo-mine-assigned-tool-tables', majorReleases, '1.2.0'],
  ['demo-mine-assigned-tool', featureReleases, '1.2.0'],
  ['sample-catalog-tool-delivery-document-check', majorReleases, '1.2.0'],
  ['sample-catalog-tool-archive-file-check', maintenanceReleases, '1.0.0'],
  ['sample-catalog-tool-inspection-table-check', featureReleases, '1.2.0'],
  ['sample-catalog-tool-service-ticket-check', maintenanceReleases, '1.0.2'],
  ['sample-catalog-tool-collaboration-ids', featureReleases, '1.1.0'],
  ['sample-catalog-tool-meeting-document-check', maintenanceReleases, '1.0.2'],
  ['sample-catalog-tool-budget-ledger-check', maintenanceReleases, '1.0.2'],
  ['sample-catalog-tool-table-column-order', featureReleases, '1.2.0'],
  ['sample-catalog-tool-date-format-audit', maintenanceReleases, '1.0.2'],
  // 连接器
  ['connection-demo-erp-material', featureReleases, undefined, 'plugin-sample-erp-material'],
  ['connection-demo-erp-procurement', majorReleases, '1.2.0'],
  ['connection-demo-office-approvals', featureReleases, '1.1.0'],
  ['connection-demo-finance-expenses', maintenanceReleases, '1.0.2'],
  ['connection-demo-plm-engineering', featureReleases, '1.2.0'],
  ['connection-demo-qms-quality', featureReleases, '1.2.0'],
  ['connection-demo-mes-production', majorReleases, '1.4.2'],
  ['connection-demo-department-bulletins', maintenanceReleases, '1.0.2'],
  ['connection-demo-material-lookup', maintenanceReleases, '1.0.2', 'plugin-sample-material-governance'],
  ['connection-demo-discovery-mcp', featureReleases, '1.1.0'],
  ['connection-mcp-files', majorReleases, '1.4.2'],
  // 能力扩展
  ['knowledge', majorReleases, '1.2.0', 'plugin-sample-knowledge'],
  ['ontology', maintenanceReleases, '1.0.2'],
  ['workflow', featureReleases, '1.2.0'],
  // 工作台
  ['workbench-eid', designReleases, '1.9.0', 'plugin-sample-engineering-delivery'],
  ['workbench-ao', featureReleases, '1.1.0', 'plugin-sample-process-review'],
  ['workbench-project', majorReleases, '1.2.0', 'plugin-sample-project-system'],
  ['workbench-design-studio', featureReleases, '1.2.0', 'plugin-sample-design-knowledge'],
  ['workbench-trade', featureReleases, '1.1.0'],
  ['workbench-cost', maintenanceReleases, '1.0.2'],
]

const releaseTimes = [
  '2026-11-20T09:30:00+08:00', '2026-11-26T14:10:00+08:00',
  '2026-12-03T10:20:00+08:00', '2026-12-08T15:40:00+08:00',
]

const upgradeDescriptions: Partial<Record<string, readonly string[]>> = {
  'tool-file-read': ['支持批量读取工作目录中的资料。', '补充常见文本编码的识别。', '修复部分含空格的中文路径读取失败的问题。'],
  'demo-mine-assigned-tool-files': ['增加必备子目录检查。', '检查结果区分缺失目录和空目录。'],
  'demo-mine-assigned-tool-tables': ['支持按模板检查必填列。', '修复合并表头导致的列序误报。', '在校验结果中标明有差异的工作表和列号。'],
  'demo-mine-assigned-tool': ['支持按编码合并多份台账。', '将无法匹配的行单独列出。', '导出的差异表保留原始台账行号。'],
  'sample-catalog-tool-delivery-document-check': ['支持按图号匹配不同目录中的文档。', '修复补丁版号被识别为相同版本的问题。', '增加交付清单与实际文件版本的逐项对照。'],
  'sample-catalog-tool-archive-file-check': ['修复同一卷宗下重复命名的漏报。', '为不合规文件提供符合归档规则的名称建议。'],
  'sample-catalog-tool-inspection-table-check': ['增加检验批次编号检查。', '支持同时检查抽检结果和签收日期。', '校验报告标明缺失字段和对应行号。'],
  'sample-catalog-tool-service-ticket-check': ['修复带前导零的工单编号被截断的问题。', '支持按工单来源区分历史编号和现用编号。'],
  'sample-catalog-tool-collaboration-ids': ['支持跨工作表检查协作事项编号。', '在重复项中保留首次出现的位置。', '导出报告按重复和格式错误两类展示问题。'],
  'sample-catalog-tool-meeting-document-check': ['修复附件版号缺失时的校验中断。', '会前检查清单增加议题对应的待补材料。'],
  'sample-catalog-tool-budget-ledger-check': ['修复汇总行被误判为缺少成本中心的问题。', '增加会计期间格式和金额精度检查。'],
  'sample-catalog-tool-table-column-order': ['支持按指定模板匹配列顺序。', '区分列位置变动和必填列缺失。', '检查结果标明模板列号和实际列号。'],
  'sample-catalog-tool-date-format-audit': ['修复空日期被误报为格式错误的问题。', '分别列出缺失日期、无效日期和格式不一致的行。'],
  'connection-demo-erp-material': ['物料查询新增单位和停用状态。', '支持按物料类别筛选查询结果。', '修复分页查询偶发的重复物料记录。'],
  'connection-demo-erp-procurement': ['采购订单查询补充预计到货日期。', '修复部分交付订单的数量汇总偏差。', '新增按仓库查询物料可用库存。'],
  'connection-demo-office-approvals': ['接入用印审批待办。', '支持按申请人和审批状态筛选。', '审批进度增加退回原因及当前处理环节。'],
  'connection-demo-finance-expenses': ['修复跨月报销记录遗漏的问题。', '报销查询增加付款时间和付款批次。'],
  'connection-demo-plm-engineering': ['支持查阅已发布的图纸版本。', '工程变更结果增加关联图号。', '物料清单查询保留版本与生效日期。'],
  'connection-demo-qms-quality': ['增加按检验批次查询质检报告。', '整改记录补充复核意见和完成时间。', '修复重复复检时只返回首次结果的问题。'],
  'connection-demo-mes-production': ['支持按产线查询生产工单。', '修复跨班次报工数量重复汇总的问题。', '生产进度增加在制数量和预计完成时间。'],
  'connection-demo-department-bulletins': ['修复过期公告仍出现在默认列表的问题。', '支持按发布时间查阅部门历史公告。'],
  'connection-demo-material-lookup': ['修复带短横线物料编码的匹配错误。', '查询结果增加替代物料及适用条件。'],
  'connection-demo-discovery-mcp': ['补充已登记工具的参数说明。', '查询结果增加资料标题和引用来源。', '修复分页游标失效后无法继续查询的问题。'],
  'connection-mcp-files': ['支持按文件类型搜索授权目录。', '修复文件移动后偶发的索引遗漏。', '检索结果补充版本与最近更新时间。'],
  knowledge: ['资料检索结果增加来源页码。', '修复同名资料的索引结果互相覆盖的问题。', '支持按知识库查看索引进度与失败条目。'],
  ontology: ['修复编辑关系后实体列表未刷新的问题。', '支持按实体类型筛选关系及查看属性详情。'],
  workflow: ['增加流程节点的执行顺序检查。', '运行记录补充失败节点和失败原因。', '支持从失败节点重试并保留原运行记录。'],
  'workbench-eid': ['增加按甲板和舱室筛选设备的入口。', '增加元件配电关系校验。', '修改配电关系后同步刷新元件清单和校核结果。'],
  'workbench-ao': ['支持为工序补充作业条件。', '在工艺指令中标明待审条目。', '审核退回后保留原工序的修改记录。'],
  'workbench-project': ['支持在里程碑中标记阻塞事项。', '修复交付日期变动后进度未刷新的问题。', '项目复盘可按节点汇总交付物和遗留事项。'],
  'workbench-design-studio': ['增加多屏画布的选区定位。', '试用原型时保留当前页面与选区。', '修复切换画布后丢失部分编辑状态的问题。'],
  'workbench-trade': ['装箱清单增加余货明细。', '支持对比两版装柜方案。', '修复混合规格装箱时的余量计算偏差。'],
  'workbench-cost': ['修复部分工程量单位换算的舍入误差。', '造价复核结果补充单价来源和差异金额。'],
}

function sampleReleaseId(bundleId: string, version: string) {
  return `sample-bundle-release-${bundleId}-${version}`
}

const descriptionsByReleaseId = new Map(examples.flatMap(([capabilityId, versions, , bundleId = `plugin-sample-${capabilityId}`]) =>
  versions.slice(1).map((version, index) => [sampleReleaseId(bundleId, version), upgradeDescriptions[capabilityId]?.[index]] as const),
))

function sampleHistory(bundle: AdminPlugin, versions: readonly string[]): AdminChange[] {
  return versions.map((version, index) => ({
    id: sampleReleaseId(bundle.id, version), at: releaseTimes[index]!, actor: '林知远', target: bundle.name,
    targetId: bundle.id, targetType: 'plugin', action: index === 0 ? '安装并登记插件包' : '覆盖升级插件包',
    before: versions[index - 1] ?? '无', after: version, relatedIds: [...bundle.capabilityIds],
  }))
}

export function addPluginUpgradeSamples(
  state: Pick<PlatformState, 'organizationPlugins' | 'organizationChanges'>,
  presets = state.organizationPlugins,
) {
  const bundles = new Map(state.organizationPlugins.map(bundle => [bundle.id, bundle]))
  const loggedBundleIds = new Set(state.organizationChanges.filter(change => change.targetType === 'plugin').map(change => change.targetId))
  let changed = false

  for (const [capabilityId, versions, authorizedVersion, bundleId = `plugin-sample-${capabilityId}`] of examples) {
    const bundle = bundles.get(bundleId)
    // These examples have their own initial version, even when the current version is newer.
    bundles.delete(bundleId)
    const currentVersion = versions[versions.length - 1]!
    // The auxiliary design sample already ships on 2.0.0 and only needs history backfilled.
    const alreadyUpgraded = capabilityId === 'workbench-eid'
    if (!bundle || bundle.version !== (alreadyUpgraded ? currentVersion : versions[0])
      || bundle.packageManifests || bundle.pendingInstallation || !bundle.enabled || bundle.loadStatus !== '已加载'
      || bundle.capabilityIds.length !== 1 || bundle.capabilityIds[0] !== capabilityId || loggedBundleIds.has(bundleId)) continue
    const savedAuthorization = bundle.authorizedVersion !== undefined || 'memberAuthorizationVersions' in bundle
    if (!alreadyUpgraded && (bundle.previousVersions?.length || bundle.versionManifests || savedAuthorization)) continue

    bundle.version = currentVersion
    bundle.versions = [...new Set([currentVersion, ...bundle.versions, ...versions])]
    bundle.previousVersions = [...new Set([...versions.slice(0, -1), ...(bundle.previousVersions ?? [])])]
    if (!savedAuthorization && authorizedVersion) bundle.authorizedVersion = authorizedVersion

    state.organizationChanges.push(...sampleHistory(bundle, versions))
    changed = true
  }
  // Failed loads and disabled plugins still have an installed instance. Pending imports do not.
  for (const preset of presets) {
    const bundle = bundles.get(preset.id)
    if (!bundle || preset.pendingInstallation || bundle.pendingInstallation || !bundle.capabilityIds.length
      || loggedBundleIds.has(bundle.id) || bundle.version !== preset.version || bundle.previousVersions?.length) continue
    state.organizationChanges.push(...sampleHistory(preset, [preset.version]))
    changed = true
  }
  for (const change of state.organizationChanges) {
    if (change.targetType !== 'plugin' || change.description !== undefined) continue
    const description = descriptionsByReleaseId.get(change.id)
    if (!description) continue
    change.description = description
    changed = true
  }
  return changed
}
