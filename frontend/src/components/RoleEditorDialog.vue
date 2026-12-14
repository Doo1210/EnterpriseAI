<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Info, Users } from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { configuredMenus, menuDifference, permissionsForRole, type OrganizationRole } from '@/stores/organizationRoles'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import { changedSelections } from '@/editProtection'
import RoleMenuMatrix from './RoleMenuMatrix.vue'

const props = defineProps<{ role?: OrganizationRole; members: number }>()
const emit = defineEmits<{ close: [] }>()
const admin = useOrganizationAdminStore()
const original = props.role
const version = original?.version
const previous = original ? configuredMenus(original, admin.menuGroups) : []
const initial = previous.map(item => item.id)
const draft = reactive({ name: original?.name ?? '', description: original?.description ?? '', managementPermissions: [...initial] })
const reviewing = ref(false)
const menus = computed(() => admin.menuGroups.flatMap(group => group.menus))
const available = computed(() => menus.value.filter(menu => !menu.paused))
const selected = computed(() => menus.value.filter(item => draft.managementPermissions.includes(item.id)))
const count = computed(() => selected.value.filter(menu => !menu.paused).length)
const difference = computed(() => menuDifference(previous, selected.value))
const changed = computed(() => changedSelections(initial, draft.managementPermissions).size)
const duplicate = computed(() => admin.roles.some(item => item.id !== original?.id && item.name === draft.name.trim()))
const valid = computed(() => draft.name.trim() && !duplicate.value && draft.managementPermissions.length
  && (!original || changed.value || draft.name.trim() !== original.name || draft.description.trim() !== original.description))
const { confirmDiscard, beforeClose } = useUnsavedChanges(computed(() => changed.value >= 2), ['detail'])

function closeEditor(done: () => void) {
  if (reviewing.value) reviewing.value = false
  else void beforeClose(done)
}
async function cancel() {
  if (await confirmDiscard()) emit('close')
}
function save() {
  if (!valid.value) return
  if (props.members && changed.value && !reviewing.value) {
    reviewing.value = true
    return
  }
  const managementPermissions = [...draft.managementPermissions]
  if (original && permissionsForRole(original).includes('runs')) managementPermissions.push('runs')
  if (original?.version !== version || !admin.saveRole({ ...draft, managementPermissions, kind: 'management', capabilityIds: [] }, original?.id)) {
    ElMessage.warning('请重新核对角色名称、菜单权限和当前版本。')
    return
  }
  ElMessage.success('角色已保存')
  emit('close')
}
</script>

<template>
  <el-dialog :model-value="true" :before-close="closeEditor" @closed="emit('close')"
    :close-on-click-modal="false" :title="reviewing ? '确认调整菜单权限' : original ? '编辑角色' : '新建角色'"
    width="min(720px, calc(100vw - 24px))" class="organization-dialog role-dialog" align-center append-to-body>
    <template v-if="reviewing">
      <p class="impact">保存后，「{{ draft.name }}」的 <strong>{{ members }} 名关联用户</strong> 将立即按新权限访问管理后台。</p>
      <div class="role-difference">
        <div><strong>获得权限</strong>{{ difference.added.join('、') || '无' }}</div>
        <div><strong>失去权限</strong>{{ difference.removed.join('、') || '无' }}</div>
      </div>
      <p class="role-hint"><Info :size="15" />用户在工作门户的资源授权保持不变。</p>
    </template>
    <form v-else id="role-editor-form" @submit.prevent="save">
      <div class="role-fields">
        <div><label for="role-name">角色名称 <b>*</b></label>
          <el-input id="role-name" v-model="draft.name" aria-label="角色名称" placeholder="请输入角色名称" maxlength="40" />
          <small v-if="duplicate" role="alert">角色名称已存在</small>
        </div>
        <div><label for="role-description">角色描述</label>
          <el-input id="role-description" v-model="draft.description" aria-label="角色描述" placeholder="说明角色的职责与适用人员" maxlength="180" />
        </div>
      </div>
      <div class="matrix-title"><strong>后台菜单权限</strong><span>已选 <b>{{ count }}</b> / {{ available.length }} 项</span></div>
      <RoleMenuMatrix v-model="draft.managementPermissions" editable />
      <p v-if="!draft.managementPermissions.length && (draft.name.trim() || original)" class="role-hint" role="status"><Info :size="15" />请至少选择一项后台菜单权限。</p>
      <p v-else class="role-hint"><Info :size="15" />全选仅包含当前可选菜单，后续增加的菜单需手动授权。</p>
    </form>
    <template #footer>
      <div class="organization-dialog-actions">
        <template v-if="reviewing">
          <el-button @click="reviewing = false">返回编辑</el-button>
          <el-button type="primary" @click="save">确认保存</el-button>
        </template>
        <template v-else>
          <span v-if="original" class="role-hint"><Users :size="15" />关联用户 {{ members }} 人</span>
          <el-button @click="cancel">取消</el-button>
          <el-button type="primary" native-type="submit" form="role-editor-form" :disabled="!valid">保存角色</el-button>
        </template>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.role-fields { display: grid; grid-template-columns: 2fr 3fr; gap: 14px; }
.role-fields label, .matrix-title strong { display: block; margin-bottom: 8px; font-size: 13px; font-weight: 600; color: var(--text); }
.role-fields b, .role-fields small { color: var(--el-color-danger); }
.matrix-title { display: flex; justify-content: space-between; margin-top: 19px; }
.matrix-title span { font-size: 12px; color: var(--muted); }
.matrix-title b { color: var(--accent); }
.role-hint { margin: 10px 0 0; }
.impact { margin: 0; line-height: 1.7; }
@media(max-width: 550px) { .role-fields { grid-template-columns: 1fr; } }
</style>
