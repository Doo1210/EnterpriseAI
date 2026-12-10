<script lang="ts">
interface PickerItem {
  key: string
  row: { name: string; detail?: string; depth: number }
  expanded?: boolean
  checked: boolean
  partial?: boolean
  disabled?: boolean
  groupId?: string
}
</script>

<script setup lang="ts" generic="T extends PickerItem">
import { ChevronDown, ChevronRight } from 'lucide-vue-next'

defineProps<{
  items: readonly T[]
  searchLabel: string
  listLabel: string
  objectLabel: string
  emptyText: string
  flat?: boolean
}>()
const search = defineModel<string>({ required: true })
const emit = defineEmits<{ toggle: [item: T]; choose: [item: T, checked: boolean] }>()
</script>

<template>
  <el-input v-model="search" class="picker-search" clearable :aria-label="searchLabel" :placeholder="searchLabel"
    @keydown.enter="(event: KeyboardEvent) => { if (!event.isComposing) event.preventDefault() }" />
  <div class="picker-list" tabindex="0" role="group" :aria-label="listLabel">
    <div class="picker-row picker-head"><span>{{ objectLabel }}</span><span>勾选</span><span>权限等级</span></div>
    <div v-for="item in items" :key="item.key" class="picker-row"
      :class="{ selected: item.checked || item.partial }" :data-group-id="item.groupId">
      <div class="picker-identity" :style="{ '--picker-depth': Math.min(item.row.depth, 4) }">
        <button v-if="item.expanded !== undefined" type="button" class="tree-toggle"
          :aria-label="(item.expanded ? '收起 ' : '展开 ') + item.row.name"
          :aria-expanded="item.expanded" @click="emit('toggle', item)">
          <component :is="item.expanded ? ChevronDown : ChevronRight" :size="14" aria-hidden="true" />
        </button>
        <span v-else-if="!flat" class="tree-spacer" />
        <div class="picker-name"><strong>{{ item.row.name }}</strong><small v-if="item.row.detail">{{ item.row.detail }}</small></div>
      </div>
      <input class="picker-check" type="checkbox" :checked="item.checked" :indeterminate.prop="!!item.partial"
        :disabled="item.disabled" :aria-label="`选中 ${item.row.name}`"
        @change="emit('choose', item, ($event.target as HTMLInputElement).checked)" />
      <slot name="permission" :item="item" />
    </div>
    <el-empty v-if="!items.length" :description="emptyText" :image-size="58" />
  </div>
</template>

<style scoped>
.picker-search { margin-block: 10px; }
.picker-list { max-height: min(350px, 48dvh); overflow: auto; border: 1px solid var(--line); border-radius: 8px; }
.picker-row { display: grid; grid-template-columns: minmax(0, 1fr) 34px clamp(108px, 29%, 164px); align-items: center;
  gap: 5px; min-height: 39px; padding: 4px 8px; border-bottom: 1px solid var(--line); font-size: 13px; }
.picker-row:last-child { border-bottom: 0; }
.picker-head { position: sticky; top: 0; z-index: 1; min-height: 32px; background: var(--surface-muted); color: var(--muted); font-size: 12px; }
.picker-row.selected { background: var(--soft); }
.picker-check { justify-self: center; width: 16px; height: 16px; margin: 4px; accent-color: var(--accent); cursor: pointer; }
.picker-check:disabled { cursor: default; }
.picker-row small, .picker-row :slotted(small) { font-size: 12px; }
.picker-identity { display: flex; align-items: center; min-width: 0; gap: 4px; padding-inline-start: calc(var(--picker-depth) * clamp(5px, 1.8vw, 12px)); }
.picker-name { min-width: 0; overflow-wrap: anywhere; }
.picker-name small { display: block; color: var(--muted); }
.picker-name strong { font-weight: 600; }
.tree-toggle, .tree-spacer { display: grid; place-items: center; flex: 0 0 20px; width: 20px; height: 24px; }
.tree-toggle { padding: 0; border: 0; border-radius: 4px; background: transparent; color: var(--muted); }
.tree-toggle:hover { background: var(--surface-hover); }
</style>
