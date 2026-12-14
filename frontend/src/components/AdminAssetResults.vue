<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useBusinessAssetImportsStore } from '@/stores/businessAssetImports'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { assetMenu, assetLocation } from '@/assetImportDetail'
import type { BusinessAssetImport } from '@/businessAssetPackage'

const props = defineProps<{ receipt: BusinessAssetImport }>()
const route = useRoute()
const registry = useBusinessAssetImportsStore()
const admin = useOrganizationAdminStore()
const report = computed(() => registry.summary(props.receipt))
</script>

<template>
  <div class="results">
    <div class="result-row labels"><span>资源名称</span><span>类型</span><span>导入结果</span><span>当前状态</span><span>操作</span></div>
    <div v-for="item in report.assets" :key="item.id" class="result-row">
      <div><strong>{{ item.name }}</strong>
        <small v-if="item.original !== item.name">导入时为「{{ item.original }}」</small>
        <small v-if="item.pending.length" class="pending">{{ item.pending.join('、') }}</small>
      </div>
      <span>{{ item.type }}</span>
      <span>{{ item.reused ? '复用已有' : '新增成功' }}</span>
      <span :class="{ muted: item.deleted || item.current === '已停用' }">{{ item.current }}</span>
      <span v-if="item.deleted || !admin.canVisitAdmin(assetMenu(item)) || (item.pending.length && !admin.isAdmin)">—</span>
      <RouterLink v-else :to="assetLocation(item, route.fullPath)" :aria-label="(item.pending.length ? '前往配置' : '查看') + '：' + item.name">
        {{ item.pending.length ? '前往配置' : '查看' + item.type }}
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.results { container-type: inline-size; }
.result-row { display: grid; align-items: center; grid-template-columns: minmax(0, 2.7fr) minmax(48px, .7fr) minmax(60px, .8fr) minmax(62px, .85fr) 75px; gap: 12px; font-size: 13px; padding: 13px 10px; border-bottom: 1px solid var(--el-border-color-lighter); line-height: 1.6; overflow-wrap: anywhere; }
.result-row > :last-child { text-align: right; }
.result-row small { display: block; font-size: 12px; color: var(--text-secondary); }
.result-row a { color: var(--accent); }
.result-row .pending { color: #996013; }
.labels { background: var(--el-fill-color-extra-light); color: var(--text-secondary); font-size: 12px; padding-block: 9px; }
@container (max-width: 510px) {
  .labels { display: none; }
  .result-row { grid-template-columns: minmax(36px, 1fr) 1fr 1fr auto; padding-inline: 0; gap: 6px; font-size: 12px; }
  .result-row > div { grid-column: 1/-1; font-size: 14px; }
}
</style>
