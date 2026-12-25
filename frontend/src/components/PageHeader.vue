<script setup lang="ts">
import DetailBreadcrumbs, { type DetailBreadcrumbParent } from './DetailBreadcrumbs.vue'

defineProps<{ title: string; titleId?: string; parent?: DetailBreadcrumbParent | DetailBreadcrumbParent[] }>()
</script>

<template>
  <header class="page-controls">
    <div class="page-title-row">
      <div class="page-title-start">
        <DetailBreadcrumbs v-if="parent" :parent="parent" :title="title" :title-id="titleId" heading="h1" />
        <h1 v-else :id="titleId">{{ title }}</h1>
        <slot name="after-title" />
      </div>
      <div v-if="$slots.actions" class="page-toolbar-controls">
        <slot name="actions" />
      </div>
    </div>
    <slot />
  </header>
</template>
