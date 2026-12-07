<script setup lang="ts">
import { ChevronDown, ListTree } from 'lucide-vue-next'
import { computed } from 'vue'
import OrganizationDepartmentTree from './OrganizationDepartmentTree.vue'

const props = defineProps<{ available: boolean; active: boolean; selectedMember?: { id: string; name: string } }>()
defineEmits<{ toggle: []; selectMember: [id: string] }>()

const scopeLabel = computed(() => props.selectedMember?.name ?? '全部用户')
</script>

<template>
  <div class="page-body resource-user-layout list-split" :class="{ 'has-user-toggle': available, 'has-user-tree': active }">
    <div v-if="available" class="resource-user-panel">
      <el-button class="resource-user-toggle" :icon="ListTree" :aria-expanded="active"
        :aria-controls="active ? 'resource-user-tree' : undefined"
        :aria-label="`${active ? '关闭按用户查看' : '按用户查看'} · ${scopeLabel}`" @click="$emit('toggle')">
        <span class="resource-user-toggle-label">按用户查看</span>
        <span class="resource-user-scope" :class="{ 'is-selected': selectedMember }" :title="scopeLabel">{{ scopeLabel }}</span>
        <ChevronDown class="resource-user-chevron" :size="14" aria-hidden="true" />
      </el-button>
      <OrganizationDepartmentTree v-if="active" id="resource-user-tree" class="resource-user-tree" include-members
        :selected-member-id="selectedMember?.id" @select-member="$emit('selectMember', $event)" />
    </div>
    <div class="resource-user-filters page-toolbar page-tab-toolbar admin-list-toolbar">
      <slot name="filters" />
    </div>
    <div class="resource-user-results list-column">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.resource-user-layout {
  --resource-user-gap: 12px;
  --resource-user-panel-border: 1px;
  display: grid;
  grid-template: 'filters' auto 'results' minmax(0, 1fr) / minmax(0, 1fr);
  gap: var(--page-body-start) var(--resource-user-gap);
  padding-block-start: 0;
  align-items: start;
}
.resource-user-layout.has-user-toggle {
  grid-template-areas: 'users filters' 'results results';
  grid-template-columns: minmax(200px, 240px) minmax(0, 1fr);
}
.resource-user-layout.has-user-tree {
  grid-template-areas: 'users filters' 'users results';
}
.resource-user-panel {
  grid-area: users;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  margin-block-start: var(--page-filter-padding);
  overflow: hidden;
  border: var(--resource-user-panel-border) solid var(--admin-stroke);
  border-radius: var(--admin-card-radius);
  background: var(--surface);
}
.has-user-tree .resource-user-panel { align-self: stretch; background: var(--admin-panel-tint); }
.resource-user-filters { grid-area: filters; padding-inline: 0; }
.resource-user-results { grid-area: results; }
.resource-user-layout .resource-user-panel .resource-user-toggle.el-button {
  justify-content: flex-start;
  width: 100%;
  height: var(--filter-height);
  flex-shrink: 0;
  margin: 0;
  padding-inline: var(--resource-user-gap);
  border: 0;
  border-radius: 0;
  background: var(--surface);
  color: var(--text);
  font-weight: 650;
}
.resource-user-layout .resource-user-panel .resource-user-toggle.el-button:hover { background: var(--admin-row-hover); color: var(--accent); }
.resource-user-toggle:focus-visible { outline-offset: -3px; }
.resource-user-toggle :deep(> span) { display: flex; flex: 1; align-items: center; gap: 8px; min-width: 0; }
.resource-user-toggle-label, .resource-user-chevron { flex: none; }
.has-user-tree .resource-user-chevron { transform: rotate(180deg); }
.resource-user-scope {
  min-width: 0;
  margin-inline: auto;
  padding-inline: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border-radius: var(--radius-pill);
  background: var(--admin-header-surface);
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 20px;
}
.resource-user-scope.is-selected { background: var(--surface-hover); color: var(--text-secondary); font-weight: 650; }

.resource-user-panel .resource-user-tree {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--resource-user-gap);
  min-height: 0;
  padding: var(--resource-user-gap);
  border: 0;
  border-top: var(--resource-user-panel-border) solid var(--admin-stroke);
  border-radius: 0;
  background: transparent;
}
.resource-user-tree :deep(.tree-scroll) { flex: 1 1 auto; min-height: 0; max-height: none; }
.resource-user-tree :deep(.filter-field) { flex-shrink: 0; }
.resource-user-tree :deep(.all-members) { flex-shrink: 0; margin: 0; }

@container (max-width: 680px) {
  .resource-user-layout.has-user-toggle {
    grid-template: 'users' auto 'filters' auto 'results' minmax(0, 1fr) / minmax(0, 1fr);
  }
  .resource-user-tree :deep(.tree-scroll) { max-height: min(18dvh, 152px); }
}
</style>
