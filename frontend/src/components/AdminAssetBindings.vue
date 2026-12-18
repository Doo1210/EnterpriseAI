<script setup lang="ts">
import { pluginTypeLabel } from '@/extensionCatalog'
import { computed } from 'vue'
import { useBusinessAssetImportsStore } from '@/stores/businessAssetImports'
import type { AssetSlot, SlotValues } from '@/businessAssetPackage'
import { slotValue } from '@/assetSlots'

const props = defineProps<{ slots: (AssetSlot & { owners?: string[] })[] }>()
const values = defineModel<SlotValues>({ required: true })
const imports = useBusinessAssetImportsStore()
const rows = computed(() => props.slots.map(slot => {
  const options = imports.slotOptions(slot.type)
  const value = slotValue(values.value, slot.id)
  return { ...slot, options, value, stale: value && slot.type !== '现场参数' && !options.some(option => value === option.id) }
}))
function update(id: string, value: string) {
  values.value = { ...values.value, [id]: value ?? '' }
}
</script>

<template>
  <div class="bindings">
    <div v-for="row in rows" :key="row.id" class="binding-row">
      <div>
        <strong>{{ row.name }}</strong><span>{{ pluginTypeLabel(row.type) }}</span>
        <small v-if="row.owners">{{ row.owners.join('、') }}</small>
      </div>
      <div>
        <el-input v-if="row.type === '现场参数'" :model-value="Object.hasOwn(values, row.id) ? values[row.id] : ''" :aria-label="row.name" clearable
          maxlength="200" placeholder="填写非敏感参数" @update:model-value="update(row.id, $event)" />
        <el-select v-else :model-value="row.value || undefined" filterable clearable :aria-label="row.name"
          :placeholder="'选择' + pluginTypeLabel(row.type)" no-data-text="暂无可用资源" @update:model-value="update(row.id, $event)">
          <el-option v-for="item in row.options" :key="item.id" :value="item.id" :label="item.name" />
          <el-option v-if="row.stale" :value="row.value" label="原绑定已失效" disabled />
        </el-select>
        <small v-if="row.stale" class="warning">请重新选择或清空原绑定。</small>
        <small v-else-if="!row.options.length && row.type !== '现场参数'" class="warning">
          暂无可用{{ pluginTypeLabel(row.type) }}，可稍后配置。
          <RouterLink v-if="['工具','连接器','工作台','工作流','本体','能力扩展'].includes(row.type)"
            :to="{ name: 'admin-plugins' }">查看插件</RouterLink>
        </small>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bindings { container-type: inline-size; margin-block: 4px 12px; }
.binding-row { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); align-items: center; gap: 16px; padding: 12px 0; font-size: 13px; overflow-wrap: anywhere; border-bottom: 1px solid var(--el-border-color-lighter); }
.binding-row:last-child { border: none; }
.binding-row > div { min-width: 0; }
.binding-row span { margin-left: 6px; padding: 2px 5px; background: var(--el-fill-color-light); border-radius: 4px; }
.binding-row span, .binding-row small { font-size: 12px; color: var(--text-secondary); }
.binding-row small { display: block; margin-top: 4px; line-height: 1.55; }
.binding-row a { color: var(--accent); }
.binding-row .warning { color: #996013; }
@container (max-width: 450px) {
  .binding-row { grid-template-columns: minmax(0, 1fr); gap: 6px; }
}
</style>
