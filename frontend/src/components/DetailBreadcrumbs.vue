<script lang="ts">
import type { RouteLocationRaw } from 'vue-router'

export type DetailBreadcrumbParent = { label: string } & (
  { to: RouteLocationRaw; action?: never } | { action: () => void; to?: never }
)
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from 'lucide-vue-next'

const props = defineProps<{ parent: DetailBreadcrumbParent | DetailBreadcrumbParent[]; title: string; titleId?: string; heading?: 'h1' | 'h2' }>()
const parents = computed(() => Array.isArray(props.parent) ? props.parent : [props.parent])
</script>

<template>
  <nav class="detail-breadcrumbs" aria-label="目录路径">
    <ol class="directory-path" :class="{ 'directory-path-nested': parents.length > 1 }" role="list">
      <li v-for="(item, index) in parents" :key="index">
        <ChevronRight v-if="index > 0" class="directory-path-separator" :size="13" aria-hidden="true" />
        <RouterLink v-if="item.to !== undefined" :to="item.to" custom v-slot="{ href, navigate }">
          <a class="directory-path-item" :href="href" :title="item.label" @click="navigate">
            <slot name="parent-label" :item="item">{{ item.label }}</slot>
          </a>
        </RouterLink>
        <button v-else type="button" class="directory-path-item" :title="item.label" @click="item.action()">{{ item.label }}</button>
      </li>
      <li>
        <ChevronRight class="directory-path-separator" :size="13" aria-hidden="true" />
        <slot name="current">
          <component :is="heading ?? 'span'" :id="titleId" class="directory-path-item directory-path-current" :title="title" aria-current="page">{{ title }}</component>
        </slot>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.detail-breadcrumbs { min-width: 0; max-width: 100%; }
.detail-breadcrumbs ol { margin: 0; padding-inline: 0; list-style: none; font-size: var(--page-title-size, 15px); }
.detail-breadcrumbs li { display: flex; flex: none; align-items: center; gap: inherit; min-width: 0; max-width: 100%; }
.directory-path-nested { flex-wrap: wrap; row-gap: 2px; }
.directory-path-nested .directory-path-item { flex: 0 1 auto; min-width: 0; }
.detail-breadcrumbs :is(a, button).directory-path-item:not(:focus-visible),
.detail-breadcrumbs .directory-path-separator { color: #757575; }
@media (max-width: 380px) {
  .detail-breadcrumbs ol { font-size: var(--page-title-size, 14px); }
}
</style>
