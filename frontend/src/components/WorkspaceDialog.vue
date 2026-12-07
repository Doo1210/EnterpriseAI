<script setup lang="ts">
import DetailBreadcrumbs, { type DetailBreadcrumbParent } from './DetailBreadcrumbs.vue'

withDefaults(defineProps<{
  title: string
  parent?: DetailBreadcrumbParent
  context?: string
  width?: number
}>(), { width: 452 })

const open = defineModel<boolean>({ required: true })
</script>

<template>
  <el-dialog v-model="open" :title="title" :width="width" class="workspace-dialog" append-to-body align-center>
    <template #header="{ titleId, titleClass }">
      <DetailBreadcrumbs v-if="parent" :parent="parent" :title="title" :title-id="titleId" heading="h2" />
      <h2 v-else :id="titleId" :class="titleClass">{{ title }}</h2>
      <p v-if="context" class="workspace-dialog-context">{{ context }}</p>
    </template>
    <slot />
    <template v-if="$slots.footer" #footer>
      <div class="workspace-dialog-actions"><slot name="footer" /></div>
    </template>
  </el-dialog>
</template>

<style>
.workspace-dialog.el-dialog {
  --workspace-dialog-inset: 20px;
  display: flex; flex-direction: column; max-height: calc(100dvh - 28px); overflow: hidden;
  padding: 0; border: 1px solid var(--line); border-radius: 12px;
}
.workspace-dialog .el-dialog__header {
  padding: 17px 44px 12px var(--workspace-dialog-inset); margin: 0; border-bottom: 1px solid var(--line);
}
.workspace-dialog .el-dialog__title { margin: 0; font-size: 17px; font-weight: 650; line-height: 1.4; overflow-wrap: anywhere; }
.workspace-dialog .el-dialog__headerbtn { height: 45px; width: 42px; }
.workspace-dialog .el-dialog__body { min-height: 0; padding: 16px var(--workspace-dialog-inset); overflow: auto; color: var(--text); }
.workspace-dialog .el-dialog__footer { padding: 11px var(--workspace-dialog-inset); border-top: 1px solid var(--line); }
.workspace-dialog-context { margin: 4px 0 0; color: var(--muted); font-size: 12px; overflow-wrap: anywhere; }
.workspace-dialog-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
.workspace-dialog-actions .el-button { margin: 0; border-radius: 7px; }
.workspace-dialog-select {
  width: 100%; min-width: 0; min-height: 34px; padding: 4px 8px; border: 1px solid var(--line); border-radius: 7px;
  color: var(--text); background: var(--surface); font: inherit;
}
.workspace-dialog-remove {
  min-height: 34px; padding: 0 2px; border: 0; border-radius: 5px; background: transparent;
  color: var(--el-color-danger); font: inherit; font-size: 13px; white-space: nowrap;
}
.workspace-dialog-remove:hover { background: var(--el-color-danger-light-9); }
@media (max-width: 450px) {
  .workspace-dialog.el-dialog { --workspace-dialog-inset: 12px; }
}
</style>
