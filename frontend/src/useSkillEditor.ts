import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { initialValues } from '@/assetSlots'
import { readConfigurationDraft, saveConfigurationDraft } from '@/resourceConfigurationDraft'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'

function fields(skill: Resource) {
  return {
    name: skill.name, description: skill.description, instructions: skill.skillInstructions ?? '',
    bindings: initialValues(skill.deployment?.slots, skill.dependencyIds),
  }
}

// The detail view is keyed by account, entry point and skill. Never load an editor's draft into a read-only view.
export function useSkillEditor(skill: () => Resource, canEdit: () => boolean) {
  const platform = usePlatformStore()
  const key = 'ai-worker-draft:skill:' + platform.currentUser.id + ':' + skill().id
  const form = ref<ReturnType<typeof fields>>()
  const baseline = ref('')
  const revision = ref('')
  const stored = ref(false)
  const reviewing = ref(false)
  const recoverable = ref('')
  const editing = computed(() => !!form.value && canEdit())
  const dirty = computed(() => editing.value && JSON.stringify(form.value) !== baseline.value)
  const conflict = computed(() => editing.value && revision.value !== platform.skillConfigurationRevision(skill()))
  const atRisk = computed(() => dirty.value && !stored.value && form.value?.instructions.trim() !== recoverable.value)
  const confirmingLeave = ref(false)
  let leaveDecision: Promise<boolean> | undefined
  let resolveLeave: ((allow: boolean) => void) | undefined

  useUnsavedChanges(atRisk, ['edit'], () => {
    if (!dirty.value) return true
    leaveDecision ??= new Promise<boolean>(resolve => {
      resolveLeave = resolve
      confirmingLeave.value = true
    })
    return leaveDecision
  })

  function finishLeave(action: 'stay' | 'leave' | 'save') {
    if (!resolveLeave) return
    const allow = action === 'leave' || (action === 'save' && save())
    confirmingLeave.value = false
    resolveLeave(allow)
    resolveLeave = undefined
    leaveDecision = undefined
  }
  onBeforeUnmount(() => finishLeave('stay'))

  function loadForm(item: Resource, draft?: { revision: string; fields: ReturnType<typeof fields> }) {
    const saved = fields(item)
    baseline.value = JSON.stringify(saved)
    revision.value = draft?.revision ?? platform.skillConfigurationRevision(item)
    stored.value = !!draft
    form.value = draft?.fields ?? saved
    recoverable.value = form.value.instructions.trim()
    reviewing.value = false
  }

  function start() {
    if (canEdit()) loadForm(skill(), readConfigurationDraft(key))
  }

  function stash() {
    if (!form.value || !editing.value) return
    if (dirty.value || conflict.value) {
      stored.value = saveConfigurationDraft(key, { revision: revision.value, fields: form.value })
      if (!stored.value) return
    } else {
      saveConfigurationDraft(key)
      stored.value = false
    }
    recoverable.value = form.value.instructions.trim()
  }
  watch(form, stash, { deep: true })

  async function reload() {
    try {
      await ElMessageBox.confirm('读取最新配置会清除当前草稿。', '重新读取技能', {
        type: 'warning', confirmButtonText: '清除草稿并读取', cancelButtonText: '保留草稿',
      })
    } catch { return }
    if (!editing.value) return
    saveConfigurationDraft(key)
    loadForm(skill())
  }

  function keepDraft() {
    if (!editing.value) return
    revision.value = platform.skillConfigurationRevision(skill())
    baseline.value = JSON.stringify(fields(skill()))
    reviewing.value = false
    stash()
  }

  const issue = computed(() => {
    if (!form.value) return ''
    if (!form.value.name.trim()) return '请填写技能名称'
    if (!form.value.description.trim()) return '请填写技能描述'
    if (form.value.description.trim().length > 1024) return '技能描述最多 1024 个字符'
    if (!form.value.instructions.trim()) return '请填写技能指令'
    return ''
  })
  function save() {
    if (!form.value || !editing.value || !dirty.value || conflict.value || issue.value) return false
    const { name, description, instructions, bindings } = form.value
    const item = skill()
    const saveSkill = item.scope === 'organization' ? platform.saveOrganizationSkill : platform.savePersonalResource
    const updated = saveSkill({
      name, description, type: '技能', status: item.status, allowedUserIds: item.allowedUserIds,
      skillInstructions: instructions, assetBindings: item.scope === 'organization' ? bindings : undefined,
    }, item.id, revision.value)
    if (!updated) {
      ElMessage.error('技能未保存，请核对编辑权限和资源绑定。')
      return false
    }
    saveConfigurationDraft(key)
    loadForm(updated)
    ElMessage.success('技能已保存')
    return true
  }

  return { form, editing, dirty, issue, stored, conflict, reviewing, start, reload, keepDraft, save, confirmingLeave, finishLeave }
}
