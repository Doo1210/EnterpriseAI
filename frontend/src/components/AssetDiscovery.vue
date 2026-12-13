<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { type AssetType, type DiscoverableAsset } from '@/assetAccess'
import { resourceCardStatus } from '@/resourceCard'
import { assetDetailLocation, capabilityExtensionIcons, capabilityExtensionLocation } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'
import AssetCard from './AssetCard.vue'
import AssetRequestDialog from './AssetRequestDialog.vue'

const props = defineProps<{ type: AssetType; search: string; entries: { asset: DiscoverableAsset; listed: boolean }[] }>()
const emit = defineEmits<{ clearSearch: [] }>()
const access = useAssetAccessStore()
const platform = usePlatformStore()
const route = useRoute()
const selected = ref<DiscoverableAsset>()
const open = ref(false)
const applyFromDetails = computed(() => ['技能', '工具', '连接器', 'MCP'].includes(props.type))
const assets = computed(() => props.entries.map(({ asset, listed }) => {
  if (asset.kind === 'extension') {
    const available = access.hasAccess(asset, platform.currentUser.id)
    const canApply = access.canActivateDemo(asset)
    const destination = available ? capabilityExtensionLocation(asset.id) : undefined
    return { asset, listed, canApply, status: available ? '可用' : canApply ? '' : '由管理员分配', note: '', destination, preview: true }
  }
  const canOpenWorkbench = asset.kind === 'workbench' && platform.openableWorkbenches.some(item => item.id === asset.id)
  const workbenchDestination = canOpenWorkbench ? { name: 'workbench', params: { id: asset.id } } : undefined
  if (access.usesDemoActivation(asset)) {
    const canApply = access.canActivateDemo(asset)
    return { asset, listed, canApply, status: canOpenWorkbench ? '' : canApply ? '可申请' : '已添加', note: '', destination: workbenchDestination, preview: !canOpenWorkbench }
  }
  const obtained = access.hasAccess(asset, platform.currentUser.id)
  const latest = access.latestRequest(asset)
  const canApply = access.canRequest(asset)
  return {
    asset, listed, canApply, destination: workbenchDestination,
    preview: !(canOpenWorkbench || (obtained && asset.kind === 'connector')),
    status: canOpenWorkbench ? '' : obtained ? '已获得' : latest?.status === 'pending' ? '审核中' : latest?.status === 'rejected' ? '未通过' : canApply ? '可申请' : '',
    note: !obtained && latest?.status === 'rejected' ? latest.note : '',
  }
}))
watch([() => props.type, () => route.query.tab, () => platform.currentUser.id], () => { open.value = false })

function start(asset: DiscoverableAsset) {
  if (access.usesDemoActivation(asset)) {
    if (access.activateDemo(asset)) {
      open.value = false
      ElMessage.success(asset.kind === 'extension'
        ? '已添加到「我可用的」和资源库侧栏，刷新后恢复默认。'
        : '已添加到「我可用的」和工作区，刷新后恢复默认列表。')
    }
    return
  }
  selected.value = asset
  open.value = true
}
</script>

<template>
  <div v-if="assets.length || $slots.default" class="page-body asset-grid list-scroll">
    <slot />
    <AssetCard v-for="entry in assets" :key="`${platform.currentUser.id}:${entry.asset.id}`" :type="entry.asset.type" :name="entry.asset.name"
      :icon="entry.asset.kind === 'extension' ? capabilityExtensionIcons.get(entry.asset.id) : undefined"
      :description="entry.asset.description" :status="resourceCardStatus(entry.status)"
      :detail="entry.asset.kind === 'workbench' ? undefined : assetDetailLocation({ ...entry.asset, kind: entry.asset.kind }, route.query, entry.preview)"
      :detail-label="applyFromDetails ? undefined : '查看详情'" :link-label="entry.asset.type === '工具' ? '查看说明' : undefined">
      <template #notice>
        <p v-if="!entry.listed" class="availability-note">该资产当前未开放申请。</p>
        <p v-if="entry.note" class="review-note"><strong>未通过原因</strong> {{ entry.note }}</p>
      </template>
      <template v-if="(entry.canApply && !applyFromDetails) || entry.destination" #action>
        <RouterLink v-if="entry.destination" class="asset-card-action" :to="entry.destination" :aria-label="`打开${entry.asset.name}`">打开</RouterLink>
        <button v-else-if="entry.canApply" type="button" class="asset-card-action" :aria-label="`申请使用 ${entry.asset.name}`" @click="start(entry.asset)">
          {{ entry.status === '未通过' ? '重新申请' : '申请使用' }}
        </button>
      </template>
    </AssetCard>
  </div>
  <slot v-else name="empty">
    <el-empty class="asset-empty" :description="search.trim() ? '没有符合搜索条件的资产' : '暂无开放申请的资产'" :image-size="80">
      <el-button v-if="search.trim()" @click="emit('clearSearch')">清除搜索</el-button>
    </el-empty>
  </slot>

  <AssetRequestDialog v-model="open" :asset="selected" />
</template>

<style scoped>
.availability-note, .review-note { margin: 0 0 12px; color: var(--text-secondary); font-size: 13px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.review-note { padding: 7px 9px; border-radius: var(--radius-surface); background: var(--surface-muted); }
</style>
