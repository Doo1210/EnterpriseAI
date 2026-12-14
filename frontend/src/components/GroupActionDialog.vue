<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Power, Trash2, X } from 'lucide-vue-next'
import type { GroupAction, GroupDecision } from '@/groupGrants'
import type { OrganizationGroup } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ group: OrganizationGroup; action: GroupAction }>()
const emit = defineEmits<{ close: [] }>()
const platform = usePlatformStore()
const deleting = props.action === 'delete'
const verb = deleting ? '删除' : '停用'
const decision = ref<GroupDecision>()
const affected = computed(() => platform.groupActionImpact(props.group.id))
const effects = computed(() => [
  { key: 'lost', label: '失去权限' }, { key: 'lower', label: '权限降低' }, { key: 'kept', label: '权限不变' },
].map(item => ({ ...item, names: affected.value.filter(person => person.effect === item.key).map(person => person.name) }))
  .filter(item => item.names.length))

function confirm() {
  if (!decision.value) return
  const hasGrants = !!affected.value.length
  if (platform.applyGroupAction(props.group.id, props.action, decision.value)) {
    const result = decision.value === 'keep' ? '原有权限已保留' : '本组授权已撤回'
    ElMessage.success('分组已' + verb + (hasGrants ? '，' + result : ''))
  } else ElMessage.warning('分组已变更或无操作权限，请重新核对')
  emit('close')
}
</script>

<template>
  <el-dialog :model-value="true" :title="verb + '「' + group.name + '」？'" class="organization-dialog" align-center append-to-body
    width="min(500px, calc(100vw - 24px))" :close-on-click-modal="false" :before-close="() => emit('close')">
    <p class="muted">{{ deleting ? '删除后无法恢复分组和成员名单，用户账号不受影响。' : '停用后保留成员名单，新增授权时不能再从本组选人。' }}</p>
    <fieldset>
      <legend>如何处理通过本组授予的权限？</legend>
      <label>
        <input v-model="decision" type="radio" name="group-decision" value="keep" aria-label="保留已有权限" />
        <span>保留已有权限<small>{{ deleting ? '将本组授权转为个人授权，权限等级保持不变。' : '用户可以继续使用通过本组获得的权限。' }}</small></span>
      </label>
      <label>
        <input v-model="decision" type="radio" name="group-decision" value="revoke" aria-label="撤回本组授权" />
        <span>撤回本组授权<small>仅撤回通过本组获得的权限，其他来源的授权继续生效。</small></span>
      </label>
    </fieldset>
    <div v-if="decision === 'revoke' && affected.length" class="impact" role="status">
      <div v-for="item in effects" :key="item.key"><span :class="item.key">{{ item.label }}</span>{{ item.names.join('、') }}</div>
      <small v-if="!deleting">重新启用分组不会自动恢复已撤回的权限。</small>
    </div>
    <small v-if="!affected.length">当前没有通过本组授予的权限，两种选择均不影响用户已有权限。</small>
    <template #footer>
      <div class="organization-dialog-actions">
        <el-button :icon="X" @click="emit('close')">取消</el-button>
        <el-button :type="deleting || decision === 'revoke' ? 'danger' : 'primary'" :disabled="!decision"
          :icon="deleting ? Trash2 : Power" @click="confirm">确认{{ verb }}{{ !decision ? '' : decision === 'keep' ? '并保留' : '并撤回' }}</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
p, fieldset { margin: 0; line-height: 1.6; }
fieldset { border: 0; padding: 0; margin-top: 16px; min-width: 0; }
legend { padding: 0; font-weight: 600; }
label { display: flex; gap: 10px; padding: 11px 12px; margin-top: 9px; border: 1px solid var(--line); border-radius: 8px; cursor: pointer; }
label:hover, label:has(:checked) { border-color: var(--accent); }
label:has(:checked) { background: var(--soft); }
input { align-self: flex-start; flex: none; margin: 4px 0 0; accent-color: var(--accent); }
small { display: block; margin-top: 9px; color: var(--muted); font-size: 13px; line-height: 1.5; }
label small { margin-top: 2px; }
.impact { margin-top: 12px; font-size: 13px; line-height: 1.7; }
.impact div { display: grid; grid-template-columns: 76px 1fr; }
.lost { color: var(--el-color-danger); }
.lower { color: var(--el-color-warning-dark-2); }
.kept { color: var(--muted); }
</style>
