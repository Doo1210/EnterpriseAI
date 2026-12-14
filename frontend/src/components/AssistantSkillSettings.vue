<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElDropdown, ElDropdownItem, ElDropdownMenu, ElSwitch } from 'element-plus'
import { Ellipsis, Search, Sparkles } from 'lucide-vue-next'
import FilterTabs from '@/components/FilterTabs.vue'
import ResourceCardStatus from '@/components/ResourceCardStatus.vue'
import SkillDetail from '@/components/asset-details/SkillDetail.vue'
import { skillResourceSections } from '@/assetDetailContent'
import { usePlatformStore, type Resource } from '@/stores/platform'

interface InstalledSkill {
  id: string
  resource?: Resource
  active: boolean
  reason: string
  source: string
}

const props = defineProps<{ skills: InstalledSkill[]; readOnly?: boolean; showOriginal?: boolean }>()
const emit = defineEmits<{ add: []; toggle: [id: string, active: boolean]; replace: [id: string]; remove: [id: string] }>()
const platform = usePlatformStore()
const search = ref('')
const statusOptions = [
  { value: 'all', label: '全部' },
  { value: 'enabled', label: '已启用' },
  { value: 'disabled', label: '已关闭' },
] as const
const status = ref<(typeof statusOptions)[number]['value']>('all')
const source = ref('')
const detailId = ref('')
const sources = computed(() => [...new Set(props.skills.map(item => item.source).filter(Boolean))])
const enabledCount = computed(() => props.skills.filter(item => item.active).length)
const visibleSkills = computed(() => {
  const query = search.value.trim().toLocaleLowerCase()
  return props.skills.filter(item => (status.value === 'all' || (status.value === 'enabled') === item.active)
    && (!source.value || !sources.value.includes(source.value) || source.value === item.source)
    && (!query || [item.resource?.name, item.resource?.description].some(value => value?.toLocaleLowerCase().includes(query))))
})
const detail = computed(() => props.skills.find(item => item.id === detailId.value && item.resource))
const detailSections = computed(() => detail.value?.resource
  ? skillResourceSections(detail.value.resource, props.showOriginal || platform.resourceAccess(detail.value.id).isOwner) : [])
</script>

<template>
  <div class="assistant-skill-settings">
    <div class="panel assistant-skill-actions">
      <strong aria-live="polite">已添加 {{ skills.length }} 项 · 已启用 {{ enabledCount }} 项</strong>
      <div class="assistant-skill-controls">
        <el-input v-model="search" :prefix-icon="Search" aria-label="搜索技能" placeholder="搜索技能" size="small" clearable />
        <FilterTabs v-model="status" label="技能启用状态" :options="statusOptions" />
        <el-select v-if="sources.length > 1" v-model="source" aria-label="技能来源" size="small" class="assistant-skill-sources"
          placeholder="全部来源" clearable :value-on-clear="''">
          <el-option label="全部来源" value="" />
          <el-option v-for="item in sources" :key="item" :label="item" :value="item" />
        </el-select>
        <el-button v-if="!readOnly" type="primary" size="small" @click="emit('add')">从资源库添加</el-button>
      </div>
    </div>
    <div v-if="visibleSkills.length" class="assistant-skill-grid">
      <article v-for="item in visibleSkills" :key="item.id" class="panel assistant-skill-card">
        <header>
          <button v-if="item.resource" type="button" class="assistant-skill-name" :aria-label="`查看技能 ${item.resource.name}`"
            @click="detailId = item.id">{{ item.resource.name }}</button>
          <strong v-else>失效的技能</strong>
          <ResourceCardStatus v-if="readOnly && (!item.active || item.reason)"
            :status="item.active ? '暂不可用' : '已关闭'" :reason="item.reason" />
          <el-switch v-if="!readOnly" :model-value="item.active" :disabled="!item.active && !!item.reason" :aria-label="`启用技能 ${item.resource?.name ?? '失效的技能'}`"
            @change="emit('toggle', item.id, Boolean($event))" />
        </header>
        <p>{{ item.resource?.description || (readOnly ? '' : item.reason) }}</p>
        <small v-if="!readOnly && item.resource?.description && item.reason" class="assistant-skill-warning">{{ item.reason }}</small>
        <footer>
          <el-tag v-if="item.source && item.source !== '归属人'" size="small" effect="light">{{ item.source }}</el-tag>
          <el-dropdown v-if="!readOnly" trigger="click" @command="$event === 'replace' ? emit('replace', item.id) : emit('remove', item.id)">
            <button type="button" class="assistant-skill-more" :aria-label="`管理技能 ${item.resource?.name ?? '失效的技能'}`">
              <Ellipsis :size="16" aria-hidden="true" />
            </button>
            <template #dropdown><el-dropdown-menu>
              <el-dropdown-item command="replace">替换技能</el-dropdown-item>
              <el-dropdown-item command="remove">移除技能</el-dropdown-item>
            </el-dropdown-menu></template>
          </el-dropdown>
        </footer>
      </article>
    </div>
    <el-empty v-else :description="skills.length ? '没有符合条件的技能' : '尚未添加技能'" :image-size="72" />
    <el-dialog :model-value="!!detail" width="min(900px, calc(100vw - 24px))" append-to-body align-center
      :title="detail?.resource?.name" @update:model-value="(open: boolean) => { if (!open) detailId = '' }">
      <template v-if="detail?.resource" #header>
        <div class="assistant-skill-detail-heading">
          <span class="assistant-skill-detail-icon"><Sparkles :size="18" aria-hidden="true" /></span>
          <strong>{{ detail.resource.name }}</strong>
          <el-tag size="small">{{ detail.active ? '已启用' : '已关闭' }}</el-tag>
          <el-tag v-if="detail.source" size="small" effect="plain">{{ detail.source }}</el-tag>
        </div>
      </template>
      <div v-if="detail?.resource" class="assistant-skill-detail">
        <SkillDetail :key="detail.id" :title="detail.resource.name" :description="detail.resource.description" :sections="detailSections" :discover="false" />
      </div>
      <template #footer><el-button @click="detailId = ''">关闭</el-button></template>
    </el-dialog>
  </div>
</template>

<style scoped>
.assistant-skill-settings { display: grid; gap: 14px; min-width: 0; }
.assistant-skill-actions, .assistant-skill-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; }
.assistant-skill-actions { justify-content: space-between; min-height: 54px; padding: 8px 14px; border-radius: 10px; }
.assistant-skill-actions > strong { flex: none; font-size: 13px; font-weight: 650; }
.assistant-skill-controls > .el-input { width: min(100%, 152px); }
.assistant-skill-sources { width: min(100%, 128px); }
.assistant-skill-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.assistant-skill-card { display: flex; flex-direction: column; gap: 7px; min-width: 0; min-height: 138px; padding: 14px; border-radius: 10px; }
.assistant-skill-card:hover { border-color: var(--line-strong); }
.assistant-skill-card header, .assistant-skill-card footer { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.assistant-skill-name { padding: 0; min-width: 0; border: 0; background: transparent; color: var(--text); text-align: start; font-size: 13px; font-weight: 650; overflow-wrap: anywhere; }
.assistant-skill-name:hover { color: var(--accent); }
.assistant-skill-card p { margin: 0; flex: 1; color: var(--muted); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.assistant-skill-warning { color: var(--el-color-warning-dark-2); font-size: 12px; }
.assistant-skill-more { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--muted); }
.assistant-skill-more:hover { background: var(--surface-hover); color: var(--accent); }
.assistant-skill-card footer :deep(.el-dropdown) { margin-inline-start: auto; }
.assistant-skill-card :deep(.el-switch) { flex: none; }
.assistant-skill-detail-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding-inline-end: 20px; }
.assistant-skill-detail-icon { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 8px; background: var(--soft); color: var(--accent); }
.assistant-skill-detail { container: asset-detail-main / inline-size; }
.assistant-skill-detail :deep(.skill-package) { height: clamp(250px, 58dvh, 610px); }
@container (max-width: 860px) {
  .assistant-skill-grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, 208px), 1fr)); }
}
</style>
