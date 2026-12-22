<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Copy, Pencil } from 'lucide-vue-next'
import PageHeader from '@/components/PageHeader.vue'
import type { DetailBreadcrumbParent } from '@/components/DetailBreadcrumbs.vue'
import AdminAssetBindings from '@/components/AdminAssetBindings.vue'
import SkillDetail from '@/components/asset-details/SkillDetail.vue'
import { formatEffectivePermissions } from '@/resourceGovernance'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useCopySkill } from '@/useCopySkill'
import { useSkillEditor } from '@/useSkillEditor'

const props = defineProps<{
  skill: Resource
  parent: DetailBreadcrumbParent | DetailBreadcrumbParent[]
  admin: boolean
  member: boolean
  notice?: string
}>()
const route = useRoute()
const platform = usePlatformStore()
const copySkill = useCopySkill()
const rights = computed(() => platform.resourceAccess(props.skill.id))
const slug = computed(() => props.skill.skillSlug || props.skill.id)
// Native sizing also follows line wrapping when the sidebar or window changes width.
const descriptionAutosize = CSS.supports('field-sizing: content') ? false : { minRows: 1, maxRows: 5 }
const original = computed(() => props.member || (props.admin
  ? platform.canEditResourceConfiguration(props.skill.id) : rights.value.canEdit))
const editable = computed(() => !props.member && original.value && (props.admin
  ? props.skill.scope === 'organization' : props.skill.scope !== 'organization' && rights.value.isOwner))
const copyable = computed(() => !props.admin && !editable.value && rights.value.canCopy)
const grant = computed(() => props.admin ? undefined : platform.skillCatalogAccess(props.skill).grant)
const { form, editing, dirty, issue, stored, conflict, reviewing, start, reload, keepDraft, save, confirmingLeave, finishLeave } =
  useSkillEditor(() => props.skill, () => editable.value)
const draft = computed(() => editing.value ? form.value : undefined)

function updateDraft(field: 'name' | 'description' | 'instructions', value: string) {
  if (draft.value) draft.value[field] = value
}

watch(() => route.query.edit, value => {
  if (value === '1' || route.name === 'admin-skill-configuration') start()
}, { immediate: true })
</script>

<template>
  <section class="page-surface page-with-control-inset asset-detail-page skill-page" :aria-label="skill.name">
    <PageHeader :title="skill.name" :parent="parent">
      <template v-if="editable || grant" #actions>
        <span v-if="grant" class="skill-grant">{{ grant.authorizationLabel }} · {{ formatEffectivePermissions(grant.permissions) }}</span>
        <template v-if="editing">
          <span v-if="dirty" class="draft-state" role="status">{{ stored ? '有未保存的修改' : '有未保存的修改，草稿仅保留在当前页面' }}</span>
          <el-button type="primary" :disabled="!dirty || !!issue || conflict" @click="save">保存</el-button>
        </template>
        <el-button v-else-if="editable" type="primary" :icon="Pencil" @click="start">编辑</el-button>
        <el-button v-else-if="copyable" type="primary" :icon="Copy" @click="copySkill(skill.id)">复制为我的技能</el-button>
      </template>
    </PageHeader>
    <div class="page-body asset-detail-main">
      <p v-if="notice" class="skill-notice">{{ notice }}</p>
      <div v-if="conflict" class="skill-notice" role="status">
        技能配置已更新，当前草稿仍保留。
        <el-button size="small" @click="reviewing = true">核对最新配置</el-button>
        <el-button size="small" @click="reload">重新读取配置</el-button>
      </div>
      <div class="skill-fields" :class="{ 'is-readonly': !editing }">
        <label>技能名称<el-input :model-value="draft?.name ?? skill.name" :readonly="!editing"
          aria-label="技能名称" placeholder="输入技能名称" @update:model-value="updateDraft('name', $event)" /></label>
        <label class="description">技能描述<el-input :model-value="draft?.description ?? skill.description" :readonly="!editing"
          type="textarea" :autosize="descriptionAutosize" resize="none" aria-label="技能描述" maxlength="1024"
          :show-word-limit="editing" :placeholder="editing ? '说明技能的用途和适用场景' : '暂无技能描述'"
          @update:model-value="updateDraft('description', $event)" /></label>
        <label class="identifier">技能标识<input :value="slug" :title="slug" aria-label="技能标识" readonly /></label>
      </div>
      <template v-if="draft">
        <p v-if="issue" class="validation" role="alert">{{ issue }}</p>
        <AdminAssetBindings v-if="admin && skill.deployment?.slots?.length" v-model="draft.bindings" :slots="skill.deployment.slots" />
      </template>
      <SkillDetail :skill="original ? skill : undefined" :editing="editing"
        :instructions="original ? draft?.instructions ?? skill.skillInstructions ?? '' : ''"
        @update:instructions="updateDraft('instructions', $event)">
        <template #usage>
          <p>在「我的助理」中打开要配置的助理，进入「技能」，点击「添加技能」。勾选「{{ skill.name }}」并添加，再点击「保存并生效」。助理从下一轮对话开始即可按需使用这项技能。</p>
        </template>
      </SkillDetail>
    </div>
    <el-dialog :model-value="confirmingLeave" title="返回前保存修改？" width="420px" align-center append-to-body
      :close-on-click-modal="false" @close="finishLeave('stay')">
      <p class="leave-note">{{ stored ? '选择「不保存」会保留草稿，下次编辑时可继续修改。' : '草稿暂存失败，不保存将丢失本次修改。' }}</p>
      <p v-if="conflict || issue" class="validation" role="alert">{{ conflict ? '请先核对最新配置再保存。' : issue }}</p>
      <template #footer>
        <div class="leave-actions">
          <el-button text @click="finishLeave('leave')">不保存</el-button>
          <el-button @click="finishLeave('stay')">继续编辑</el-button>
          <el-button type="primary" :disabled="!!issue || conflict" @click="finishLeave('save')">保存并返回</el-button>
        </div>
      </template>
    </el-dialog>
    <el-dialog v-if="conflict" v-model="reviewing" title="核对最新技能配置" width="min(620px, 94vw)" append-to-body>
      <p>{{ skill.name }} · {{ slug }}</p>
      <p>{{ skill.description }}</p>
      <pre class="latest">{{ skill.skillInstructions }}</pre>
      <template #footer>
        <el-button @click="reviewing = false">返回草稿</el-button>
        <el-button type="primary" @click="keepDraft">已核对，继续编辑草稿</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.skill-page { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--surface); }
.skill-page :deep(.page-controls) { flex: none; }
.asset-detail-main { display: flex; flex: 1; flex-direction: column; gap: 16px; min-height: 0; padding-bottom: 20px; overflow-y: auto; }
.asset-detail-main > :not(.skill-package) { flex: none; }
.skill-notice, .validation, .latest { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; line-height: 1.65; }
.skill-grant { color: var(--muted); font-size: 13px; margin-inline-end: 6px; }
.skill-notice { padding: 9px 12px; border-radius: 8px; background: #fff7e8; color: #815218; }
.skill-fields { display: grid; grid-template-columns: 25% minmax(0, 1fr) fit-content(26%); gap: 8px 20px; align-items: start; }
.skill-fields label { display: grid; grid-template-columns: max-content minmax(0, 1fr); min-width: 0; gap: 8px; font-size: 13px; line-height: 32px; }
.skill-fields.is-readonly :deep(.el-input__wrapper), .skill-fields.is-readonly :deep(.el-textarea__inner) {
  background: var(--surface-muted); box-shadow: none;
}
.description :deep(.el-textarea__inner) { field-sizing: content; line-height: 22px; max-height: 120px; padding-right: 88px; }
.description :deep(.el-input__count) { bottom: 9px; }
.description:not(:focus-within) :deep(.el-input__count) { visibility: hidden; }
.identifier { color: var(--muted); }
.identifier input {
  field-sizing: content; min-width: 0; height: 32px; border: 0; padding: 0; background: transparent;
  color: var(--text-secondary); font: 13px ui-monospace, monospace; text-overflow: ellipsis;
}
.draft-state { display: inline-flex; align-items: center; gap: 6px; margin-inline-end: 6px; font-size: 12px; color: var(--el-color-warning-dark-2); }
.draft-state::before { flex: none; width: 6px; height: 6px; border-radius: 50%; background: currentColor; content: ''; }
.leave-note { margin: 0; line-height: 1.6; }
.leave-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.leave-actions .el-button { margin: 0; }
.leave-actions .el-button:first-child { margin-inline-end: auto; }
@media (max-width: 390px) {
  .leave-actions { gap: 6px; }
  .leave-actions .el-button { font-size: 13px; padding-inline: 8px; }
}
.validation { color: var(--el-color-danger); font-size: 13px; }
.latest { max-height: 48vh; overflow: auto; }
@container (580px < width <= 940px) {
  .skill-fields { grid-template-columns: minmax(0, 1fr) fit-content(42%); }
  .skill-fields .description { grid-area: 2 / 1 / 3 / -1; }
}
@container (max-width: 580px) {
  .skill-grant { font-size: 12px; margin-inline-end: 0; }
  .skill-fields { grid-template-columns: minmax(0, 1fr); }
  .description :deep(.el-textarea__inner) { padding-right: 11px; }
  .description :deep(.el-input__count) { top: 100%; bottom: auto; margin-top: 8px; right: 0; }
  .skill-fields:not(.is-readonly) .description:focus-within { margin-bottom: 20px; }
  .asset-detail-main { gap: 12px; }
  .skill-page :deep(.page-title-start) { max-width: 100%; }
}
</style>
