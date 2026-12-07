<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import type { ButtonInstance, DropdownInstance } from 'element-plus'
import { Ellipsis, type LucideIcon } from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'

const props = defineProps<{
  name: string
  icon?: LucideIcon
  status?: string
  description?: string
  detail?: RouteLocationRaw
  openOnCard?: boolean
  compact?: boolean
}>()

const tone = computed(() => {
  if (['已启用', '默认启用', '可用', '正常'].includes(props.status ?? '')) return 'success'
  if (['已停用', '默认停用', '停用'].includes(props.status ?? '')) return 'info'
  return 'warning'
})
const moreMenu = useTemplateRef<DropdownInstance>('moreMenu')
const moreButton = useTemplateRef<ButtonInstance>('moreButton')

function closeMore() {
  moreMenu.value?.handleClose()
  moreButton.value?.ref?.focus()
}
</script>

<template>
  <article class="admin-resource-card" :class="{ 'resource-card-compact': compact, 'resource-card-link': detail && openOnCard }" :aria-label="name">
    <header class="resource-card-heading">
      <span v-if="icon" class="resource-card-icon" aria-hidden="true"><component :is="icon" :size="20" /></span>
      <div class="resource-card-identity">
        <h2><RouterLink v-if="detail" :to="detail">{{ name }}</RouterLink><template v-else>{{ name }}</template></h2>
        <slot name="subtitle" />
      </div>
      <div class="resource-card-controls">
        <el-tag v-if="status" size="small" effect="plain" :type="tone" disable-transitions>{{ status }}</el-tag>
        <slot name="selection" />
      </div>
    </header>
    <p v-if="description" class="resource-card-description" :title="description">{{ description }}</p>
    <slot />
    <footer v-if="$slots.actions || $slots.more" class="resource-card-actions">
      <div v-if="$slots.actions" class="resource-card-primary-actions"><slot name="actions" /></div>
      <el-dropdown v-if="$slots.more" ref="moreMenu" class="resource-card-more" trigger="click" placement="bottom-end" :persistent="false">
        <el-button ref="moreButton" size="small" :icon="Ellipsis" :aria-label="`更多操作：${name}`" @keydown.esc.stop="closeMore">{{ compact ? '' : '更多' }}</el-button>
        <template #dropdown>
          <el-dropdown-menu @keydown.esc.capture.stop="closeMore"><slot name="more" /></el-dropdown-menu>
        </template>
      </el-dropdown>
    </footer>
  </article>
</template>

<style scoped>
.admin-resource-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 16px;
  gap: 10px;
  border: 1px solid var(--admin-stroke);
  border-radius: var(--admin-card-radius);
  background: var(--surface);
}
.admin-resource-card:focus-within,
.admin-resource-card[data-selected='true'] { border-color: var(--accent); }
.resource-card-link { position: relative; }
.resource-card-link:has(.resource-card-identity a:hover) { border-color: var(--accent); }
.resource-card-link .resource-card-identity a::after { position: absolute; inset: 0; border-radius: var(--admin-card-radius); content: ''; }
.resource-card-link .resource-card-controls,
.resource-card-link .resource-card-primary-actions,
.resource-card-link .resource-card-more { position: relative; z-index: 1; }
.admin-resource-card[data-selected='true'] { background: var(--admin-panel-tint); }
.resource-card-heading { display: flex; align-items: flex-start; gap: 9px; }
.resource-card-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: var(--soft);
  color: var(--accent);
}
.resource-card-identity { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.resource-card-identity h2 { margin: 0; font-size: 15px; line-height: 1.45; }
.resource-card-identity h2 a { color: inherit; }
.resource-card-identity h2 a:hover { color: var(--accent); }
.resource-card-controls { display: flex; flex: none; align-items: center; gap: 6px; min-height: 22px; }
.resource-card-controls :deep(.el-checkbox) { height: 22px; margin: 0; }
.resource-card-description {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  margin: 0;
  color: var(--text-secondary);
  font-size: 13px;
}
.resource-card-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid var(--line);
}
.resource-card-primary-actions { display: flex; flex-wrap: wrap; gap: 4px 10px; }
.resource-card-more { flex: none; margin-inline-start: auto; }
.resource-card-actions :deep(.el-button) { margin: 0; min-height: 28px; }
.resource-card-compact { padding: 14px; gap: 7px; }
.resource-card-compact .resource-card-heading { display: grid; grid-template-columns: 1fr auto; gap: 8px; }
.resource-card-compact .resource-card-identity { grid-row: 2; grid-column: 1 / -1; }
.resource-card-compact .resource-card-controls { grid-row: 1; grid-column: 2; }
.resource-card-compact .resource-card-more :deep(.el-button) { border-color: transparent; padding: 0 7px; }
</style>
