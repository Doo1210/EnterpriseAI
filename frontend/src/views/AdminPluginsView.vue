<script setup lang="ts">
import { pluginTypeKey, pluginTypeLabel } from '@/extensionCatalog'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Check, ChevronDown, CircleAlert, FileText, FlaskConical, List, LoaderCircle, Package, PackagePlus, Puzzle, Search, Upload } from 'lucide-vue-next'
import AdminPluginDirectory from '@/components/AdminPluginDirectory.vue'
import AdminPluginDeliveryPreview from '@/components/AdminPluginDeliveryPreview.vue'
import AdminViewSwitch from '@/components/AdminViewSwitch.vue'
import PageHeader from '@/components/PageHeader.vue'
import { adminCapabilityLink, adminConnectionLocation } from '@/adminCatalogs'
import { capabilityNodes, pluginIssues, pluginRequirementIssues } from '@/adminDependencies'
import { useAdminListQuery } from '@/adminListQuery'
import { isAdminRunLocation } from '@/adminRunRoutes'
import { pluginDeliveryExample, pluginDirectoryExample, pluginImportExample, pluginPackageSizeLimit, readPluginDelivery, readPluginPackage, type PluginDelivery, type PluginPackage } from '@/pluginPackage'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { pluginPackageFeatureTypes, type AdminPlugin } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'
import { groupPath, installationStatuses, pluginStatus } from '@/pluginDirectory'
import { resourceIcons } from '@/resourceNavigation'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const admin = useOrganizationAdminStore()
const platform = usePlatformStore()
const management = useResourceManagementStore()
const packageImports = usePluginPackageImportsStore()
const route = useRoute()
const router = useRouter()
const { field } = useAdminListQuery()
const query = field('q')
const statusFilter = field('status')
const featureQuery = field('feature')
const featureFilter = computed({
  get: () => String(pluginTypeKey(featureQuery.value)),
  set: (value: string) => { featureQuery.value = value },
})
const scope = field('scope', 'groups')
const display = field('view', 'cards')
const directory = ref<InstanceType<typeof AdminPluginDirectory>>()
const listSummary = computed(() => directory.value?.listSummary)
const groups = computed(() => platform.pluginDirectory.groups)
const groupLabel = (id: string) => groupPath(groups.value, id).map(group => group.name).join(' / ') || '未分组'
const versionActions = new Set(['安装并登记插件包', '覆盖升级插件包', '登记插件包功能', '切换插件版本'])
const versionTime = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai', hourCycle: 'h23' })
const example = readPluginPackage(pluginImportExample)

function formatVersionTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : versionTime.format(date)
}

const pluginById = computed(() => new Map(admin.plugins.map(item => [item.id, item])))
const selected = computed(() => typeof route.params.id === 'string' ? pluginById.value.get(route.params.id) : undefined)
const selectedManifest = computed(() => selected.value?.packageManifests?.[selected.value.version])
const selectedPlugins = computed(() => selectedManifest.value?.plugins ?? selected.value?.plugins ?? [])
const pluginEntryNames = computed(() => new Map(selectedPlugins.value.map(entry => [entry.id, entry.name])))
const requiredPackages = computed(() => (selected.value?.dependencyIds ?? []).map(id => ({
  id, package: pluginById.value.get(id),
})))
const activeProject = computed(() => groups.value.find(item => item.id === route.query.project))
const projectId = computed(() => activeProject.value?.id ?? '')
const searchLabel = computed(() => activeProject.value ? '搜索包内插件' : '搜索插件或插件包')
const origins = computed(() => platform.pluginDirectory.deliveries.flatMap(item => {
  const member = item.members.find(entry => entry.id === selected.value?.id)
  return member ? [{ name: item.name, version: member.deliveredVersion }] : []
}))
const ownerGroup = computed(() => groups.value.find(group => group.pluginIds.includes(selected.value?.id ?? '')))
const directoryOpen = computed(() => !route.params.id)
function groupLocation(id: string, keep = false) {
  const params = { id: '' }
  const base = { name: 'admin-plugins', params }
  if (keep) return { ...base, query: { ...route.query, returnTo: undefined, project: id || undefined } }
  const { view, sort } = route.query
  if (!id && typeof route.query.origin === 'string') {
    try {
      const [q, status, feature, flat] = JSON.parse(route.query.origin)
      if ([q, status, feature].every(value => typeof value === 'string')) {
        return { ...base, query: { q: q || undefined, status: status || undefined, feature: feature || undefined, scope: flat ? 'all' : undefined, view, sort } }
      }
    } catch { /* Ignore invalid saved filters from older links. */ }
  }
  return { ...base, query: { project: id || undefined, view, sort, origin: id ? route.query.origin : undefined } }
}
const pageParents = computed(() => {
  const path = groupPath(groups.value, projectId.value)
  if (!path.length && directoryOpen.value) return undefined
  if (directoryOpen.value) path.pop()
  return [{ label: '插件管理', to: groupLocation('', !projectId.value && !directoryOpen.value) },
    ...path.map(group => ({ label: group.name, to: groupLocation(group.id, group.id === projectId.value) }))]
})

function pluginLocation(id: string, fromProject = false) {
  return { name: 'admin-plugins', query: fromProject ? route.query : {}, params: { id } }
}

const features = computed(() => [
  ...[...platform.workbenches.map(item => ({ ...item, type: '工作台' as const })), ...management.tools].map(item => ({
    id: item.id, name: item.name, description: item.description, type: item.type,
    detail: { ...adminCapabilityLink(item), query: { q: item.name } }, needsSetup: false,
  })),
  ...management.connectors.map(item => ({
    id: item.id, name: item.name, description: item.type, type: '连接器' as const,
    detail: { ...adminConnectionLocation(item), query: { q: item.name } }, needsSetup: !item.endpoint?.trim(),
  })),
  ...[...platform.installedExtensions, ...platform.sessionExtensions].map(item => ({
    id: item.id, name: item.name, description: item.description, type: item.type,
    directoryName: 'directoryName' in item ? item.directoryName : undefined,
    detail: { name: 'admin-extensions', query: { q: item.name, tab: item.type === '会话扩展' ? 'session' : 'resource' } }, needsSetup: false,
  })),
])
const featureById = computed(() => new Map(features.value.map(item => [item.id, item])))

function installationStatus(item: AdminPlugin): ReturnType<typeof pluginStatus> {
  return pluginStatus(item, admin.plugins)
}

function includedFeatures(item: AdminPlugin) {
  if (item.removedCapability) {
    const feature = item.removedCapability
    return [{ ...feature, entryId: feature.id, registered: undefined }]
  }
  const manifest = item.packageManifests?.[item.version]
  if (manifest) {
    return manifest.features.map(feature => {
      const id = packageImports.featureId(item.id, feature.id)
      const registered = item.capabilityIds.includes(id) ? featureById.value.get(id) : undefined
      return { ...feature, id, entryId: feature.id, name: registered?.name ?? feature.name, registered }
    })
  }
  return item.capabilityIds.flatMap(id => {
    const registered = featureById.value.get(id)
    return registered ? [{ ...registered, entryId: id, registered }] : []
  })
}

const selectedFeatures = computed(() => {
  const bundle = selected.value
  if (!bundle) return []
  return includedFeatures(bundle).map(item => {
    const registered = management.sourcePluginsFor(item.id).some(source => source.id === bundle.id) ? item.registered : undefined
    const detail = registered?.detail
    const allowed = detail?.name !== 'admin-extensions' || admin.managedExtensionCategories.some(category => category.kind === item.type)
    return { ...item, registered, actionLocation: allowed ? detail : undefined }
  })
})

function installationSuccessMessage(item: AdminPlugin, upgraded = false) {
  const count = includedFeatures(item).filter(feature => feature.registered).length
  return upgraded ? `覆盖升级成功 · 已同步 ${count} 项能力到「能力应用」`
    : `安装成功 · ${count} 项能力已自动登记到「能力应用」`
}

function bundleCard(item: AdminPlugin) {
  const included = includedFeatures(item)
  const type = included[0]?.type
  const icon = item.id === 'plugin-documents' ? FileText
    : item.id === 'plugin-sample-knowledge' ? resourceIcons.知识 : type ? resourceIcons[type] : Package
  return {
    item, included, type, icon,
    status: installationStatus(item),
  } as const
}

const selectedBundle = computed(() => selected.value ? bundleCard(selected.value) : undefined)

const cards = computed(() => admin.plugins.map(bundleCard))
const issueDescription = computed(() => {
  const item = selected.value
  if (!item) return ''
  if (item.pendingInstallation) return packageBlockers.value.join('；') || '依赖已就绪，可以继续安装。'
  return pluginIssues(item.id, admin.plugins).join('；')
})
const packageBlockers = computed(() => {
  const item = selected.value
  if (!item) return []
  const requirements = selectedManifest.value?.dependencies ?? item.dependencyIds.map(id => ({ id }))
  return pluginRequirementIssues(requirements, admin.plugins, new Set([item.id]))
})
const versionChanges = computed(() => {
  const id = selected.value?.id
  if (!id) return []
  return admin.visibleChanges.filter(item => item.targetId === id && item.targetType === 'plugin'
    && versionActions.has(item.action) && (item.before !== item.after || item.action === '登记插件包功能'))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map((item, index, history) => ({
      ...item,
      label: item.before && item.before !== '无' && item.before !== item.after
        ? `v${item.before} → v${item.after}`
        : `${index === history.length - 1 ? '首次安装' : '重新安装'} v${item.after}`,
    }))
})

const registrationSteps = {
  delivery: [
    { title: '校验插件包', detail: '核对每个插件的版本与依赖。' },
    { title: '模拟安装与升级', detail: '按预检结果处理插件，已有插件保留原位置。' },
    { title: '保存结果', detail: '保存插件及关联实例，记录版本变更。' },
  ],
  install: [
    { title: '校验清单与依赖', detail: '核对 Bundle 标识、版本及必需依赖。' },
    { title: '模拟安装组件', detail: '按清单准备 Bundle 组件和待登记的实例。' },
    { title: '登记能力应用', detail: '保存 Bundle、关联实例和首次安装记录。' },
  ],
  upgrade: [
    { title: '校验目标版本', detail: '核对升级清单、原实例和必需依赖。' },
    { title: '准备整包覆盖', detail: '准备目标版本，沿用原实例、配置和授权。' },
    { title: '应用新版本', detail: '提交新版并写入版本变更记录。' },
  ],
  pending: [
    { title: '检查安装依赖', detail: '确认需要补齐的必需依赖。' },
    { title: '保存待安装记录', detail: '保留清单，依赖就绪后可重试安装。' },
  ],
}
type RegistrationMode = keyof typeof registrationSteps
interface RegistrationProgress {
  mode: RegistrationMode
  name: string
  versions: string
  step: number
  result?: AdminPlugin
  summary?: string
  target?: string
  error?: string
}
const stepLabels = { waiting: '待处理', running: '进行中', done: '已完成', failed: '失败' }
const stepIcons = { waiting: undefined, running: LoaderCircle, done: Check, failed: CircleAlert }

const editor = ref(false)
const authorizationUpgrade = ref<{ bundleId: string; version: string }>()
const importTarget = ref('')
const rootImport = computed(() => !importTarget.value && !projectId.value)
const sampleActions = computed(() => [
  { label: importTarget.value ? '模拟升级' : '单个插件', icon: FlaskConical, load: loadDemoManifest },
  ...(rootImport.value ? [
    { label: '插件包', icon: Package, load: loadDeliveryDemo },
    { label: '资源扩展', icon: resourceIcons.能力扩展, load: () => {
      previewManifest(pluginDirectoryExample, '业务规则引擎.demo.json')
      usingDemo.value = true
    } },
    { label: '版本差异', icon: List, load: loadVersionDemo },
  ] : []),
])
const movingImport = ref(false)
const manifestFile = ref<HTMLInputElement>()
const importManifest = ref<PluginPackage>()
const delivery = ref<PluginDelivery>()
const upgrades = ref(new Set<string>())
const singleDestination = ref('')
const deliveryPreview = computed(() => {
  if (!rootImport.value || !delivery.value) return {}
  try {
    const plan = packageImports.planDelivery(delivery.value, sourceFile.value, upgrades.value)
    return { plan, error: plan.error }
  }
  catch (error) { return { error: (error as Error).message } }
})
const noDeliveryChanges = computed(() => deliveryPreview.value.plan?.newIds.length === 0 && !upgrades.value.size)
function chooseUpgrade(id: string, selected: boolean) {
  if (selected) upgrades.value.add(id)
  else upgrades.value.delete(id)
}
const isReading = ref(false)
const sourceFile = ref('')
const manifestError = ref('')
const usingDemo = ref(false)
const registration = ref<RegistrationProgress>()
let manifestRead = 0
const registering = computed(() => Boolean(registration.value && !registration.value.result && !registration.value.error))
onBeforeRouteLeave(() => !registering.value)
onBeforeRouteUpdate(() => !registering.value)
onBeforeUnmount(() => { registration.value = undefined })
const existing = computed(() => importManifest.value ? pluginById.value.get(importManifest.value.id) : undefined)
const upgradeTarget = computed(() => pluginById.value.get(importTarget.value))
const alreadyInstalled = computed(() => existing.value && !existing.value.pendingInstallation
  && existing.value.version === importManifest.value?.version)
const manifestConflict = computed(() => {
  const pack = importManifest.value
  if (!pack) return deliveryPreview.value.error ?? ''
  if (importTarget.value && pack.id !== importTarget.value) return '所选清单的标识与当前插件不一致。'
  if (importTarget.value && !upgradeTarget.value) return '当前插件已不存在，请重新选择。'
  const issue = packageImports.registrationIssue(pack)
  if (issue) return issue
  if (importTarget.value && alreadyInstalled.value) return `当前已是 v${pack.version}，请选择更高版本的插件。`
  return ''
})
const upgrading = computed(() => Boolean(existing.value && !existing.value.pendingInstallation
  && !alreadyInstalled.value && !manifestConflict.value))
const importBlockers = computed(() => importManifest.value && !manifestConflict.value && !alreadyInstalled.value
  ? packageImports.dependencyIssues(importManifest.value) : [])
const needsUpgradeDetail = computed(() => upgrading.value && !upgradeTarget.value && !importBlockers.value.length)
const importReady = computed(() => !isReading.value && !manifestConflict.value && !noDeliveryChanges.value && (deliveryPreview.value.plan
  || (importManifest.value && !needsUpgradeDetail.value && (!upgrading.value || !importBlockers.value.length))))
const registrationMode = computed<RegistrationMode>(() => upgrading.value ? 'upgrade' : importBlockers.value.length ? 'pending' : 'install')
const importLabel = computed(() => {
  const plan = deliveryPreview.value.plan
  if (plan && upgrades.value.size) return plan.newIds.length ? '确认导入并升级' : '确认升级'
  if (plan) return '确认导入'
  if (importTarget.value || upgrading.value) return '确认升级'
  if (alreadyInstalled.value) return '查看安装结果'
  return importBlockers.value.length ? '保存待安装' : '导入并安装'
})
const importFeatures = computed(() => {
  const pack = importManifest.value
  if (!pack) return []
  const retained = new Set(existing.value?.capabilityIds)
  return pack.features.map(feature => ({
    ...feature, retained: retained.has(packageImports.featureId(pack.id, feature.id)),
  }))
})
const removedFeatures = computed(() => {
  const pack = importManifest.value
  if (!pack || !existing.value || !upgrading.value) return []
  const nextIds = new Set(pack.features.map(item => packageImports.featureId(pack.id, item.id)))
  return existing.value.capabilityIds.filter(id => !nextIds.has(id)).map(id => featureById.value.get(id)?.name ?? id)
})
const impactOfUpgrade = computed(() => {
  const upgradingIds = upgrading.value && existing.value ? [existing.value.id] : [...upgrades.value]
  if (!upgradingIds.length) return ''
  const affected = new Set(upgradingIds.flatMap(id => [...admin.affectedByPluginIds(id)]))
  const names = capabilityNodes(platform).filter(item => affected.has(item.id)).map(item => item.name)
  return names.length ? names.slice(0, 3).join('、') + (names.length > 3 ? ` 等 ${names.length} 项` : '') : ''
})

function clearManifest() {
  manifestRead++
  importManifest.value = undefined
  delivery.value = undefined
  upgrades.value.clear()
  isReading.value = false
  singleDestination.value = ''
  sourceFile.value = ''
  manifestError.value = ''
  usingDemo.value = false
}

function openImport(id = '') {
  clearManifest()
  registration.value = undefined
  importTarget.value = id
  editor.value = true
}

async function goToUpgradeDetail() {
  const item = existing.value
  if (!item || !needsUpgradeDetail.value || manifestConflict.value || movingImport.value) return
  movingImport.value = true
  try {
    await router.push(pluginLocation(item.id, true))
    if (selected.value?.id === item.id) importTarget.value = item.id
  } finally {
    movingImport.value = false
  }
}

function previewManifest(contents: string, fileName: string) {
  clearManifest()
  try {
    const data = readPluginDelivery(contents)
    if ('bundles' in data) {
      if (importTarget.value) throw new Error('升级时请选择当前插件的单个 Bundle 清单。')
      if (projectId.value) throw new Error('包内仅支持导入单个插件。如需导入插件包，请返回「插件管理」。')
      delivery.value = data
    } else importManifest.value = data
    sourceFile.value = fileName
  } catch (error) {
    manifestError.value = error instanceof Error ? error.message : '无法读取插件清单。'
  }
}

function newDemoManifest() {
  let manifest = example
  let number = 1
  while (pluginById.value.has(manifest.id) || packageImports.registrationIssue(manifest)) {
    const suffix = `（演示 ${++number}）`
    manifest = {
      ...example,
      id: `${example.id}-${number}`,
      name: example.name + suffix,
      features: example.features.map(feature => ({ ...feature, name: feature.name + suffix })),
    }
  }
  return manifest
}

function upgradeDemoManifest(bundle: AdminPlugin): PluginPackage {
  const versionParts = /^(\d+\.\d+\.)(\d+)$/.exec(bundle.version)
  if (!versionParts) throw new Error('当前版本无法生成模拟清单，请选择 JSON 清单。')
  const usedVersions = new Set([...bundle.versions, ...(bundle.previousVersions ?? []), ...Object.keys(bundle.packageManifests ?? {})])
  let patch = BigInt(versionParts[2]!) + 1n
  while (usedVersions.has(versionParts[1] + String(patch))) patch++
  const version = versionParts[1] + String(patch)
  const current = bundle.packageManifests?.[bundle.version]
  const notification = { id: 'delivery-notification', name: '交付结果通知', requires: ['delivery-rules'] }
  if (current) {
    const isDeliveryDemo = bundle.id === example.id || bundle.id.startsWith(`${example.id}-`)
    const plugins = current.plugins
    if (isDeliveryDemo && plugins?.some(entry => entry.id === 'delivery-rules') && !plugins.some(entry => entry.id === notification.id)) {
      return { ...current, version, plugins: [...plugins, notification] }
    }
    return { ...current, version }
  }

  const [id] = bundle.capabilityIds
  const feature = id ? featureById.value.get(id) : bundle.removedCapability && { ...bundle.removedCapability, description: bundle.description }
  const type = pluginPackageFeatureTypes.find(type => type === feature?.type)
  if (!feature || !type || (!bundle.removedCapability && bundle.capabilityIds.length !== 1)) {
    throw new Error('当前 Bundle 缺少可用于演示的单实例清单。请在插件目录模拟导入，再从演示插件详情模拟升级。')
  }
  const deployment = capabilityNodes(platform).find(node => node.id === feature.id)?.deployment
  return {
    format: example.format, id: bundle.id, name: bundle.name, description: bundle.description,
    deliveryType: bundle.deliveryType ?? 'Bundle', version, plugins: bundle.plugins,
    dependencies: bundle.dependencyIds.map(id => ({ id })),
    features: [{ id: feature.id, name: feature.name, description: feature.description || bundle.description, type,
      directoryName: 'directoryName' in feature ? feature.directoryName : undefined,
      requires: deployment?.requiredIds ?? [], optional: deployment?.optionalIds ?? [] }],
  }
}

function loadDemoManifest() {
  try {
    const bundle = pluginById.value.get(importTarget.value)
    const manifest = bundle ? upgradeDemoManifest(bundle) : newDemoManifest()
    previewManifest(JSON.stringify(manifest), `${manifest.name}-${manifest.version}.demo.json`)
    usingDemo.value = Boolean(importManifest.value)
  } catch (error) {
    clearManifest()
    manifestError.value = error instanceof Error ? error.message : '无法生成模拟清单。'
  }
}

function loadDeliveryDemo() {
  previewManifest(pluginDeliveryExample, '合同管理.demo.json')
  usingDemo.value = true
}

function loadVersionDemo() {
  try {
    const sample = (id: string, version?: string) => {
      const bundle = pluginById.value.get(id)
      if (!bundle) throw new Error('此示例依赖的预置插件已卸载，请选择其他示例。')
      const manifest = bundle.packageManifests?.[bundle.version] ?? upgradeDemoManifest(bundle)
      return { ...manifest, version: version ?? bundle.version }
    }
    const provider = pluginById.value.get('plugin-sample-erp-material')
    if (!provider) throw new Error('此示例依赖的 ERP 插件已卸载，请选择其他示例。')
    const prior = pluginById.value.get('purchase-review-demo')
    const target = prior?.packageManifests?.[prior.version]?.dependencies.find(dep => dep.id === provider.id)?.versions?.[0]
    const erp = target ? sample(provider.id, target) : upgradeDemoManifest(provider)
    const review = { ...example, id: 'purchase-review-demo', name: '采购核对工作台插件',
      dependencies: [{ id: erp.id, versions: [erp.version] }], description: '核对采购清单与 ERP 物料信息。',
      features: [{ type: '工作台', id: 'review', name: '采购核对工作台', description: '核对采购物料。' }], plugins: undefined }
    const audit = { ...example, id: 'purchase-check-demo', name: '采购清单检查插件', description: '检查采购清单的完整性。',
      features: [{ type: '工具', id: 'audit', name: '采购清单检查', description: '检查采购清单。' }], plugins: undefined }
    previewManifest(JSON.stringify({ name: '采购核对', bundles: [erp, review, audit,
      sample('plugin-sample-knowledge'), sample('plugin-documents', '0.9.0')] }), '采购核对.demo.json')
  } catch (error) {
    clearManifest()
    manifestError.value = (error as Error).message
  }
}

function readManifestFile(event: Event) {
  const input = event.target as HTMLInputElement
  void previewFiles(input.files)
  input.value = ''
}

async function previewFiles(files?: FileList | null) {
  const file = files?.[0]
  if (!file || registering.value) return
  clearManifest()
  if (files.length > 1 && !rootImport.value) { manifestError.value = '请一次选择一个插件文件。'; return }
  const reading = manifestRead
  if (file.size > pluginPackageSizeLimit) { manifestError.value = '插件清单不能超过 256 KB。'; return }
  try {
    isReading.value = true
    const contents = await file.text()
    if (editor.value && reading === manifestRead) previewManifest(contents, file.name)
  } catch {
    if (editor.value && reading === manifestRead) manifestError.value = '读取插件文件失败。'
  } finally {
    if (reading === manifestRead) isReading.value = false
  }
}

function closeEditor(done: () => void) {
  if (!registering.value) done()
}

function stepStatus(current: RegistrationProgress, index: number): keyof typeof stepLabels {
  if (current.result || index < current.step) return 'done'
  if (index > current.step) return 'waiting'
  return current.error ? 'failed' : 'running'
}

async function promptAuthorizationUpgrade() {
  const upgrade = authorizationUpgrade.value
  authorizationUpgrade.value = undefined
  if (!upgrade) return
  const bundle = pluginById.value.get(upgrade.bundleId)
  const id = bundle?.capabilityIds[0]
  if (!bundle || !id || bundle.capabilityIds.length !== 1 || bundle.version !== upgrade.version
    || installationStatus(bundle) !== '已安装' || !platform.canDistributeResource(id)) return

  const { pendingMemberIds } = management.bundleAuthorization(id, bundle)
  if (!pendingMemberIds.length) return
  try {
    await ElMessageBox.confirm(
      `「${bundle.name}」已升级至 v${upgrade.version}。是否立即统一更新全部 ${pendingMemberIds.length} 位已授权成员的授权版本？稍后也可在「能力应用」处理。`,
      '升级授权版本',
      { confirmButtonText: '立即升级授权版本', cancelButtonText: '稍后处理' },
    )
  } catch { return }

  if (platform.upgradeBundleAuthorization(id, upgrade.bundleId, upgrade.version, pendingMemberIds)) {
    ElMessage.success(`授权版本已更新至 v${upgrade.version}`)
  } else {
    ElMessage.warning('无法升级授权版本，请核对当前版本和有效授权后重试。')
  }
}

function openRegistrationResult(item: AdminPlugin) {
  const target = registration.value?.target
  clearManifest()
  editor.value = false
  void router.push(target !== undefined ? groupLocation(target) : pluginLocation(item.id, true))
}

async function saveDelivery(data: PluginDelivery) {
  const plan = deliveryPreview.value.plan
  const first = plan?.batch[0]
  if (!plan || plan.error || !first) return
  registration.value = { mode: 'delivery', name: data.name, versions: data.bundles.length + ' 个插件', step: 0 }
  const operation = registration.value
  try {
    for (let index = 0; index < registrationSteps.delivery.length; index++) {
      operation.step = index
      await new Promise<void>(resolve => window.setTimeout(resolve, 500))
      if (registration.value !== operation) return
    }
    if (!admin.canManagePlatform || plan !== deliveryPreview.value.plan) throw new Error('预检结果已变化，请返回清单重新核对。')
    const result = packageImports.importDelivery(data, sourceFile.value, upgrades.value)
    const count = (kind: string) => result.rows.filter(row => row.action === kind).length
    operation.target = plan.newIds.length ? result.target : undefined
    const actions = ['新安装', '升级', '待安装', '复用', '保留当前版本', '保留待安装记录', '保留异常记录']
    operation.summary = actions.filter(action => count(action)).map(action => `${action} ${count(action)} 个`).join('，') + '。'
    if (count('升级')) operation.summary += '成员授权版本可在「能力应用」中统一升级。'
    operation.result = pluginById.value.get(first.plugin.id)
  } catch (error) { operation.error = (error as Error).message }
}

async function save() {
  if (delivery.value && importReady.value && !registration.value) return saveDelivery(delivery.value)
  const pack = importManifest.value
  if (!pack || !importReady.value || registering.value) return
  if (alreadyInstalled.value && existing.value) {
    openRegistrationResult(existing.value)
    ElMessage.success('已打开原安装结果')
    return
  }

  const mode = registrationMode.value
  const currentVersion = existing.value?.version
  const fileName = sourceFile.value
  registration.value = {
    mode, name: pack.name, step: 0,
    versions: mode === 'upgrade' ? `v${currentVersion} → v${pack.version}` : `v${pack.version}`,
  }
  const operation = registration.value
  const steps = registrationSteps[mode]
  function validateRegistration() {
    if (!admin.canManagePlatform) throw new Error('当前账号无权导入或升级插件。')
    if (manifestConflict.value) throw new Error(manifestConflict.value)
    if (mode === 'upgrade' && importBlockers.value.length) throw new Error(importBlockers.value.join('；'))
    if (!importReady.value || registrationMode.value !== mode || existing.value?.version !== currentVersion || alreadyInstalled.value) {
      throw new Error('清单、版本或依赖状态已变化，请返回清单重新核对。')
    }
  }
  try {
    for (let index = 0; index < steps.length; index++) {
      operation.step = index
      await new Promise<void>(resolve => window.setTimeout(resolve, 600))
      if (registration.value !== operation) return
      if (index === 0 || index === steps.length - 1) validateRegistration()
    }
    const result = packageImports.importPackage(pack, fileName, projectId.value || singleDestination.value)
    operation.result = result
    if (mode === 'upgrade') authorizationUpgrade.value = { bundleId: result.id, version: result.version }
  } catch (error) {
    operation.error = error instanceof Error ? error.message : '无法保存插件及关联实例。'
  }
}

const maintenance = ref<'删除待安装记录' | '卸载插件' | '重试安装' | '重新加载'>()
const maintenanceId = ref('')
const maintenanceTarget = computed(() => pluginById.value.get(maintenanceId.value))
const removedDirectory = computed(() => platform.agentDirectories.find(item => maintenanceTarget.value?.capabilityIds.includes(item.extensionId)))
const affectedRoles = computed(() => {
  const menu = removedDirectory.value
  if (!menu || !admin.isAdmin) return []
  return admin.roles.filter(role => role.managementPermissions?.includes(menu.id)).map(role => role.name)
})
const maintenanceBusy = ref(false)
const maintenanceError = ref('')
const removing = computed(() => maintenance.value === '卸载插件' || maintenance.value === '删除待安装记录')
const removalIssues = computed(() => maintenanceTarget.value && removing.value ? packageImports.removalIssues(maintenanceTarget.value) : [])
function startMaintenance(remove: boolean, item = selected.value) {
  if (!item || !admin.canManagePlatform || maintenanceBusy.value) return
  maintenanceId.value = item.id
  maintenanceError.value = ''
  maintenance.value = item.pendingInstallation
    ? remove ? '删除待安装记录' : '重试安装'
    : remove ? '卸载插件' : '重新加载'
}
onBeforeRouteLeave(() => !maintenanceBusy.value)
onBeforeRouteUpdate(() => !maintenanceBusy.value)
watch(() => route.fullPath, () => { if (!maintenanceBusy.value) maintenance.value = undefined })
async function confirmMaintenance() {
  const item = maintenanceTarget.value
  const action = maintenance.value
  if (!item || !action || maintenanceBusy.value || removalIssues.value.length) return
  maintenanceBusy.value = true
  maintenanceError.value = ''
  const remove = removing.value
  try {
    await new Promise<void>(resolve => window.setTimeout(resolve, 800))
    if (!admin.canManagePlatform || maintenanceTarget.value !== item) throw new Error('权限或插件已变化，请重新核对。')
    if (remove) packageImports.removePlugin(item.id)
    else if (item.pendingInstallation) packageImports.retryInstallation(item.id)
    else if (!(item.enabled ? admin.checkPlugin(item.id) : admin.setPluginEnabled(item.id, true, { simulate: true }))) {
      throw new Error(item.lastError || '请检查插件依赖后重试。')
    }
    maintenance.value = undefined
    ElMessage.success(action + '成功')
  } catch (error) { maintenanceError.value = (error as Error).message }
  finally { maintenanceBusy.value = false }
  if (remove && !maintenanceError.value && !directoryOpen.value) void router.replace(groupLocation(projectId.value, true))
}
</script>

<template>
  <section class="page-surface page-with-control-inset plugin-page" :class="{ 'list-page': directoryOpen }" aria-label="插件管理">
    <PageHeader :title="selected?.name ?? (directoryOpen ? activeProject?.name ?? '插件管理' : '插件详情')" :parent="pageParents"
      :class="{ 'plugin-detail-controls': selected }">
      <template v-if="directoryOpen && admin.canManagePlatform" #actions>
        <el-button v-if="!activeProject" :icon="PackagePlus" @click="directory?.create()">新建插件包</el-button>
        <el-button type="primary" :icon="Upload" @click="openImport()">导入插件</el-button>
      </template>
      <template v-else-if="selected && selectedBundle" #actions>
        <RouterLink v-if="admin.canVisitAdmin('admin-activity') && isAdminRunLocation(route.query.returnTo)"
          class="el-button" :to="route.query.returnTo">查看原运行记录</RouterLink>
        <template v-if="admin.canManagePlatform">
          <el-button type="danger" plain @click="startMaintenance(true)">{{ selected.pendingInstallation ? '删除待安装记录' : '卸载' }}</el-button>
          <el-button v-if="selectedBundle.status !== '已安装'" type="primary" :disabled="!!packageBlockers.length" @click="startMaintenance(false)">
            {{ selected.pendingInstallation ? '重试安装' : '重新加载' }}
          </el-button>
          <el-button v-if="!selected.pendingInstallation" :type="selectedBundle.status === '已安装' ? 'primary' : 'default'" :icon="Upload" @click="openImport(selected.id)">升级</el-button>
        </template>
      </template>
      <div v-if="directoryOpen" class="page-toolbar page-tab-toolbar admin-list-toolbar plugin-filter-toolbar">
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search"
          :placeholder="searchLabel" :aria-label="searchLabel" clearable />
        <el-select v-model="statusFilter" class="filter-field admin-list-select" placeholder="安装状态"
          aria-label="安装状态筛选" clearable :value-on-clear="''">
          <el-option v-for="status in installationStatuses" :key="status" :label="status" :value="status" />
        </el-select>
        <el-select v-model="featureFilter" class="filter-field admin-list-select" placeholder="应用类型"
          aria-label="应用类型筛选" clearable :value-on-clear="''">
          <el-option v-for="type in pluginPackageFeatureTypes" :key="type" :label="pluginTypeLabel(type)" :value="type" />
        </el-select>
        <el-select v-if="!activeProject" v-model="scope" class="filter-field admin-list-select" aria-label="浏览范围"
          :clearable="scope !== 'groups'" :value-on-clear="''">
          <el-option label="按插件包" value="groups" /><el-option label="全部插件" value="all" />
        </el-select>
        <div v-if="listSummary" class="admin-list-count plugin-counts" :class="{ 'has-breakdown': display === 'list' && listSummary.breakdown }" role="status">
          <span>共 <strong>{{ listSummary.total }}</strong> 个插件</span>
          <template v-if="display === 'list' && listSummary.breakdown">
            <span>插件包 <strong>{{ listSummary.breakdown.groups }}</strong> 个，含 <strong>{{ listSummary.breakdown.grouped }}</strong> 个插件</span>
            <span>独立插件 <strong>{{ listSummary.breakdown.independent }}</strong> 个</span>
          </template>
        </div>
        <AdminViewSwitch v-model="display" class="plugin-views" />
      </div>
    </PageHeader>

    <div v-if="selected && selectedBundle" class="page-body plugin-detail">
      <header class="bundle-detail-header">
        <span class="bundle-detail-icon" :data-bundle-type="selectedBundle.type" aria-hidden="true">
          <component :is="selectedBundle.icon" :size="24" :stroke-width="1.65" />
        </span>
        <div class="bundle-detail-title">
          <p class="bundle-detail-name">{{ selected.name }}</p>
          <div class="bundle-detail-meta">
            <span class="bundle-detail-version">{{ selected.pendingInstallation ? '待安装 ' : '' }}v{{ selected.version }}</span>
            <span v-if="selectedBundle.type" class="bundle-detail-type">{{ pluginTypeLabel(selectedBundle.type) }}</span>
          </div>
        </div>
        <code class="bundle-identifier">{{ selected.id }}</code>
        <p v-if="selected.description" class="bundle-detail-description">{{ selected.description }}</p>
      </header>
      <el-alert v-if="selectedBundle.status !== '已安装'" class="bundle-install-alert" :title="selectedBundle.status"
        :description="issueDescription" :type="selected.pendingInstallation ? 'warning' : 'error'" :closable="false" show-icon />

      <div class="plugin-detail-layout">
        <section aria-labelledby="plugin-contents-heading" class="plugin-section plugin-detail-main">
          <div class="plugin-section-title"><h2 id="plugin-contents-heading">包含的组件</h2><span class="muted">{{ selectedPlugins.length }} 个</span></div>
          <ul v-if="selectedPlugins.length" class="plugin-entries">
            <li v-for="entry in selectedPlugins" :key="entry.id" class="plugin-runtime-entry">
              <span class="plugin-entry-icon plugin-component-icon" aria-hidden="true"><Puzzle :size="15" :stroke-width="1.7" /></span>
              <div class="plugin-entry-info">
                <strong>{{ entry.name }}</strong>
                <code v-if="entry.id !== entry.name" class="bundle-identifier">{{ entry.id }}</code>
                <span v-if="entry.requires.length" class="muted">依赖 {{ entry.requires.map(id => pluginEntryNames.get(id) ?? id).join('、') }}</span>
              </div>
            </li>
          </ul>
          <p v-else class="muted plugin-empty">暂无组件清单</p>
          <div class="plugin-section-title plugin-instance-title"><h2>能力应用实例</h2></div>
          <ul v-if="selectedFeatures.length" class="plugin-entries">
            <li v-for="item in selectedFeatures" :key="item.id" class="plugin-entry">
              <span class="plugin-entry-icon" aria-hidden="true">
                <component :is="resourceIcons[item.type] ?? Puzzle" :size="17" :stroke-width="1.7" />
              </span>
              <div class="plugin-entry-info">
                <strong>{{ item.name }}</strong>
                <span class="muted">{{ pluginTypeLabel(item.type) }} · {{ item.entryId }}</span>
              </div>
              <div class="plugin-entry-actions">
                <span class="plugin-entry-status" :class="{ 'needs-setup': item.registered?.needsSetup }">
                  {{ selected.removedCapability ? '已删除' : !item.registered ? '待登记' : item.registered.needsSetup ? '已登记 · 待配置' : '已登记' }}
                </span>
                <RouterLink v-if="item.actionLocation && admin.canVisitAdmin(item.actionLocation.name)" class="el-button el-button--small"
                  :to="item.actionLocation" :aria-label="`查看实例：${item.name}`">查看实例</RouterLink>
              </div>
            </li>
          </ul>
          <p v-else class="muted plugin-empty">暂无能力应用实例</p>
        </section>
        <aside class="plugin-detail-side" aria-label="来源与版本变更">
          <section aria-labelledby="plugin-source-heading" class="plugin-section">
            <h2 id="plugin-source-heading">来源信息</h2>
            <dl class="plugin-source">
              <div><dt>所属插件包</dt><dd><RouterLink :to="groupLocation(ownerGroup?.id ?? '')">{{ groupLabel(ownerGroup?.id ?? '') }}</RouterLink></dd></div>
              <div v-for="(origin, index) in origins" :key="index"><dt>原交付</dt><dd>{{ origin.name }} · v{{ origin.version }}</dd></div>
              <div><dt>交付来源</dt><dd>{{ selected.source || '未登记' }}</dd></div>
              <div v-if="selected.sourceFile"><dt>安装清单</dt><dd>{{ selected.sourceFile }}</dd></div>
            </dl>
          </section>
          <section v-if="requiredPackages.length" aria-labelledby="plugin-dependencies-heading" class="plugin-section plugin-history">
            <h2 id="plugin-dependencies-heading">依赖插件</h2>
            <ul class="plugin-history-list">
              <li v-for="dependency in requiredPackages" :key="dependency.id">
                <RouterLink v-if="dependency.package" :to="pluginLocation(dependency.id)">
                  {{ dependency.package.name }} v{{ dependency.package.version }}
                </RouterLink>
                <span v-else class="muted">{{ dependency.id }} · 缺少插件</span>
              </li>
            </ul>
          </section>
          <section aria-labelledby="plugin-history-heading" class="plugin-section plugin-history">
            <h2 id="plugin-history-heading">版本变更记录</h2>
            <ol v-if="versionChanges.length" class="plugin-history-list">
              <li v-for="item in versionChanges" :key="item.id">
                <strong>{{ item.label }}</strong>
                <span class="muted">{{ item.actor }} · <time :datetime="item.at">{{ formatVersionTime(item.at) }}</time></span>
                <p v-if="item.description" class="plugin-change-description">{{ item.description }}</p>
              </li>
            </ol>
            <p v-else class="muted plugin-empty">{{ selected.pendingInstallation ? '安装成功后将显示首次安装记录' : '暂无版本变更记录' }}</p>
          </section>
        </aside>
      </div>
    </div>

    <el-empty v-else-if="route.params.id" description="插件不存在" :image-size="80" />
    <AdminPluginDirectory v-else ref="directory" :cards="cards" :parent-id="projectId"
      :query="query" :status="statusFilter" :feature="featureFilter" :flat="!activeProject && scope === 'all'" :list="display === 'list'"
      @upgrade="openImport($event.id)" @remove="startMaintenance(true, $event)" />

    <el-dialog :model-value="!!maintenance" :title="maintenance" width="min(460px, calc(100vw - 28px))" align-center
      class="organization-dialog" append-to-body :show-close="!maintenanceBusy" :close-on-click-modal="false"
      :close-on-press-escape="!maintenanceBusy" @update:model-value="maintenance = undefined">
      <template v-if="maintenanceTarget">
        <strong>{{ maintenanceTarget.name }} · v{{ maintenanceTarget.version }}</strong>
        <p v-if="maintenanceBusy" role="status">正在模拟{{ maintenance }}，请稍候…</p>
        <el-alert v-else-if="removalIssues.length" type="warning" title="暂不能卸载" :description="removalIssues.join(' ')" :closable="false" show-icon />
        <p v-else-if="removing">{{ maintenanceTarget.pendingInstallation ? '确认删除待安装清单？' : '卸载将移除组织插件及对应的能力应用实例和配置，变更记录将保留。' }}</p>
        <p v-else>将重新检查依赖并模拟{{ maintenance }}。</p>
        <div v-if="removing && !maintenanceBusy && !removalIssues.length && removedDirectory" class="plugin-impact">
          将同时移除「{{ removedDirectory.name }}」菜单和对应的后台角色授权。重新安装后需手动授权。
          <p v-if="affectedRoles.length">受影响角色包括{{ affectedRoles.join('、') }}。</p>
        </div>
        <el-alert v-if="maintenanceError" :title="maintenanceError" type="error" :closable="false" show-icon />
      </template>
      <template #footer>
        <el-button v-if="!maintenanceBusy" @click="maintenance = undefined">{{ removalIssues.length ? '关闭' : '取消' }}</el-button>
        <el-button v-if="!removalIssues.length" :type="removing ? 'danger' : 'primary'" :loading="maintenanceBusy"
          @click="confirmMaintenance">确认{{ maintenance }}</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editor" :before-close="closeEditor" :title="importTarget ? '升级插件' : '导入插件'" class="organization-dialog"
      :show-close="!registering" :close-on-press-escape="!registering" :close-on-click-modal="!registration"
      :width="delivery && !registration ? 'min(800px, calc(100vw - 28px))' : 'min(580px, calc(100vw - 28px))'"
      align-center append-to-body @closed="promptAuthorizationUpgrade">
      <section v-if="registration" class="plugin-registration" aria-label="原型模拟进度">
        <div class="plugin-registration-heading">
          <div class="plugin-registration-identity">
            <strong>{{ registration.name }}</strong><span class="muted">{{ registration.versions }}</span>
          </div>
          <el-tag type="warning" effect="plain" size="small">原型模拟</el-tag>
        </div>
        <p v-if="registering" class="plugin-registration-announcement" role="status">
          正在{{ registrationSteps[registration.mode][registration.step]?.title }}
        </p>
        <ol class="plugin-registration-steps">
          <li v-for="(step, index) in registrationSteps[registration.mode]" :key="step.title"
            :data-state="stepStatus(registration, index)" :aria-current="registering && registration.step === index ? 'step' : undefined">
            <span class="plugin-step-icon" aria-hidden="true">
              <component :is="stepIcons[stepStatus(registration, index)]" :size="15" />
            </span>
            <div><strong>{{ step.title }}</strong><p>{{ step.detail }}</p></div>
            <span class="plugin-step-status">{{ stepLabels[stepStatus(registration, index)] }}</span>
          </li>
        </ol>
        <el-alert v-if="registration.result"
          :title="registration.summary ?? (registration.result.pendingInstallation ? '已保存待安装记录' : installationSuccessMessage(registration.result, registration.mode === 'upgrade'))"
          :type="!registration.summary && registration.result.pendingInstallation ? 'warning' : 'success'" :closable="false" show-icon />
        <el-alert v-else-if="registration.error" :title="registration.mode === 'upgrade' ? '升级失败' : '导入失败'"
          :description="registration.error"
          type="error" :closable="false" show-icon />
      </section>
      <template v-else>
        <input ref="manifestFile" type="file" hidden accept=".json,application/json" aria-label="插件 JSON 清单" @change="readManifestFile">
        <button v-if="!delivery && !importManifest" type="button" class="plugin-drop" :disabled="isReading"
          @click="manifestFile?.click()" @dragover.prevent @drop.prevent="previewFiles($event.dataTransfer?.files)">
          <Upload :size="24" />
          <strong>{{ isReading ? '读取清单…' : '点击选择文件，或拖放到这里' }}</strong>
          <span v-if="upgradeTarget">请选择「{{ upgradeTarget.name }}」高于 v{{ upgradeTarget.version }} 的升级清单</span>
          <span v-else-if="activeProject">仅支持单个插件，将导入「{{ activeProject.name }}」</span>
          <span v-else>支持单个插件或插件包，自动识别类型</span>
          <small>原型使用 JSON 清单 · 最大 256 KB</small>
        </button>
        <div v-else class="plugin-import-file">
          <Package :size="20" />
          <div>
            <strong>{{ sourceFile }}</strong>
            <small v-if="delivery">
              插件包 · <template v-if="deliveryPreview.plan?.newIds.length">{{ deliveryPreview.plan.existingGroupId ? '将复用根目录中的' : '将在根目录新建' }}</template>「{{ delivery.name }}」
            </small>
            <small v-else-if="activeProject && !existing && !importTarget">单个插件 · 将导入「{{ activeProject.name }}」</small>
            <small v-else>单个插件</small>
          </div>
          <el-button link type="primary" @click="manifestFile?.click()">重新选择</el-button>
        </div>
        <label v-if="rootImport && importManifest && !existing" class="plugin-destination">
          <span>导入位置</span>
          <el-select v-model="singleDestination" aria-label="导入位置" :empty-values="[null, undefined]">
            <el-option value="" label="未分组" />
            <el-option v-for="group in groups" :key="group.id" :value="group.id" :label="groupLabel(group.id)" />
          </el-select>
        </label>
        <AdminPluginDeliveryPreview v-if="deliveryPreview.plan" :plan="deliveryPreview.plan" @upgrade="chooseUpgrade" />
        <el-alert v-if="manifestConflict || manifestError" :title="manifestConflict || manifestError" type="error" :closable="false" show-icon />
        <template v-else-if="importManifest">
          <div class="plugin-import-identity">
            <strong>{{ importManifest.name }}</strong>
            <span v-if="upgrading && existing">当前 v{{ existing.version }} → 导入 v{{ importManifest.version }}</span>
            <span v-else>v{{ importManifest.version }}</span>
          </div>

          <el-alert v-if="alreadyInstalled" title="此版本已安装，将复用原插件并保留原位置。" type="info" :closable="false" show-icon />
          <el-alert v-else-if="importBlockers.length" class="plugin-upgrade-notice" :title="upgrading ? '暂时无法升级' : '依赖未就绪'"
            :description="importBlockers.join('；') + (upgrading ? '。请先解决依赖冲突，当前版本保持不变。' : '。可保存清单，依赖就绪后在详情重试安装。')"
            type="warning" :closable="false" show-icon />
          <el-alert v-else-if="needsUpgradeDetail" title="已有此插件，请前往插件详情确认升级。" type="info" :closable="false" show-icon />
          <el-alert v-else-if="usingDemo && !upgrading" title="清单校验通过，依赖已就绪。" type="success" :closable="false" show-icon />
          <h3 class="plugin-import-heading">{{ upgrading || alreadyInstalled ? '关联能力应用实例' : '安装后登记的能力应用实例' }}</h3>
          <ul v-if="importFeatures.length" class="plugin-spaced-list">
            <li v-for="item in importFeatures" :key="item.id">
              {{ pluginTypeLabel(item.type) }} · {{ item.name }}<span v-if="upgrading" class="muted"> · {{ item.retained ? '更新已有能力' : '新增' }}</span>
            </li>
          </ul>
          <p v-else class="muted plugin-empty">清单未声明可登记的能力</p>
          <template v-if="importManifest.plugins?.length">
            <h3 class="plugin-import-heading">包含的组件</h3>
            <ul class="plugin-spaced-list"><li v-for="entry in importManifest.plugins" :key="entry.id">{{ entry.name }}</li></ul>
          </template>
          <p v-if="removedFeatures.length" class="plugin-impact">新版移除：{{ removedFeatures.join('、') }}</p>
        </template>
        <el-alert v-if="(upgrades.size || upgrading) && !needsUpgradeDetail && !manifestConflict && !importBlockers.length"
          class="plugin-upgrade-notice" type="warning" :closable="false" show-icon
          :title="delivery ? `将升级 ${upgrades.size} 个组织插件` : '升级后，使用此插件的应用将共用新版本'"
          :description="(impactOfUpgrade ? '涉及「' + impactOfUpgrade + '」。' : '') + (delivery ? '保留原配置和授权' : '保留原位置、配置和授权') + '，成员授权版本需另行升级。'" />
      </template>
      <template #footer>
        <div v-if="registration" class="organization-dialog-actions">
          <el-button v-if="registering" type="primary" loading disabled>处理中</el-button>
          <el-button v-else-if="registration.summary && !registration.target" type="primary" @click="editor = false">完成</el-button>
          <el-button v-else-if="registration.result" type="primary" @click="openRegistrationResult(registration.result)">{{ registration.summary ? '查看导入结果' : '查看插件详情' }}</el-button>
          <el-button v-else type="primary" @click="registration = undefined">返回清单</el-button>
        </div>
        <div v-else class="plugin-dialog-footer">
          <div class="plugin-samples" role="group" aria-labelledby="plugin-samples-label">
            <span id="plugin-samples-label" class="muted">原型载入示例</span>
            <el-button v-for="sample in sampleActions" :key="sample.label" :icon="sample.icon" link type="primary"
              @click="sample.load()">{{ sample.label }}</el-button>
          </div>
          <el-dropdown class="plugin-sample-menu" trigger="click" placement="top-start" :persistent="false">
            <el-button link type="primary">原型载入示例<ChevronDown :size="14" /></el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="sample in sampleActions" :key="sample.label" :icon="sample.icon"
                  @click="sample.load()">{{ sample.label }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-button v-if="noDeliveryChanges" type="primary" @click="editor = false">关闭</el-button>
          <div v-else class="organization-dialog-actions">
            <el-button @click="editor = false">取消</el-button>
            <el-button v-if="needsUpgradeDetail" type="primary" :disabled="!!manifestConflict" :loading="movingImport"
              @click="goToUpgradeDetail">前往插件详情</el-button>
            <el-button v-else type="primary" :disabled="!importReady" @click="save">{{ importLabel }}</el-button>
          </div>
        </div>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.plugin-counts { display: flex; align-items: center; flex-wrap: wrap; max-width: 100%; row-gap: 4px; line-height: 1.3; }
.plugin-counts strong { font-weight: 600; color: var(--text); }
.plugin-counts span + span { margin-inline-start: 10px; padding-inline-start: 10px; border-inline-start: 1px solid var(--line); }
.plugin-counts + .plugin-views { margin-inline-start: 0; }
.plugin-drop { width: 100%; display: grid; justify-items: center; gap: 8px; padding: 22px 10px; overflow-wrap: anywhere; color: var(--text); border: 1px dashed var(--admin-control-border); border-radius: 12px; background: var(--admin-panel-tint); }
.plugin-drop svg, .plugin-import-file > svg { color: var(--muted); }
.plugin-drop:hover { border-color: var(--line-strong); }
.plugin-drop small, .plugin-import-file small { display: block; color: var(--text-secondary); font-size: 12px; }
.plugin-import-file, .plugin-destination { display: flex; align-items: center; gap: 12px; font-size: 13px; overflow-wrap: anywhere; }
.plugin-import-file { margin-bottom: 14px; padding: 12px; border-radius: 10px; background: var(--admin-panel-tint); }
.plugin-import-file div { flex: 1; min-width: 0; }
.plugin-destination { margin-bottom: 14px; }
.plugin-destination .el-select { flex: 1; min-width: 0; }
.plugin-upgrade-notice { margin-top: 12px; color: #92500a; }
.plugin-upgrade-notice :deep(.el-alert__description) { color: var(--text-secondary); }
.plugin-page [data-bundle-type="连接器"] { --bundle-icon-bg: #e5f4ef; --bundle-icon-fg: #1d6b58; }
.plugin-page [data-bundle-type="工具"] { --bundle-icon-bg: #efecfb; --bundle-icon-fg: #5a46a0; }
.plugin-page [data-bundle-type="能力扩展"] { --bundle-icon-bg: #e5f3f4; --bundle-icon-fg: #276b73; }
.plugin-detail-controls :deep(.page-title-start) { flex: 1 1 160px; }
.plugin-detail-controls :deep(.directory-path li:last-child),
.plugin-detail-controls :deep(.directory-path-current) { flex-shrink: 1; }
.plugin-detail { overflow-wrap: anywhere; }
.plugin-detail :deep(.el-alert__title) { color: var(--text); }
.bundle-detail-header {
  display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 3px 12px;
  padding-block: 6px 18px; border-bottom: 1px solid var(--line);
}
.bundle-detail-icon, .plugin-entry-icon { display: grid; place-items: center; flex: none; }
.bundle-detail-icon {
  grid-row: 1 / span 2; width: 48px; height: 48px; border-radius: 12px;
  background: var(--bundle-icon-bg, var(--surface-muted)); color: var(--bundle-icon-fg, var(--muted));
}
.plugin-entry-icon { width: 32px; height: 32px; border-radius: 8px; background: var(--surface-muted); color: var(--muted); }
.bundle-detail-title { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
.bundle-detail-name { min-width: 0; margin: 0; font-size: 24px; font-weight: 650; line-height: 1.3; }
.bundle-detail-meta { display: flex; align-items: center; gap: 10px; color: var(--text-secondary); font-size: 12px; }
.bundle-detail-version {
  padding: 1px 8px; border-radius: var(--radius-pill); background: var(--surface-hover);
  font-variant-numeric: tabular-nums;
}
.bundle-identifier { color: var(--text-secondary); font: 12px/1.5 ui-monospace, monospace; }
.bundle-detail-description { grid-column: 2; margin: 4px 0 0; color: var(--text-secondary); font-size: 14px; line-height: 1.6; white-space: pre-line; }
.bundle-install-alert { margin-top: 16px; }
.plugin-section-title, .plugin-entry-actions, .plugin-import-identity { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 10px; }
.plugin-detail-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(240px, 29%); align-items: start; gap: 24px; margin-top: 20px; }
.plugin-detail-main, .plugin-detail-side { min-width: 0; }
.plugin-detail-side { border-inline-start: 1px solid var(--line); padding-inline-start: 18px; }
.plugin-section h2 { margin: 0; font-size: 15px; }
.plugin-section-title .muted { font-size: 12px; }
.plugin-entries { margin: 7px 0 0; padding: 0; list-style: none; border-block: 1px solid var(--line); }
.plugin-entry { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 6px 10px; padding: 9px 0; }
.plugin-entry + .plugin-entry, .plugin-runtime-entry + .plugin-runtime-entry { border-top: 1px solid var(--line); }
.plugin-runtime-entry { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 10px; padding: 10px 0; }
.plugin-component-icon { background: var(--surface-hover); color: var(--text-secondary); }
.plugin-instance-title { margin-top: 16px; }
.plugin-entry-info { display: grid; gap: 2px; min-width: 0; font-size: 13px; }
.plugin-entry-info .muted, .plugin-entry-status { font-size: 12px; }
.plugin-entry-actions { justify-content: end; }
.plugin-entry-status { color: var(--text-secondary); }
.plugin-entry-status.needs-setup { color: var(--el-color-warning-dark-2); }
.plugin-source { display: grid; gap: 5px; margin: 8px 0 0; font-size: 13px; }
.plugin-source div { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 8px; }
.plugin-source dt { color: var(--text-secondary); }
.plugin-source dd { margin: 0; }
.plugin-history { border-top: 1px solid var(--line); margin-top: 16px; padding-top: 12px; }
.plugin-history-list { margin: 5px 0 0; padding: 0; list-style: none; font-size: 13px; }
.plugin-history-list li { display: grid; gap: 2px; padding: 7px 0; }
.plugin-history-list li + li { border-top: 1px solid var(--line); }
.plugin-history-list .muted { font-size: 12px; }
.plugin-change-description { margin: 2px 0 0; color: var(--text-secondary); line-height: 1.5; overflow-wrap: anywhere; }
.plugin-import-heading { margin: 8px 0 5px; font-size: 13px; }
.plugin-empty, .plugin-spaced-list, .plugin-impact { margin: 5px 0; }
.plugin-spaced-list { padding-inline-start: 20px; }
.plugin-dialog-footer { container-type: inline-size; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.plugin-dialog-footer .organization-dialog-actions { flex-wrap: nowrap; }
.plugin-samples { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; font-size: 13px; white-space: nowrap; }
.plugin-samples .el-button, .plugin-sample-menu .el-button { margin: 0; padding-inline: 0; font-size: 13px; }
.plugin-dialog-footer .plugin-sample-menu { display: none; }
@container (max-width: 510px) {
  .plugin-samples { display: none; }
  .plugin-dialog-footer .plugin-sample-menu { display: inline-flex; }
}
@container (max-width: 300px) {
  .plugin-dialog-footer .organization-dialog-actions .el-button { padding-inline: 8px; font-size: 13px; }
}
.plugin-import-identity { margin-block: 10px; }
.plugin-registration { display: grid; gap: 12px; }
.plugin-registration-heading { display: flex; align-items: start; justify-content: space-between; gap: 8px; }
.plugin-registration-identity { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
.plugin-registration-identity strong { color: var(--text); font-size: 16px; }
.plugin-registration-heading .el-tag { flex-shrink: 0; }
.plugin-registration-announcement { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.plugin-registration-steps { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.plugin-registration-steps li {
  --step-color: var(--muted);
  display: grid; position: relative; grid-template-columns: 26px minmax(0, 1fr) auto;
  align-items: start; gap: 10px; padding: 9px 6px; border-radius: var(--radius-surface);
}
.plugin-registration-steps li:not(:last-child)::before {
  content: ''; position: absolute; z-index: 0; top: 34px; bottom: -10px; inset-inline-start: 18px;
  border-inline-start: 1px solid var(--line);
}
.plugin-registration-steps li[data-state='running'] { --step-color: var(--link); background: var(--surface-muted); }
.plugin-registration-steps li[data-state='done'] { --step-color: var(--el-color-success-dark-2); }
.plugin-registration-steps li[data-state='failed'] { --step-color: var(--el-color-danger-dark-2); background: var(--el-color-danger-light-9); }
.plugin-step-icon {
  z-index: 1; display: grid; place-items: center; height: 26px; border: 1px solid var(--step-color);
  border-radius: 50%; color: var(--step-color); background: var(--surface);
}
.plugin-registration-steps li[data-state='waiting'] .plugin-step-icon { border-color: var(--line-strong); }
.plugin-registration-steps li[data-state='running'] svg { animation: plugin-step-spin 900ms linear infinite; }
.plugin-registration-steps strong { color: var(--text); }
.plugin-registration-steps p { margin: 2px 0 0; color: var(--muted); font-size: 12px; }
.plugin-step-status { padding-top: 2px; color: var(--step-color); font-size: 12px; white-space: nowrap; }
@keyframes plugin-step-spin { to { transform: rotate(1turn); } }
@media (prefers-reduced-motion: reduce) { .plugin-registration-steps li[data-state='running'] svg { animation: none; } }

@container (min-width: 1080px) {
  .plugin-filter-toolbar:has(.has-breakdown) { flex-wrap: nowrap; column-gap: 10px; }
  .plugin-filter-toolbar:has(.has-breakdown) > .admin-list-select { min-width: 114px; }
  .plugin-counts.has-breakdown { max-width: calc(100% - 644px); }
}
@container (max-width: 1079px) {
  .plugin-counts.has-breakdown { order: 3; flex-basis: 100%; }
  .plugin-counts.has-breakdown + .plugin-views { margin-inline-start: auto; }
}
@container (max-width: 910px) {
  .plugin-counts { order: 3; flex-basis: 100%; }
  .plugin-counts + .plugin-views { margin-inline-start: auto; }
}
@container (max-width: 410px) {
  .plugin-counts { font-size: 12px; }
  .plugin-counts span + span { margin-inline-start: 6px; padding-inline-start: 6px; }
}
@container (max-width: 374px) {
  .plugin-counts span:first-child { flex-basis: 100%; }
  .plugin-counts span:nth-child(2) { margin: 0; padding: 0; border: 0; }
}
@container (min-width: 640px) {
  .plugin-detail-controls :deep(.directory-path-nested) { flex-wrap: nowrap; }
  .plugin-detail-controls :deep(.directory-path-nested li:not(:first-child)) { flex-shrink: 1; }
  .plugin-detail-controls :deep(.directory-path-nested li:last-child) { flex: 1 1 120px; }
}
@container (max-width: 810px) {
  .plugin-detail-layout { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .plugin-detail-side { padding: 16px 0 0; border-inline-start: 0; border-top: 1px solid var(--line); }
}
@container (max-width: 520px) {
  .bundle-detail-name { font-size: 21px; }
  .plugin-filter-toolbar > .admin-list-search { flex-basis: calc(100% - 92px); }
  .plugin-views { order: 1; }
  .plugin-filter-toolbar > .admin-list-select { flex: 1 1 min(110px, 100%); order: 2; }
  .plugin-entry { grid-template-columns: auto minmax(0, 1fr); }
  .plugin-entry-actions { grid-column: 2; justify-content: start; }
}
</style>
