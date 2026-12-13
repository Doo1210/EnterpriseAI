<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import type { AssetDetailFact, AssetDetailSection } from '@/assetDetailContent'
import type { DetailBreadcrumbParent } from '@/components/DetailBreadcrumbs.vue'
import PageHeader from '@/components/PageHeader.vue'
import DetailFacts from './DetailFacts.vue'
import DetailReferences from './DetailReferences.vue'
import KnowledgeDetail from './KnowledgeDetail.vue'
import OperationalDetail from './OperationalDetail.vue'
import SkillDetail from './SkillDetail.vue'

defineProps<{
  title: string
  parent: DetailBreadcrumbParent | DetailBreadcrumbParent[]
  directory?: string
  description?: string
  sections: AssetDetailSection[]
  facts: AssetDetailFact[]
  references: { id: string; name: string; kind: string; to?: RouteLocationRaw }[]
  notice?: string
  unavailable?: string
  canEdit?: boolean
  discover?: boolean
  directoryEntry?: boolean
  rejectedNote?: string
}>()
</script>

<template>
  <section class="page-surface page-with-control-inset asset-detail-page" :aria-label="title">
    <PageHeader :title="title" :parent="parent" :class="{ 'member-skill-header': directory === '技能' && Array.isArray(parent) }">
      <template v-if="$slots.actions" #actions><slot name="actions" /></template>
    </PageHeader>
    <el-empty v-if="unavailable" :description="unavailable" :image-size="80" />
    <div v-else class="page-body asset-detail-content">
      <p v-if="notice" class="asset-detail-message">{{ notice }}</p>
      <p v-if="rejectedNote" class="asset-detail-message"><strong>未通过原因</strong> {{ rejectedNote }}</p>
      <div class="asset-detail-layout">
        <div class="asset-detail-main">
          <KnowledgeDetail v-if="directory === '知识'" :can-edit="canEdit" :description="description" :sections="sections" :discover="discover" />
          <SkillDetail v-else-if="directory === '技能'" :title="title" :description="description" :sections="sections" :discover="discover" />
          <OperationalDetail v-else :category="directory" :description="description" :sections="sections" :discover="discover" />
        </div>
        <aside v-if="directory !== '技能'" class="asset-detail-rail" aria-label="资产信息与配置引用">
          <DetailFacts title="资产信息" :facts="facts" />
          <DetailReferences :references="references" :discover="discover && !directoryEntry" />
        </aside>
      </div>
    </div>
    <slot />
  </section>
</template>

<style scoped>
.asset-detail-page { container-name: asset-detail; background: var(--surface); }
.member-skill-header :deep(.page-title-row) { flex-wrap: nowrap; }
.member-skill-header :deep(.page-toolbar-controls) { flex: none; }
.asset-detail-content { display: grid; gap: 14px; padding-bottom: 24px; }
.asset-detail-layout { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: clamp(14px, 1.8cqi, 24px); }
.asset-detail-main { min-width: 0; container: asset-detail-main / inline-size; }
.asset-detail-rail { display: grid; min-width: 0; gap: 12px; }
.asset-detail-message { margin: 0; padding: 10px 12px; border-radius: var(--radius-surface); background: #fff7e8; color: #815218; overflow-wrap: anywhere; }
@container asset-detail (width > 830px) {
  .asset-detail-layout:has(> .asset-detail-rail) { grid-template-columns: minmax(0, 1fr) clamp(220px, 23cqi, 272px); }
}
</style>
