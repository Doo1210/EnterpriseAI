<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { BookOpen, Cable, Check, CircleAlert, FileText, FlaskConical, LayoutGrid, LoaderCircle, Package, Puzzle, Search, Upload, Wrench } from 'lucide-vue-next'
import AssistantCard from '@/components/AssistantCard.vue'
import PageHeader from '@/components/PageHeader.vue'
import { adminCapabilityLink, adminConnectionLocation } from '@/adminCatalogs'
import { capabilityNodes, pluginRequirementIssues } from '@/adminDependencies'
import { useAdminListQuery } from '@/adminListQuery'
import { isAdminRunLocation } from '@/adminRunRoutes'
import { pluginImportExample, pluginPackageSizeLimit, readPluginPackage, type PluginPackage } from '@/pluginPackage'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { pluginPackageFeatureTypes, type AdminPlugin } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'
import { pluginDeliverySamples } from '@/stores/pluginPackageSamples'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { useUnsavedChanges } from '@/useUnsavedChanges'

const admin = useOrganizationAdminStore()
const platform = usePlatformStore()
const management = useResourceManagementStore()
const packageImports = usePluginPackageImportsStore()
const route = useRoute()
const router = useRouter()
const { field } = useAdminListQuery()
const query = field('q')
const statusFilter = field('status')
const featureFilter = field('feature')
const statuses = ['已安装', '待安装', '安装失败', '未加载'] as const
const featureIcons = { 工具: Wrench, 连接器: Cable, 能力扩展: Puzzle, 工作台: LayoutGrid }
const projectMemberIds = new Set(pluginDeliverySamples.flatMap(project => project.members.map(member => member.id)))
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
const listLocation = computed(() => ({
  name: 'admin-plugins',
  params: { id: '' },
  query: { q: route.query.q, status: route.query.status, feature: route.query.feature },
}))
const projectLocation = (id: string) => ({
  ...listLocation.value,
  query: { ...listLocation.value.query, project: id },
})
const activeProject = computed(() => pluginDeliverySamples.find(item => item.id === route.query.project))
const projectOpen = computed(() => Boolean(activeProject.value && !route.params.id))
const deliveryHistoryOpen = ref(false)
watch([activeProject, projectOpen], () => { deliveryHistoryOpen.value = false })
const directoryOpen = computed(() => !route.params.id && !projectOpen.value)
const pageParents = computed(() => {
  if (directoryOpen.value) return undefined
  const parents = [{ label: '插件管理', to: listLocation.value }]
  const project = activeProject.value
  if (project && selected.value && project.members.some(item => item.id === selected.value?.id)) {
    parents.push({ label: project.name, to: projectLocation(project.id) })
  }
  return parents
})

function pluginLocation(id: string, fromProject = false) {
  const project = activeProject.value
  return { ...(fromProject && project?.members.some(item => item.id === id) ? projectLocation(project.id) : listLocation.value), params: { id } }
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
  ...platform.capabilityExtensions.map(item => ({
    id: item.id, name: item.name, description: item.description, type: '能力扩展' as const,
    detail: { name: 'admin-extensions', query: { detail: item.id, q: item.name } }, needsSetup: false,
  })),
])
const featureById = computed(() => new Map(features.value.map(item => [item.id, item])))

function installationStatus(item: AdminPlugin) {
  if (item.pendingInstallation) return '待安装'
  if (item.loadStatus === '加载失败') return '安装失败'
  return item.loadStatus === '已加载' && item.enabled ? '已安装' : '未加载'
}

function includedFeatures(item: AdminPlugin) {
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
    return { ...item, registered, actionLocation: registered?.detail }
  })
})

function installationSuccessMessage(item: AdminPlugin, upgraded = false) {
  const count = includedFeatures(item).filter(feature => feature.registered).length
  return upgraded ? `覆盖升级成功 · 已同步 ${count} 项能力到「能力应用」`
    : `安装成功 · ${count} 项能力已自动登记到「能力应用」`
}

function bundleCard(item: AdminPlugin) {
  const included = includedFeatures(item)
  const type = included[0]?.type as keyof typeof featureIcons | undefined
  const icon = item.id === 'plugin-documents' ? FileText
    : item.id === 'plugin-sample-knowledge' ? BookOpen : type ? featureIcons[type] : Package
  return {
    item, included, type, icon,
    status: installationStatus(item),
  }
}

const selectedBundle = computed(() => selected.value ? bundleCard(selected.value) : undefined)

function bundlesInProject(project: typeof pluginDeliverySamples[number]) {
  return project.members.flatMap(member => {
    const item = pluginById.value.get(member.id)
    return item ? [bundleCard(item)] : []
  })
}
const projectMembers = computed(() => activeProject.value ? bundlesInProject(activeProject.value) : [])
const keyword = computed(() => query.value.trim().toLocaleLowerCase())

function matchesKeyword(values: string[]) {
  return values.some(value => value.toLocaleLowerCase().includes(keyword.value))
}

function matchesFilters(card: ReturnType<typeof bundleCard>) {
  return (!statusFilter.value || card.status === statusFilter.value)
    && (!featureFilter.value || card.included.some(feature => feature.type === featureFilter.value))
}

function matchesBundle(card: ReturnType<typeof bundleCard>) {
  return matchesKeyword([card.item.name, card.item.description, card.item.id, ...card.included.map(feature => feature.name)])
}

const directoryBundles = computed(() => admin.plugins
  .filter(item => !projectMemberIds.has(item.id))
  .map(item => bundleCard(item))
  .filter(card => matchesFilters(card) && matchesBundle(card)))
const directoryProjects = computed(() => pluginDeliverySamples.flatMap(project => {
  const members = bundlesInProject(project)
  const matchesProject = matchesKeyword([project.name, project.description])
  return members.some(card => matchesFilters(card) && (matchesProject || matchesBundle(card))) ? [{ ...project, members }] : []
}))
const directoryCount = computed(() => directoryBundles.value.length + directoryProjects.value.length)
const displayedBundles = computed(() => projectOpen.value ? projectMembers.value : directoryBundles.value)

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
    .map(item => ({
      ...item,
      label: item.before && item.before !== '无' && item.before !== item.after
        ? `v${item.before} → v${item.after}` : `首次安装 v${item.after}`,
    }))
})
const canRetry = computed(() => selectedManifest.value && selectedBundle.value?.status !== '已安装')

const registrationSteps = {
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
  error?: string
}
const stepLabels = { waiting: '待处理', running: '进行中', done: '已完成', failed: '失败' }
const stepIcons = { waiting: undefined, running: LoaderCircle, done: Check, failed: CircleAlert }

const editor = ref(false)
const authorizationUpgrade = ref<{ bundleId: string; version: string }>()
const importTarget = ref('')
const movingImport = ref(false)
const manifestFile = ref<HTMLInputElement>()
const importManifest = ref<PluginPackage>()
const sourceFile = ref('')
const manifestError = ref('')
const usingDemo = ref(false)
const registration = ref<RegistrationProgress>()
let manifestRead = 0
const registering = computed(() => Boolean(registration.value && !registration.value.result && !registration.value.error))
const { beforeClose, confirmDiscard } = useUnsavedChanges(computed(() => editor.value && !movingImport.value
  && !registering.value && !registration.value?.result && Boolean(importManifest.value)))
onBeforeRouteLeave(() => !registering.value)
onBeforeRouteUpdate(() => !registering.value)
onBeforeUnmount(() => { registration.value = undefined })
const existing = computed(() => importManifest.value ? pluginById.value.get(importManifest.value.id) : undefined)
const upgrading = computed(() => Boolean(existing.value && !existing.value.pendingInstallation
  && existing.value.version !== importManifest.value?.version))
const importInDetail = computed(() => Boolean(selected.value && selected.value.id === importTarget.value))
const needsUpgradeDetail = computed(() => upgrading.value && !importInDetail.value)
const upgradeDialog = computed(() => importInDetail.value && (upgrading.value
  || (selected.value && installationStatus(selected.value) === '已安装')))
const alreadyInstalled = computed(() => existing.value && existing.value.version === importManifest.value?.version
  && installationStatus(existing.value) === '已安装')
const manifestConflict = computed(() => {
  const pack = importManifest.value
  if (!pack) return ''
  if (importTarget.value && pack.id !== importTarget.value) return '所选清单的包标识与当前插件包不一致。'
  return packageImports.registrationIssue(pack)
})
const importBlockers = computed(() => importManifest.value ? packageImports.dependencyIssues(importManifest.value) : [])
const importReady = computed(() => importManifest.value && !manifestConflict.value && !needsUpgradeDetail.value
  && (!upgrading.value || !importBlockers.value.length))
const registrationMode = computed<RegistrationMode>(() => upgrading.value ? 'upgrade' : importBlockers.value.length ? 'pending' : 'install')
const importLabel = computed(() => {
  if (upgrading.value) return '确认覆盖'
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
  if (!upgrading.value || !existing.value) return []
  const ids = admin.affectedByPluginIds(existing.value.id)
  const included = existing.value.capabilityIds
  return features.value.filter(item => ids.has(item.id) && !included.includes(item.id))
})

function clearManifest() {
  manifestRead++
  importManifest.value = undefined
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
    importManifest.value = readPluginPackage(contents)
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
  const feature = id ? featureById.value.get(id) : undefined
  const type = pluginPackageFeatureTypes.find(type => type === feature?.type)
  if (!feature || !type || bundle.capabilityIds.length !== 1) {
    throw new Error('当前 Bundle 缺少可用于演示的单实例清单。请在插件目录模拟导入，再从演示插件详情模拟升级。')
  }
  const deployment = capabilityNodes(platform).find(node => node.id === feature.id)?.deployment
  return {
    format: example.format, id: bundle.id, name: bundle.name, description: bundle.description,
    deliveryType: bundle.deliveryType ?? 'Bundle', version, plugins: bundle.plugins,
    dependencies: bundle.dependencyIds.map(id => ({ id })),
    features: [{ id: feature.id, name: feature.name, description: feature.description || bundle.description, type,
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

async function readManifestFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  clearManifest()
  const reading = manifestRead
  if (file.size > pluginPackageSizeLimit) { manifestError.value = '插件清单不能超过 256 KB。'; return }
  try {
    const contents = await file.text()
    if (editor.value && reading === manifestRead) previewManifest(contents, file.name)
  } catch {
    if (editor.value && reading === manifestRead) manifestError.value = '读取插件文件失败。'
  }
}

async function cancelEditor() {
  if (await confirmDiscard()) editor.value = false
}

function closeEditor(done: () => void) {
  if (!registering.value) void beforeClose(done)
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
  clearManifest()
  editor.value = false
  void router.push(pluginLocation(item.id, true))
}

async function save() {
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
    const result = packageImports.importPackage(pack, fileName)
    operation.result = result
    if (mode === 'upgrade') authorizationUpgrade.value = { bundleId: result.id, version: result.version }
  } catch (error) {
    operation.error = error instanceof Error ? error.message : '无法保存插件及关联实例。'
  }
}

function retryInstallation() {
  if (!selected.value || packageBlockers.value.length) return
  try {
    const result = packageImports.retryInstallation(selected.value.id)
    ElMessage.success(installationSuccessMessage(result))
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '无法安装插件包。')
  }
}
</script>

<template>
  <section class="page-surface page-with-control-inset plugin-page" :class="{ 'list-page': directoryOpen || projectOpen }" aria-label="插件管理">
    <PageHeader :title="selected?.name ?? (projectOpen ? activeProject?.name ?? '项目交付包' : directoryOpen ? '插件管理' : '插件包详情')"
      :parent="pageParents">
      <template #actions>
        <el-button v-if="directoryOpen && admin.canManagePlatform" type="primary" :icon="Upload" @click="openImport()">导入插件</el-button>
        <el-button v-else-if="projectOpen" aria-haspopup="dialog" @click="deliveryHistoryOpen = true">交付历史</el-button>
      </template>
      <div v-if="directoryOpen" class="page-toolbar page-tab-toolbar admin-list-toolbar plugin-filter-toolbar">
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search"
          placeholder="搜索插件包或包内功能" aria-label="搜索插件包" clearable />
        <el-select v-model="statusFilter" class="filter-field admin-list-select" placeholder="安装状态"
          aria-label="安装状态筛选" clearable :value-on-clear="''">
          <el-option v-for="status in statuses" :key="status" :label="status" :value="status" />
        </el-select>
        <el-select v-model="featureFilter" class="filter-field admin-list-select" placeholder="包含能力"
          aria-label="包含能力筛选" clearable :value-on-clear="''">
          <el-option v-for="type in pluginPackageFeatureTypes" :key="type" :label="type" :value="type" />
        </el-select>
        <span class="admin-list-count" aria-live="polite">{{ directoryCount }} 个交付件</span>
      </div>
    </PageHeader>

    <div v-if="selected && selectedBundle" class="page-body plugin-detail">
      <header class="bundle-detail-header">
        <div class="page-title-row bundle-detail-toolbar">
          <span class="bundle-detail-icon" :data-bundle-type="selectedBundle.type" aria-hidden="true">
            <component :is="selectedBundle.icon" :size="24" :stroke-width="1.65" />
          </span>
          <div class="page-toolbar-controls">
            <RouterLink v-if="admin.canVisitAdmin('admin-activity') && isAdminRunLocation(route.query.returnTo)"
              class="el-button" :to="route.query.returnTo">查看原运行记录</RouterLink>
            <template v-if="admin.canManagePlatform">
              <el-button v-if="canRetry" type="primary" :disabled="!!packageBlockers.length" @click="retryInstallation">重试安装</el-button>
              <el-button v-else type="primary" :icon="Upload" @click="openImport(selected.id)">
                {{ selectedBundle.status === '已安装' ? '升级' : '导入安装包' }}
              </el-button>
            </template>
          </div>
        </div>
        <div class="bundle-detail-title">
          <p class="bundle-detail-name">{{ selected.name }}</p>
          <span class="bundle-detail-version">{{ selected.pendingInstallation ? '待安装 ' : '' }}v{{ selected.version }}</span>
          <span v-if="selectedBundle.type" class="bundle-detail-type">{{ selectedBundle.type }}</span>
        </div>
        <code class="bundle-identifier">{{ selected.id }}</code>
        <p v-if="selected.description" class="bundle-detail-description">{{ selected.description }}</p>
      </header>
      <el-alert v-if="selectedBundle.status !== '已安装'" class="bundle-install-alert" :title="selectedBundle.status"
        :description="packageBlockers.join('；') || selected.lastError || '导入后可重试安装并登记包内能力。'"
        type="warning" :closable="false" show-icon />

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
                <component :is="featureIcons[item.type as keyof typeof featureIcons] ?? Puzzle" :size="17" :stroke-width="1.7" />
              </span>
              <div class="plugin-entry-info">
                <strong>{{ item.name }}</strong>
                <span class="muted">{{ item.type }} · {{ item.entryId }}</span>
              </div>
              <div class="plugin-entry-actions">
                <span class="plugin-entry-status" :class="{ 'needs-setup': item.registered?.needsSetup }">
                  {{ !item.registered ? '待登记' : item.registered.needsSetup ? '已登记 · 待配置' : '已登记' }}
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
              <div><dt>交付来源</dt><dd>{{ selected.source || '未登记' }}</dd></div>
              <div v-if="selected.sourceFile"><dt>安装清单</dt><dd>{{ selected.sourceFile }}</dd></div>
            </dl>
          </section>
          <section v-if="requiredPackages.length" aria-labelledby="plugin-dependencies-heading" class="plugin-section plugin-history">
            <h2 id="plugin-dependencies-heading">依赖插件包</h2>
            <ul class="plugin-history-list">
              <li v-for="dependency in requiredPackages" :key="dependency.id">
                <RouterLink v-if="dependency.package" :to="pluginLocation(dependency.id)">
                  {{ dependency.package.name }} v{{ dependency.package.version }}
                </RouterLink>
                <span v-else class="muted">{{ dependency.id }} · 缺少插件包</span>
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
            <p v-else class="muted plugin-empty">暂无版本变更记录</p>
          </section>
        </aside>
      </div>
    </div>

    <el-empty v-else-if="route.params.id" description="插件包不存在" :image-size="80" />
    <section v-else-if="projectOpen || directoryCount" class="page-body plugin-section list-scroll" :aria-label="projectOpen ? '包内 Bundle' : '交付件目录'">
      <div v-if="projectOpen && activeProject" class="plugin-project-summary">
        <p class="plugin-description">{{ activeProject.description }}</p>
        <div class="plugin-section-title">
          <h2>包内 Bundle</h2><span class="muted">{{ projectMembers.length }} 个</span>
        </div>
      </div>
      <div v-if="!projectOpen || projectMembers.length" class="admin-resource-grid plugin-grid">
        <RouterLink v-for="project in directoryOpen ? directoryProjects : []" :key="project.id" :to="projectLocation(project.id)" class="plugin-folder">
          <div class="plugin-folder-heading">
            <span class="plugin-folder-cover" aria-hidden="true">
              <span v-for="{ item, icon, type } in project.members.slice(0, 3)" :key="item.id" class="plugin-folder-tile" :data-bundle-type="type">
                <component :is="icon" :size="13" :stroke-width="1.7" />
              </span>
            </span>
            <div>
              <h2>{{ project.name }}</h2>
              <span class="plugin-folder-count">{{ project.members.length }} 个 Bundle</span>
            </div>
          </div>
          <p>{{ project.description }}</p>
        </RouterLink>
        <AssistantCard v-for="{ item, status, icon, type } in displayedBundles" :key="item.id"
          :name="item.name" :description="item.description" :icon-component="icon" :data-bundle-type="type"
          :detail="pluginLocation(item.id, projectOpen)"
          :metadata="type" compact>
          <template #subtitle>
            <div class="plugin-card-meta muted">
              <span v-if="!projectOpen || !item.pendingInstallation">v{{ item.version }}</span>
              <el-tag v-if="status !== '已安装'" size="small" effect="plain" type="warning">{{ status }}</el-tag>
            </div>
          </template>
        </AssistantCard>
      </div>
      <p v-else class="muted plugin-empty">暂无包内 Bundle</p>
    </section>
    <el-empty v-else description="没有符合条件的交付件" :image-size="80" />

    <el-dialog v-if="projectOpen && activeProject" v-model="deliveryHistoryOpen" title="交付历史"
      width="min(520px, calc(100vw - 24px))" class="organization-dialog" align-center append-to-body>
      <table class="plugin-delivery-history" aria-label="项目原交付版本">
        <thead><tr><th scope="col">Bundle</th><th scope="col">原交付版本</th></tr></thead>
        <tbody>
          <tr v-for="member in activeProject.members" :key="member.id">
            <td>{{ pluginById.get(member.id)?.name ?? member.id }}</td>
            <td>v{{ member.deliveredVersion }}</td>
          </tr>
        </tbody>
      </table>
    </el-dialog>

    <el-dialog v-model="editor" :before-close="closeEditor" :title="upgradeDialog ? '升级插件' : '导入插件'" class="organization-dialog"
      :show-close="!registering" :close-on-press-escape="!registering" :close-on-click-modal="!registration"
      width="min(580px, calc(100vw - 28px))" align-center append-to-body @closed="promptAuthorizationUpgrade">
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
          :title="registration.result.pendingInstallation ? '已保存待安装记录' : installationSuccessMessage(registration.result, registration.mode === 'upgrade')"
          :type="registration.result.pendingInstallation ? 'warning' : 'success'" :closable="false" show-icon />
        <el-alert v-else-if="registration.error" :title="registration.mode === 'upgrade' ? '升级失败' : '导入失败'"
          :description="registration.error"
          type="error" :closable="false" show-icon />
      </section>
      <template v-else>
        <p class="plugin-dialog-note muted" role="status">{{ usingDemo ? '已载入模拟清单。核对并确认后，结果将保存在当前浏览器。' : '上传插件包 JSON 清单，预览组件、依赖和关联实例。' }}</p>
        <div class="page-toolbar plugin-file-toolbar">
          <input ref="manifestFile" type="file" hidden accept=".json,application/json" aria-label="插件包 JSON 清单" @change="readManifestFile">
          <el-button :icon="Upload" @click="manifestFile?.click()">{{ importManifest ? '重新选择清单' : '选择 JSON 清单' }}</el-button>
        </div>
        <el-alert v-if="manifestConflict || manifestError" :title="manifestConflict || manifestError" type="error" :closable="false" show-icon />
        <el-alert v-else-if="needsUpgradeDetail" title="此 Bundle 已存在，请在 Bundle 详情页覆盖升级。"
          type="info" :closable="false" show-icon />
        <template v-if="importManifest && !needsUpgradeDetail">
          <div class="plugin-import-identity">
            <strong>{{ importManifest.name }}</strong>
            <span v-if="upgrading && existing">v{{ existing.version }} → v{{ importManifest.version }}</span>
            <span v-else>v{{ importManifest.version }}</span>
          </div>
          <p class="muted plugin-file-name">{{ sourceFile }}</p>
          <el-alert v-if="importBlockers.length" :title="importBlockers.join('；')"
            :description="upgrading ? '依赖就绪后可覆盖升级。' : '可保存清单，依赖就绪后在详情重试安装。'"
            type="warning" :closable="false" show-icon />
          <el-alert v-else-if="usingDemo && !manifestConflict" title="清单校验通过，依赖已就绪。" type="success" :closable="false" show-icon />
          <h3 class="plugin-import-heading">安装后登记的能力应用实例</h3>
          <ul v-if="importFeatures.length" class="plugin-spaced-list">
            <li v-for="item in importFeatures" :key="item.id">
              {{ item.type }} · {{ item.name }}<span v-if="upgrading" class="muted"> · {{ item.retained ? '更新已有能力' : '新增' }}</span>
            </li>
          </ul>
          <p v-else class="muted plugin-empty">清单未声明可登记的能力</p>
          <template v-if="importManifest.plugins?.length">
            <h3 class="plugin-import-heading">包含的组件</h3>
            <ul class="plugin-spaced-list"><li v-for="entry in importManifest.plugins" :key="entry.id">{{ entry.name }}</li></ul>
          </template>
          <p v-if="removedFeatures.length" class="plugin-impact">新版移除：{{ removedFeatures.join('、') }}</p>
          <p v-if="impactOfUpgrade.length" class="plugin-impact">包外受影响能力：{{ impactOfUpgrade.map(item => item.name).join('、') }}</p>
        </template>
      </template>
      <template #footer>
        <div v-if="registration" class="organization-dialog-actions">
          <el-button v-if="registering" type="primary" loading disabled>处理中</el-button>
          <el-button v-else-if="registration.result" type="primary" @click="openRegistrationResult(registration.result)">查看插件详情</el-button>
          <el-button v-else type="primary" @click="registration = undefined">返回清单</el-button>
        </div>
        <div v-else class="plugin-dialog-footer">
          <el-button class="plugin-demo-button" type="warning" plain :icon="FlaskConical" :disabled="movingImport"
            @click="loadDemoManifest">原型模拟流程</el-button>
          <div class="organization-dialog-actions">
            <el-button @click="cancelEditor">取消</el-button>
            <el-button v-if="needsUpgradeDetail" type="primary" :disabled="!!manifestConflict" :loading="movingImport"
              @click="goToUpgradeDetail">前往 Bundle 详情</el-button>
            <el-button v-else type="primary" :disabled="!importReady" @click="save">{{ importLabel }}</el-button>
          </div>
        </div>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.plugin-grid { grid-auto-rows: 1fr; }
.plugin-grid :deep(.assistant-card) { background: var(--surface); border: 1px solid var(--line); box-shadow: none; }
.plugin-grid :deep(.assistant-card-description), .plugin-card-meta { overflow-wrap: anywhere; }
.plugin-card-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 9px; margin-top: 4px; font-size: 12px; }
.plugin-project-summary { display: grid; justify-items: start; gap: 10px; margin-bottom: 10px; }
.plugin-project-summary .plugin-description { margin: 0; overflow-wrap: anywhere; }
.plugin-delivery-history { width: 100%; border-collapse: collapse; font-size: 13px; }
.plugin-delivery-history th, .plugin-delivery-history td { padding-block: 8px; border-bottom: 1px solid var(--line); text-align: start; }
.plugin-delivery-history th { color: var(--text-secondary); }
.plugin-delivery-history :is(th, td):first-child { padding-inline-end: 16px; }
.plugin-delivery-history :is(th, td):last-child { width: 1%; white-space: nowrap; }
.plugin-delivery-history tbody tr:last-child td { border-bottom: 0; }
.plugin-grid:has(> .plugin-folder) { padding-top: 8px; }
.plugin-folder {
  --folder-fill: #fff7e6;
  --folder-border: #dfc08a;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  padding: 12px 14px 10px;
  border: 1px solid var(--folder-border);
  border-radius: 4px 12px 12px 12px;
  background: var(--folder-fill);
}
.plugin-folder::before {
  content: '';
  position: absolute;
  inset-block-start: -9px;
  inset-inline-start: -1px;
  inline-size: 78px;
  block-size: 9px;
  border: 1px solid var(--folder-border);
  border-block-end: 0;
  border-radius: 7px 10px 0 0;
  background: var(--folder-fill);
}
.plugin-folder:hover { --folder-fill: #fff1d4; --folder-border: #c89548; }
.plugin-folder-heading { display: flex; align-items: center; gap: 10px; }
.plugin-section .plugin-folder h2 { font-size: 18px; line-height: 1.35; overflow-wrap: anywhere; }
.plugin-folder-count, .plugin-folder p { color: #68532f; }
.plugin-folder-count { display: block; margin-top: 4px; font-size: 12px; }
.plugin-folder p { margin: 0; font-size: 13px; line-height: 1.5; }
.plugin-folder-cover {
  display: grid;
  grid-template: repeat(2, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr));
  flex: none;
  gap: 2px;
  width: 42px;
  height: 42px;
  padding: 3px;
  border: 1px solid var(--folder-border);
  border-radius: 9px;
  background: var(--surface);
}
.plugin-folder-tile { display: grid; place-items: center; min-width: 0; border-radius: 4px; }
.plugin-folder-tile:first-child { grid-row: span 2; }
.plugin-folder-tile:nth-child(2):last-child { grid-row: span 2; }
.plugin-folder-tile:only-child { grid-column: span 2; }
.plugin-page [data-bundle-type="连接器"] { --bundle-icon-bg: #e5f4ef; --bundle-icon-fg: #1d6b58; }
.plugin-page [data-bundle-type="工具"] { --bundle-icon-bg: #efecfb; --bundle-icon-fg: #5a46a0; }
.plugin-page [data-bundle-type="能力扩展"] { --bundle-icon-bg: #e5f3f4; --bundle-icon-fg: #276b73; }
.plugin-folder-tile, .plugin-grid :deep(.assistant-avatar), .bundle-detail-icon {
  background: var(--bundle-icon-bg, var(--soft));
  color: var(--bundle-icon-fg, var(--accent));
}
.plugin-detail { overflow-wrap: anywhere; }
.plugin-detail :deep(.el-alert__title) { color: var(--text); }
.bundle-detail-header { padding-block: 6px 22px; border-bottom: 1px solid var(--line); }
.bundle-detail-toolbar { min-height: 0; padding: 0; align-items: flex-start; }
.bundle-detail-icon, .plugin-entry-icon { display: grid; place-items: center; flex: none; }
.bundle-detail-icon { width: 48px; height: 48px; border-radius: 12px; }
.plugin-entry-icon { width: 32px; height: 32px; border-radius: 8px; background: var(--soft); color: var(--accent); }
.bundle-detail-title { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 12px; }
.bundle-detail-name { min-width: 0; margin: 0; font-size: 24px; font-weight: 650; line-height: 1.3; }
.bundle-detail-version {
  padding: 1px 8px; border-radius: var(--radius-pill); background: var(--surface-hover);
  color: var(--text-secondary); font-size: 12px; font-variant-numeric: tabular-nums;
}
.bundle-detail-type { color: var(--text-secondary); font-size: 12px; }
.bundle-identifier { color: var(--text-secondary); font: 12px/1.5 ui-monospace, monospace; }
.bundle-detail-header > .bundle-identifier { display: block; margin-top: 5px; }
.bundle-detail-description { margin: 7px 0 0; color: var(--text-secondary); font-size: 14px; line-height: 1.6; white-space: pre-line; }
.bundle-install-alert { margin-top: 16px; }
.plugin-section-title, .plugin-entry-actions, .plugin-import-identity { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 10px; }
.plugin-description { margin: 12px 0 0; font-size: 14px; }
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
.plugin-dialog-note { margin: 0 0 10px; }
.plugin-dialog-footer { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.plugin-dialog-footer .organization-dialog-actions { margin-inline-start: auto; }
.plugin-demo-button { border-style: dashed; }
.plugin-file-toolbar { justify-content: start; }
.plugin-import-identity { margin-top: 10px; }
.plugin-file-name { margin: 4px 0 10px; overflow-wrap: anywhere; }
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
.plugin-registration-steps li[data-state='running'] { --step-color: var(--accent); background: var(--soft); }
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
@container (max-width: 640px) {
  .plugin-grid { grid-auto-rows: auto; }
}
@container (max-width: 810px) {
  .plugin-detail-layout { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .plugin-detail-side { padding: 16px 0 0; border-inline-start: 0; border-top: 1px solid var(--line); }
}
@container (max-width: 520px) {
  .bundle-detail-name { font-size: 21px; }
  .plugin-filter-toolbar > .admin-list-search { flex-basis: calc(100% - 92px); }
  .plugin-filter-toolbar > .admin-list-count { order: 1; }
  .plugin-filter-toolbar > .admin-list-select { flex: 1 1 min(110px, 100%); order: 2; }
  .plugin-entry { grid-template-columns: auto minmax(0, 1fr); }
  .plugin-entry-actions { grid-column: 2; justify-content: start; }
}
</style>
