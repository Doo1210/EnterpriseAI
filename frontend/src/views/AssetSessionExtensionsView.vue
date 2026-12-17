<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { organizationUseGrant } from '@/resourceCard'
import AssetCatalog from '@/components/AssetCatalog.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import PortalEntrySwitch from '@/components/PortalEntrySwitch.vue'
import { cadExtensionId } from '@/stores/sessionExtensionSample'
import { usePlatformStore } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const platform = usePlatformStore()
const management = useResourceManagementStore()
const route = useRoute()
const router = useRouter()
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: value => { void router.replace({ query: { ...route.query, q: value || undefined } }) },
})
const items = computed(() => platform.sessionExtensionDirectoryFor().filter(item =>
  [item.name, item.description].some(value => value.toLowerCase().includes(search.value.trim().toLowerCase()))))

async function toggle(item: { id: string; name: string }, enabled: boolean) {
  const owner = platform.currentUser.id
  if (!enabled) {
    const unsaved = item.id === cadExtensionId ? [...platform.cadDrawings].filter(([key, drawing]) =>
      JSON.parse(key)[0] === owner && drawing.output && !drawing.output.savedId).length : 0
    const warning = unsaved ? `你有 ${unsaved} 份未保存的拆分结果。关闭后将丢失这些结果，可取消并返回会话保存。` : ''
    try {
      await ElMessageBox.confirm(
        warning + '所有会话中的相关标签将关闭，你名下的助理将无法继续调用此扩展。已保存的文件和会话历史不受影响。',
        '关闭「' + item.name + '」？', { confirmButtonText: '确认关闭', cancelButtonText: '取消', type: 'warning', autofocus: false },
      )
    } catch { return }
  }
  if (owner !== platform.currentUser.id) return
  if (!platform.setSessionExtensionEnabled(item.id, enabled)) return ElMessage.warning('扩展暂不可用，请检查授权和安装状态。')
  if (enabled) ElMessage.success('已开启「' + item.name + '」，可在会话右侧栏使用。')
}
</script>

<template>
  <AssetCatalog v-model:search="search" type="会话扩展" :discover="false" search-label="搜索会话扩展" :count="items.length">
    <template #default="{ paging }">
      <div v-if="items.length" :ref="paging.bind" class="page-body asset-grid list-scroll">
        <AssistantCard v-for="item in paging.slice(items)" :key="item.id" compact :name="item.name" :description="item.description"
          kind="会话扩展" :status="item.suspended ? '已停用' : !item.available ? '暂不可用' : undefined"
          :grant="organizationUseGrant" :current-version="management.portalCardVersion(item)">
          <template #switch>
            <PortalEntrySwitch :disabled="!item.available" :enabled="item.entryEnabled" :label="item.name + '入口'" @change="toggle(item, $event)" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else class="asset-empty" :description="search.trim() ? '没有符合搜索条件的会话扩展' : '暂无可用会话扩展'" :image-size="80" />
    </template>
  </AssetCatalog>
</template>
