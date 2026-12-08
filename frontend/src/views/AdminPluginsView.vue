<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElOptionGroup } from 'element-plus'
import { Boxes, History, ListTree, Network, Package, Search, Settings2, Upload } from 'lucide-vue-next'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import PageHeader from '@/components/PageHeader.vue'
import AdminObjectChanges from '@/components/AdminObjectChanges.vue'
import { adminCapabilityLink, adminConnectionLocation } from '@/adminCatalogs'
import { pluginIssues, pluginRequirementIssues } from '@/adminDependencies'
import { useAdminListQuery } from '@/adminListQuery'
import { isAdminRunLocation } from '@/adminRunRoutes'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'
import { pluginFeatureId, pluginImportExample, pluginPackageSizeLimit, readPluginPackage, type PluginPackage } from '@/pluginPackage'
import { pluginManifest, pluginPackageFeatureTypes, type PluginDeliveryType } from '@/stores/organizationAdminData'
import { useUnsavedChanges } from '@/useUnsavedChanges'

const sections = [
  { id: 'overview', label: '启停与版本', icon: Settings2 },
  { id: 'contents', label: '包含功能', icon: ListTree },
  { id: 'dependencies', label: '依赖与影响', icon: Network },
  { id: 'changes', label: '变更记录', icon: History },
] as const
const deliveryTypes = ['Plugin', 'Bundle'] as const

const admin = useOrganizationAdminStore()
const platform = usePlatformStore()
const packageImports = usePluginPackageImportsStore()
const route = useRoute()
const router = useRouter()
const { field } = useAdminListQuery()
const query = field('q')
const deliveryFilter = field('delivery')
const featureFilter = field('feature')
const detailTab = field('tab', 'overview')
const section = computed(() => sections.find(item => item.id === detailTab.value) ?? sections[0])
const selected = computed(() => admin.plugins.find(item => item.id === route.params.id))
const listLocation = computed(() => ({
  name: 'admin-plugins',
  params: { id: '' },
  query: { q: route.query.q, delivery: route.query.delivery, feature: route.query.feature },
}))
const features = computed(() => [
  ...admin.capabilities.map(item => ({
    id: item.id, name: item.name, description: item.description,
    type: item.type,
    detail: adminCapabilityLink(item),
    readiness: !item.enabled ? '已停用' : item.ready ? '可用' : '依赖待处理',
  })),
  ...admin.connections.filter(item => item.type !== '模型').map(item => ({
    id: item.id, name: item.name, description: item.type, type: '连接器' as const,
    detail: adminConnectionLocation(item),
    readiness: item.status,
  })),
  ...platform.capabilityExtensions.map(item => ({
    id: item.id, name: item.name, description: item.description, type: '能力扩展' as const,
    detail: { name: 'admin-extensions', query: { q: item.name } },
    readiness: 'enabled' in item ? item.enabled ? '已启用' : '已停用' : '',
  })),
])
const importFeatureGroups = computed(() => pluginPackageFeatureTypes.map(type => ({
  type,
  items: features.value.filter(item => item.type === type),
})).filter(group => group.items.length))
const featureById = computed(() => new Map(importFeatureGroups.value.flatMap(group => group.items.map(item => [item.id, item] as const))))
const pluginById = computed(() => new Map(admin.plugins.map(item => [item.id, item])))
const groupedFeatures = computed(() => {
  if (!selected.value) return []
  const included = selected.value.capabilityIds.flatMap(id => {
    const item = featureById.value.get(id)
    return item ? [item] : []
  })
  return pluginPackageFeatureTypes.map(type => ({
    type, items: included.filter(item => item.type === type),
  })).filter(group => group.items.length)
})
const filtered = computed(() => {
  const keyword = query.value.trim().toLocaleLowerCase()
  return admin.plugins.flatMap(item => {
    if (deliveryFilter.value && item.deliveryType !== deliveryFilter.value) return []
    const included = item.capabilityIds.flatMap(id => {
      const feature = featureById.value.get(id)
      return feature ? [feature] : []
    })
    if (featureFilter.value && !included.some(feature => feature.type === featureFilter.value)) return []
    const matches = [item.name, item.description, item.id, ...included.map(feature => feature.name)]
      .some(value => value.toLocaleLowerCase().includes(keyword))
    if (!matches) return []
    const counts = pluginPackageFeatureTypes.flatMap(type => {
      const count = included.filter(feature => feature.type === type).length
      return count ? [`${type} ${count} 项`] : []
    })
    return [{ item, summary: counts.join(' · '), candidates: item.versions.filter(version =>
      version !== item.version && !item.previousVersions?.includes(version)) }]
  })
})
const affected = computed(() => {
  if (!selected.value) return []
  const ids = admin.affectedByPluginIds(selected.value.id)
  return features.value.filter(item => ids.has(item.id))
})
const affectedOutsidePackage = computed(() => affected.value.filter(item => !selected.value?.capabilityIds.includes(item.id)))
const selectedManifest = computed(() => selected.value?.packageManifests?.[selected.value.version])
const packageBlockers = computed(() => selectedManifest.value ? packageImports.dependencyIssues(selectedManifest.value) : [])
const dependencies = computed(() => {
  const item = selected.value
  if (!item) return []
  const requirements = selectedManifest.value?.dependencies ?? item.dependencyIds.map(id => ({ id }))
  return requirements.map(requirement => ({
    id: requirement.id, name: pluginById.value.get(requirement.id)?.name ?? requirement.id,
    issues: pluginRequirementIssues([requirement], admin.plugins, new Set([item.id])),
    exists: pluginById.value.has(requirement.id),
  }))
})

const editor = ref(false)
const importTarget = ref('')
const manifestFile = ref<HTMLInputElement>()
const importManifest = ref<PluginPackage>()
const manifestError = ref('')
let manifestRead = 0
const draft = reactive({
  name: '', description: '', version: '', source: '', deliveryType: 'Plugin' as PluginDeliveryType,
  dependencyIds: [] as string[], capabilityIds: [] as string[],
})
const editorDirty = ref(false)
const { beforeClose, confirmDiscard } = useUnsavedChanges(computed(() => editor.value && editorDirty.value))
const importingVersion = computed(() => pluginById.value.get(importTarget.value))
const manifestConflict = computed(() => importManifest.value
  ? (importTarget.value && importManifest.value.id !== importTarget.value ? '清单的插件标识须与当前交付件一致。' : packageImports.registrationIssue(importManifest.value)) : '')
const importReady = computed(() => importManifest.value ? !manifestConflict.value && !manifestError.value : !manifestError.value && !importingVersion.value?.packageManifests
  && draft.name.trim() && /^\d+\.\d+\.\d+$/.test(draft.version.trim()) && (draft.deliveryType !== 'Bundle' || draft.capabilityIds.length > 0))
const confirmation = ref<{ action: 'state' } | { action: 'version'; version: string }>()
const versionPreview = computed(() => {
  const item = selected.value
  if (!item || confirmation.value?.action !== 'version') return
  const pack = item.packageManifests?.[confirmation.value.version]
  const manifest = pluginManifest(item, confirmation.value.version)
  const currentIds = item.capabilityIds
  const proposed = pack ? pack.features.map(feature => pluginFeatureId(pack.id, feature.id)) : manifest.capabilityIds
  return {
    added: proposed.filter(id => !currentIds.includes(id)).map(id =>
      pack?.features.find(feature => pluginFeatureId(pack.id, feature.id) === id)?.name ?? featureById.value.get(id)?.name ?? id),
    removed: currentIds.filter(id => !proposed.includes(id)).map(id => featureById.value.get(id)?.name ?? id),
    retained: proposed.filter(id => currentIds.includes(id)).length,
    missingFeatures: pack ? [] : proposed.filter(id => !featureById.value.has(id)),
    unavailable: pack ? packageImports.dependencyIssues(pack) : manifest.dependencyIds.flatMap(id => pluginIssues(id, admin.plugins, new Set([item.id]))),
  }
})

watch(() => selected.value?.id, () => { confirmation.value = undefined })

function pluginLocation(id: string, tab?: string) {
  return { ...listLocation.value, params: { id }, query: { ...listLocation.value.query, ...(tab ? { tab } : {}) } }
}

function selectImportTarget(id: string) {
  const item = pluginById.value.get(id)
  importTarget.value = item?.id ?? ''
  Object.assign(draft, {
    name: item?.name ?? '', description: item?.description ?? '', version: '', source: item?.source ?? '',
    deliveryType: item?.deliveryType ?? 'Plugin',
    dependencyIds: [...(item?.dependencyIds ?? [])], capabilityIds: (item?.capabilityIds ?? []).filter(id => featureById.value.has(id)),
  })
}

function openImport(id = '') {
  clearManifest()
  selectImportTarget(id)
  editorDirty.value = false
  editor.value = true
}

function clearManifest() {
  manifestRead++
  importManifest.value = undefined
  manifestError.value = ''
}

function previewManifest(contents: string) {
  clearManifest()
  try {
    importManifest.value = readPluginPackage(contents)
    editorDirty.value = true
  } catch (error) {
    manifestError.value = error instanceof Error ? error.message : '无法读取插件清单。'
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
    if (editor.value && reading === manifestRead) previewManifest(contents)
  } catch {
    if (editor.value && reading === manifestRead) manifestError.value = '读取插件文件失败。'
  }
}

async function changeImportTarget(id: string) {
  if (!await confirmDiscard()) return
  selectImportTarget(id)
  editorDirty.value = false
}

async function cancelEditor() {
  if (await confirmDiscard()) editor.value = false
}

function save() {
  if (!importReady.value) return
  if (importManifest.value) {
    const pack = importManifest.value
    try {
      const result = packageImports.importPackage(pack)
      editorDirty.value = false
      editor.value = false
      void router.push(pluginLocation(result.id, result.pendingInstallation || result.version !== pack.version ? undefined : 'contents'))
      ElMessage.success(result.pendingInstallation ? '已暂存插件包，请补齐必需插件后继续安装'
        : result.version === pack.version ? '插件功能已进入能力与资源' : '已登记候选版本')
    } catch (error) { manifestError.value = error instanceof Error ? error.message : '无法导入插件包。' }
    return
  }
  const current = importingVersion.value
  if (current?.versions.includes(draft.version.trim())) return void ElMessage.warning('该版本已登记，请输入其他版本号。')
  if (!admin.savePlugin(draft, current?.id)) return void ElMessage.warning('请核对名称、版本号及所选功能和依赖。')
  const created = current ?? admin.plugins.find(item => item.name === draft.name.trim())
  editorDirty.value = false
  editor.value = false
  if (created) void router.push(pluginLocation(created.id))
  ElMessage.success(current ? '已登记候选版本' : '已登记演示插件')
}

function confirm() {
  const item = selected.value
  const action = confirmation.value
  if (!item || !action) return
  if (action.action === 'version' && item.packageManifests?.[action.version]) {
    try {
      packageImports.activateVersion(item.id, action.version)
      confirmation.value = undefined
      if (item.pendingInstallation) detailTab.value = 'contents'
      ElMessage.success(item.pendingInstallation ? '插件功能已进入能力与资源' : '已切换版本')
    } catch (error) { ElMessage.error(error instanceof Error ? error.message : '版本切换失败。') }
    return
  }
  const saved = action.action === 'version'
    ? admin.setPluginVersion(item.id, action.version, { simulate: true })
    : admin.setPluginEnabled(item.id, !item.enabled, { simulate: true })
  if (!saved) return void ElMessage.warning((versionPreview.value?.unavailable ?? packageBlockers.value).join('；') || '依赖未就绪，请查看依赖与影响。')
  confirmation.value = undefined
  ElMessage.success(action.action === 'version' ? '已切换版本' : item.enabled ? '已启用插件' : '已停用插件')
}
</script>

<template>
  <section class="page-surface page-with-control-inset" :class="route.params.id ? 'configuration-page' : 'list-page'" aria-label="插件包管理">
    <PageHeader :title="selected?.name ?? (route.params.id ? '插件详情' : '插件包管理')"
      :parent="route.params.id ? { label: '插件包管理', to: listLocation } : undefined">
      <template #actions>
        <RouterLink v-if="selected && admin.canVisitAdmin('admin-activity') && isAdminRunLocation(route.query.returnTo)"
          class="el-button" :to="route.query.returnTo">查看原运行记录</RouterLink>
        <el-button v-if="selected" :icon="Upload" @click="openImport(selected.id)">导入新版本</el-button>
        <el-button v-else-if="!route.params.id" type="primary" :icon="Upload" @click="openImport()">导入插件</el-button>
      </template>
      <div v-if="!route.params.id" class="page-toolbar page-tab-toolbar admin-list-toolbar plugin-filter-toolbar">
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search"
          placeholder="搜索插件或包含的功能" aria-label="搜索插件" clearable />
        <el-select v-model="deliveryFilter" class="filter-field admin-list-select" placeholder="交付类型"
          aria-label="交付类型" clearable :value-on-clear="''">
          <el-option v-for="type in deliveryTypes" :key="type" :label="type" :value="type" />
        </el-select>
        <el-select v-model="featureFilter" class="filter-field admin-list-select" placeholder="包含功能"
          aria-label="包含功能筛选" clearable :value-on-clear="''">
          <el-option v-for="type in pluginPackageFeatureTypes" :key="type" :label="type" :value="type" />
        </el-select>
        <span class="admin-list-count" aria-live="polite">{{ filtered.length }} 个插件包</span>
      </div>
    </PageHeader>

    <div v-if="selected" class="page-body configuration-layout">
      <nav class="configuration-navigation" aria-label="插件详情导航">
        <ul class="configuration-section-list">
          <li v-for="item in sections" :key="item.id">
            <button type="button" class="configuration-section-button"
              :aria-current="section.id === item.id ? 'true' : undefined" aria-controls="plugin-detail-content"
              @click="detailTab = item.id">
              <component :is="item.icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
              {{ item.label }}
            </button>
          </li>
        </ul>
      </nav>
      <div id="plugin-detail-content" class="configuration-content">
        <div class="configuration-heading"><h2>{{ section.label }}</h2></div>

        <div v-if="section.id === 'overview'" class="plugin-panels">
          <el-alert v-if="packageBlockers.length" :title="packageBlockers.join('；')" type="warning" :closable="false" show-icon />
          <section class="panel configuration-panel">
            <h3>基本信息</h3>
            <dl class="admin-facts plugin-facts">
              <div><dt>交付类型</dt><dd>{{ selected.deliveryType ?? '未登记' }}</dd></div>
              <div><dt>插件 ID</dt><dd>{{ selected.id }}</dd></div>
              <div><dt>来源</dt><dd>{{ selected.source || '未登记' }}</dd></div>
              <div v-if="selected.description"><dt>说明</dt><dd>{{ selected.description }}</dd></div>
              <div><dt>组织状态</dt><dd class="plugin-row">
                <span>{{ selected.pendingInstallation ? '待安装' : selected.enabled ? '已启用' : '已停用' }}</span>
                <el-button v-if="selected.pendingInstallation" size="small" :disabled="!!packageBlockers.length"
                  @click="confirmation = { action: 'version', version: selected.version }">继续安装</el-button>
                <el-button v-else size="small" :disabled="!selected.enabled && !!packageBlockers.length"
                  @click="confirmation = { action: 'state' }">{{ selected.enabled ? '停用插件' : '启用插件' }}</el-button>
              </dd></div>
            </dl>
          </section>
          <section class="panel configuration-panel">
            <h3>版本</h3>
            <div v-for="version in [selected.version, ...selected.versions.filter(item => item !== selected?.version).reverse()]" :key="version" class="plugin-row">
              <div class="plugin-row-text">
                <strong>v{{ version }}</strong>
                <span class="muted">{{ version === selected.version ? selected.pendingInstallation ? '待安装版本' : '当前版本' : selected.previousVersions?.includes(version) ? '历史版本' : '候选版本' }}</span>
              </div>
              <el-button v-if="version !== selected.version" size="small" :aria-label="`预览切换至 v${version}`"
                @click="confirmation = { action: 'version', version }">预览切换</el-button>
            </div>
          </section>
        </div>

        <div v-else-if="section.id === 'contents'" class="plugin-panels">
          <section v-for="group in groupedFeatures" :key="group.type" class="panel configuration-panel">
            <h3>{{ group.type }} · {{ group.items.length }} 项</h3>
            <div v-for="item in group.items" :key="item.id" class="plugin-row">
              <div class="plugin-row-text">
                <strong>{{ item.name }}</strong>
                <span v-if="item.description" class="muted">{{ item.description }}</span>
              </div>
              <el-tag v-if="item.readiness" size="small" effect="plain" type="info">{{ item.readiness }}</el-tag>
              <RouterLink v-if="admin.canVisitAdmin(item.detail.name)" class="el-button el-button--small" :to="item.detail"
                :aria-label="`查看配置：${item.name}`">查看配置</RouterLink>
            </div>
          </section>
          <el-empty v-if="!groupedFeatures.length" description="暂无已登记功能" :image-size="72" />
        </div>

        <div v-else-if="section.id === 'dependencies'" class="plugin-panels">
          <section class="panel configuration-panel">
            <h3>依赖插件</h3>
            <div v-for="item in dependencies" :key="item.id" class="plugin-row">
              <RouterLink v-if="item.exists" :to="pluginLocation(item.id)">{{ item.name }}</RouterLink>
              <span v-else>{{ item.name }}</span>
              <span class="muted">{{ item.issues.join('；') || '依赖就绪' }}</span>
            </div>
            <p v-if="!dependencies.length" class="plugin-empty muted">无其他插件依赖</p>
          </section>
          <section class="panel configuration-panel">
            <h3>包外受影响功能 · {{ affectedOutsidePackage.length }} 项</h3>
            <div v-for="item in affectedOutsidePackage" :key="item.id" class="plugin-row">
              <RouterLink v-if="admin.canVisitAdmin(item.detail.name)" :to="item.detail">{{ item.name }}</RouterLink>
              <span v-else>{{ item.name }}</span>
              <span class="muted">{{ item.type }}</span>
            </div>
            <p v-if="!affectedOutsidePackage.length" class="plugin-empty muted">暂无包外受影响功能</p>
          </section>
        </div>

        <section v-else class="panel configuration-panel"><AdminObjectChanges :target-id="selected.id" /></section>
      </div>
    </div>

    <el-empty v-else-if="route.params.id" description="插件不存在" :image-size="80" />
    <div v-else-if="filtered.length" class="page-body admin-resource-grid plugin-grid list-scroll">
      <AssistantCard v-for="{ item, summary, candidates } in filtered" :key="item.id" :name="item.name" :description="item.description"
        :icon-component="item.deliveryType === 'Bundle' ? Boxes : Package" :detail="pluginLocation(item.id)"
        :metadata="summary || undefined">
        <template #subtitle>
          <div class="plugin-card-meta muted">
            <span>{{ item.deliveryType ?? '类型未登记' }} · v{{ item.version }}</span>
            <span v-if="candidates.length">{{ candidates.length }} 个候选版本</span>
          </div>
        </template>
        <template #actions>
          <AssistantCardAction kind="view" label="查看插件" text="查看详情" :name="item.name" :to="pluginLocation(item.id)" />
        </template>
      </AssistantCard>
    </div>
    <el-empty v-else description="没有符合条件的插件" :image-size="80" />

    <el-dialog v-model="editor" :before-close="beforeClose" title="导入插件" class="organization-dialog"
      width="min(540px, calc(100vw - 28px))" align-center append-to-body>
      <div class="page-toolbar">
        <input ref="manifestFile" type="file" hidden accept=".json,application/json" aria-label="插件清单 JSON 文件" @change="readManifestFile">
        <el-button :icon="Upload" @click="manifestFile?.click()">选择 JSON 清单</el-button>
        <el-button v-if="!importTarget" @click="previewManifest(pluginImportExample)">使用交付检查示例</el-button>
        <el-button v-if="importManifest || manifestError" text @click="clearManifest">清除清单</el-button>
      </div>
      <el-alert v-if="manifestError || manifestConflict" :title="manifestError || manifestConflict" type="error" :closable="false" show-icon />
      <template v-if="importManifest">
        <p><strong>{{ importManifest.name }}</strong> · {{ importManifest.deliveryType }} · v{{ importManifest.version }}</p>
        <ul><li v-for="feature in importManifest.features" :key="feature.id">{{ feature.type }} · {{ feature.name }}</li></ul>
        <el-alert v-if="packageImports.dependencyIssues(importManifest).length" :title="packageImports.dependencyIssues(importManifest).join('；')"
          description="当前可暂存清单。必需插件就绪后才登记组织功能。" type="warning" :closable="false" show-icon />
      </template>
      <p v-else-if="importingVersion?.packageManifests" class="plugin-dialog-note muted">请选择同一交付件的新版本清单。</p>
      <el-form v-else label-position="top" @submit.prevent="save" @input="editorDirty = true">
        <p class="plugin-dialog-note muted">也可登记已有功能的插件关联。</p>
        <el-form-item label="导入到">
          <el-select :model-value="importTarget" aria-label="导入到" @update:model-value="changeImportTarget">
            <el-option label="新插件" value="" />
            <el-option v-for="item in admin.plugins" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <div class="plugin-import-fields">
          <el-form-item label="交付类型" required>
            <el-select v-model="draft.deliveryType" aria-label="插件交付类型" :disabled="!!importingVersion?.deliveryType"
              @change="editorDirty = true">
              <el-option v-for="type in deliveryTypes" :key="type" :label="type" :value="type" />
            </el-select>
          </el-form-item>
          <el-form-item label="版本" required>
            <el-input v-model="draft.version" aria-label="版本" placeholder="例如 1.2.0" />
          </el-form-item>
        </div>
        <template v-if="!importingVersion">
          <el-form-item label="名称" required><el-input v-model="draft.name" aria-label="插件名称" maxlength="60" /></el-form-item>
          <el-form-item label="说明"><el-input v-model="draft.description" aria-label="插件说明" type="textarea" :rows="2" /></el-form-item>
        </template>
        <el-form-item label="来源"><el-input v-model="draft.source" aria-label="插件来源" maxlength="80" /></el-form-item>
        <el-form-item label="包含功能" :required="draft.deliveryType === 'Bundle'">
          <el-select v-model="draft.capabilityIds" multiple filterable collapse-tags collapse-tags-tooltip
            aria-label="插件包含功能" placeholder="选择包含的功能" @change="editorDirty = true">
            <el-option-group v-for="group in importFeatureGroups" :key="group.type" :label="group.type">
              <el-option v-for="item in group.items" :key="item.id" :value="item.id" :label="item.name" />
            </el-option-group>
          </el-select>
        </el-form-item>
        <el-form-item label="依赖插件">
          <el-select v-model="draft.dependencyIds" multiple filterable aria-label="依赖插件" @change="editorDirty = true">
            <el-option v-for="item in admin.plugins.filter(item => item.id !== importTarget)" :key="item.id" :value="item.id" :label="item.name" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="cancelEditor">取消</el-button>
        <el-button type="primary" :disabled="!importReady" @click="save">确认导入</el-button>
      </template>
    </el-dialog>

    <el-dialog :model-value="!!confirmation" :title="confirmation?.action === 'version' ? '确认版本切换' : '确认插件启停'"
      class="organization-dialog" width="min(500px, calc(100vw - 28px))" align-center append-to-body
      @update:model-value="(value: boolean) => { if (!value) confirmation = undefined }">
      <template v-if="selected && confirmation?.action === 'version' && versionPreview">
        <p v-if="selected.pendingInstallation">安装「{{ selected.name }}」v{{ confirmation.version }} 并登记组织功能。</p>
        <p v-else>「{{ selected.name }}」从 v{{ selected.version }} 切换到 v{{ confirmation.version }}。</p>
        <dl class="admin-facts">
          <div><dt>新增功能</dt><dd>{{ versionPreview.added.join('、') || '无' }}</dd></div>
          <div><dt>移除功能</dt><dd>{{ versionPreview.removed.join('、') || '无' }}</dd></div>
          <div><dt>保留功能</dt><dd>{{ versionPreview.retained }} 项</dd></div>
          <div v-if="affectedOutsidePackage.length">
            <dt>包外受影响功能</dt><dd>{{ affectedOutsidePackage.map(item => item.name).join('、') }}</dd>
          </div>
          <div v-if="versionPreview.unavailable.length">
            <dt>依赖未就绪</dt><dd>{{ versionPreview.unavailable.join('；') }}</dd>
          </div>
          <div v-if="versionPreview.missingFeatures.length">
            <dt>缺少功能</dt><dd>{{ versionPreview.missingFeatures.join('、') }}</dd>
          </div>
        </dl>
      </template>
      <template v-else-if="selected">
        <p>{{ selected.enabled ? '停用' : '启用' }}「{{ selected.name }}」，涉及 {{ affected.length }} 项功能。已有使用授权保留。</p>
        <ul v-if="affected.length" class="plugin-impact-list"><li v-for="item in affected" :key="item.id">{{ item.name }}</li></ul>
      </template>
      <template #footer>
        <el-button @click="confirmation = undefined">取消</el-button>
        <el-button type="primary" :disabled="Boolean(versionPreview && (versionPreview.unavailable.length || versionPreview.missingFeatures.length))"
          @click="confirm">确认变更</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped src="../configurationLayout.css"></style>
<style scoped>
.plugin-grid { grid-auto-rows: 1fr; }
.plugin-card-meta { display: flex; flex-wrap: wrap; gap: 2px 8px; margin-top: 3px; font-size: 12px; }
.plugin-panels { display: grid; gap: 12px; }
.plugin-facts { margin: 0; }
.plugin-facts > div:last-child { border-bottom: 0; }
.plugin-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; padding-block: 9px; }
.plugin-row + .plugin-row { border-top: 1px solid var(--line); }
.plugin-row-text { display: grid; flex: 1 1 140px; min-width: 0; gap: 4px; overflow-wrap: anywhere; }
.plugin-row-text .muted, .plugin-empty { font-size: 13px; }
.plugin-facts .plugin-row { padding: 0; }
.plugin-dialog-note { margin: 0 0 12px; }
.plugin-import-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.plugin-impact-list { max-height: 11rem; overflow: auto; }
@container (max-width: 640px) { .plugin-grid { grid-auto-rows: auto; } }
@container (max-width: 520px) {
  .plugin-filter-toolbar > .admin-list-search { flex-basis: calc(100% - 92px); }
  .plugin-filter-toolbar > .admin-list-count { order: 1; }
  .plugin-filter-toolbar > .admin-list-select { flex: 1 1 min(110px, 100%); order: 2; }
}
</style>
