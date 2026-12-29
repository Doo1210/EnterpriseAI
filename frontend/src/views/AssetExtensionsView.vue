<script setup lang="ts">
import { computed, ref } from 'vue'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { organizationUseGrant } from '@/resourceCard'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { matchesProject, useDevelopmentPlugins } from '@/useDevelopmentPlugins'
import DevelopmentPluginCard from '@/components/DevelopmentPluginCard.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import AssetCatalog from '@/components/AssetCatalog.vue'
import PortalEntrySwitch from '@/components/PortalEntrySwitch.vue'
import { mcpDirectoryExtension } from '@/assetAccess'
import FilterTabs from '@/components/FilterTabs.vue'
import { cadExtensionId } from '@/stores/sessionExtensionSample'
import { extensionCategories, extensionTabs, pluginMenuNames } from '@/extensionCatalog'
import { capabilityExtensionLocation } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'

const management = useResourceManagementStore()
const route = useRoute()
const router = useRouter()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const tab = computed({
  get: () => extensionCategories.find(item => item.value === route.query.tab)?.value ?? '',
  set: (value: string) => { void router.push({ query: { ...route.query, tab: value || undefined } }) },
})
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => { void router.replace({ query: { ...route.query, q: value || undefined } }) },
})
const title = pluginMenuNames.扩展
const tabs = extensionTabs()
const entries = computed(() => access.extensionCatalogFor(platform.currentUser.id))
type Entry = typeof entries.value[number]
const filtered = computed(() => {
  const term = search.value.trim().toLowerCase()
  return entries.value.filter(item => (!tab.value || item.category.value === tab.value)
    && [item.name, item.description].some(value => value.toLowerCase().includes(term)))
})

function detail(item: Entry) {
  if (!item.entryEnabled || item.disabled) return
  if (item.category.kind === '工作台') return { name: 'workbench', params: { id: item.id } }
  if (item.category.kind === '能力扩展') return capabilityExtensionLocation(item.id, route.query)
}

function updateEntry(item: Entry, enabled: boolean) {
  if (item.disabled) return
  switch (item.category.kind) {
    case '工作台': return platform.setWorkbenchEntryEnabled(item.id, enabled)
    case '会话扩展': return toggleSession(item, enabled)
    case '能力扩展': return toggleResource(item, enabled)
  }
}

async function toggleSession(item: { id: string; name: string }, enabled: boolean) {
  const owner = platform.currentUser.id
  if (!enabled) {
    const unsaved = item.id === cadExtensionId ? [...platform.cadDrawings].filter(([key, drawing]) =>
      JSON.parse(key)[0] === owner && drawing.output && !drawing.output.savedId).length : 0
    const warning = unsaved ? `你有 ${unsaved} 份未保存的拆分结果。关闭后将丢失这些结果，可取消并返回会话保存。` : ''
    try {
      await ElMessageBox.confirm(
        warning + '所有会话中的相关标签将关闭，你名下的助理将无法继续调用此交互插件。已保存的文件和会话历史不受影响。',
        '关闭「' + item.name + '」？', { confirmButtonText: '确认关闭', cancelButtonText: '取消', type: 'warning', autofocus: false },
      )
    } catch { return }
  }
  if (owner !== platform.currentUser.id) return
  if (!platform.setSessionExtensionEnabled(item.id, enabled)) return ElMessage.warning('交互插件暂不可用，请检查授权和安装状态。')
  if (enabled) ElMessage.success('已开启「' + item.name + '」，可在会话右侧栏使用。')
}

const confirmingDisable = ref(false)

async function toggleResource(item: { id: string; name: string }, enabled: boolean) {
  if (confirmingDisable.value) return
  if (enabled) {
    access.setExtensionEntryEnabled(item.id, true)
    return
  }

  const memberId = platform.currentUser.id
  const count = access.affectedAssistantCount(item.id)
  const impact = (count
    ? `停用后，将从你的 ${count} 个助理及其草稿中移除相关配置。重新开启后需要手动添加。资源和授权不受影响。`
    : '「资源」和个人助理配置将隐藏对应菜单。')
    + (item.id === mcpDirectoryExtension.id ? '仍可在「连接插件」中查看已获授权的组织服务。' : '')
  confirmingDisable.value = true
  try {
    await ElMessageBox.confirm(
      impact,
      `停用「${item.name}」入口？`,
      { type: 'warning', confirmButtonText: '确认停用', confirmButtonType: 'danger', cancelButtonText: '取消', autofocus: false },
    )
  } catch {
    return
  } finally {
    confirmingDisable.value = false
  }
  if (platform.currentUser.id === memberId) access.setExtensionEntryEnabled(item.id, false)
}
const plugins = useDevelopmentPlugins()
const debugging = computed(() => plugins.value.filter(p => ['resource','session','workbench'].includes(p.debugType) && (!tab.value || tab.value === p.debugType)
  && matchesProject(p, search.value)))
</script>

<template>
  <AssetCatalog v-model:search="search" type="能力扩展" :title="title" :discover="false" :search-label="'搜索' + title" :count="filtered.length + debugging.length">
    <template #tabs><FilterTabs v-model="tab" :options="tabs" label="交互插件类型" /></template>
    <template #default="{ paging }">
      <div v-if="filtered.length || debugging.length" :ref="paging.bind" class="page-body asset-grid list-scroll">
        <DevelopmentPluginCard v-for="project in paging.slice(debugging)" :key="'debug:'+project.id" :project="project" />
        <AssistantCard v-for="item in paging.slice(filtered, debugging.length)" :key="item.id" compact :name="item.name" :description="item.description"
          :kind="item.category.kind" :status="item.status" :detail="detail(item)"
          :grant="item.id === mcpDirectoryExtension.id || item.pending ? undefined : organizationUseGrant"
          :current-version="management.portalCardVersion(item)">
          <template #subtitle>
            <small class="muted">{{ item.category.label }}</small>
          </template>
          <template v-if="!item.pending" #switch>
            <PortalEntrySwitch :disabled="item.disabled" :enabled="item.entryEnabled" :label="item.name + '入口'" @change="updateEntry(item, $event)" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else class="asset-empty" :description="search.trim() ? '没有符合搜索条件的交互插件' : '暂无可用交互插件'" :image-size="80" />
    </template>
  </AssetCatalog>
</template>
