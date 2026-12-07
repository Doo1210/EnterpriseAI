<script lang="ts">
import type { RouteLocationRaw } from 'vue-router'

export type DetailBreadcrumbParent = { label: string } & (
  { to: RouteLocationRaw; action?: never } | { action: () => void; to?: never }
)
</script>

<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

defineProps<{ parent: DetailBreadcrumbParent; title: string; titleId?: string; heading?: 'h1' | 'h2' }>()
</script>

<template>
  <nav class="detail-breadcrumbs" aria-label="目录路径">
    <ol class="directory-path" role="list">
      <li>
        <RouterLink v-if="parent.to !== undefined" :to="parent.to" custom v-slot="{ href, navigate }">
          <a class="directory-path-item" :href="href" :title="parent.label" @click="navigate">{{ parent.label }}</a>
        </RouterLink>
        <button v-else type="button" class="directory-path-item" :title="parent.label" @click="parent.action()">{{ parent.label }}</button>
      </li>
      <li>
        <ChevronRight class="directory-path-separator" :size="13" aria-hidden="true" />
        <component :is="heading ?? 'span'" :id="titleId" class="directory-path-item directory-path-current" :title="title" aria-current="page">{{ title }}</component>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.detail-breadcrumbs { min-width: 0; max-width: 100%; }
.detail-breadcrumbs ol { margin: 0; padding-inline: 0; list-style: none; font-size: var(--page-title-size, 15px); }
.detail-breadcrumbs li { display: flex; flex: none; align-items: center; gap: inherit; min-width: 0; max-width: 100%; }
.detail-breadcrumbs :is(a, button).directory-path-item:not(:hover, :focus-visible),
.detail-breadcrumbs .directory-path-separator { color: #757575; }
@media (max-width: 380px) {
  .detail-breadcrumbs ol { font-size: var(--page-title-size, 14px); }
}
</style>
