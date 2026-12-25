<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Info, TriangleAlert } from 'lucide-vue-next'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { configuredAdminMenus, configuredMenus, menuDifference, type OrganizationRole, type RoleTransfer } from '@/stores/organizationRoles'

const props = defineProps<{ role: OrganizationRole; action: 'disable' | 'delete' }>()
const emit = defineEmits<{ close: [] }>()
const admin = useOrganizationAdminStore()
const options = computed(() => admin.roleTransferTargets(props.role.id))
const targetId = ref('')
const choosing = ref(false)
function onEscape(event: KeyboardEvent) {
  if (choosing.value) return
  event.stopPropagation()
  emit('close')
}
const target = computed(() => options.value.find(item => item.id === targetId.value))
const difference = computed(() => target.value && menuDifference(
  configuredMenus(props.role, admin.menuGroups).filter(menu => !menu.paused),
  configuredMenus(target.value, admin.menuGroups).filter(menu => !menu.paused)))
const snapshot: RoleTransfer = {
  sourceVersion: props.role.version, memberIds: admin.roleMembers(props.role.id).map(user => user.id), menuIds: [...admin.menuIds],
  targetId: '', targetVersion: 0,
}
const memberCount = snapshot.memberIds.length
const needsTransfer = memberCount > 0
const deleting = props.action === 'delete'
const actionLabel = deleting ? '删除' : '停用'
const title = needsTransfer ? actionLabel + '角色并移交用户' : '删除角色'
function choose(id: string) {
  targetId.value = id
  snapshot.targetId = id
  snapshot.targetVersion = target.value?.version ?? 0
}
function confirm() {
  if (needsTransfer && !target.value) return
  const saved = deleting
    ? admin.deleteRole(props.role.id, snapshot.sourceVersion, needsTransfer ? snapshot : undefined)
    : admin.setRoleEnabled(props.role.id, false, snapshot)
  if (!saved) ElMessage.warning('角色或关联用户已变化，请重新核对后操作。')
  else if (target.value) ElMessage.success('已将 ' + memberCount + ' 名用户移交至「' + target.value.name + '」并' + actionLabel + '原角色')
  else ElMessage.success('已删除角色「' + props.role.name + '」')
  emit('close')
}
</script>

<template>
  <el-dialog :model-value="true" :before-close="() => emit('close')" :close-on-click-modal="false" :title="title"
    :width="needsTransfer ? 'min(680px, calc(100vw - 24px))' : 'min(460px, calc(100vw - 24px))'"
    class="organization-dialog role-dialog" align-center append-to-body>
    <p v-if="!needsTransfer" class="intro">「{{ role.name }}」当前没有关联用户。确认删除该角色及其菜单权限配置吗？此操作无法撤销。</p>
    <template v-else>
      <p class="intro">「{{ role.name }}」有 <strong>{{ memberCount }} 名关联用户</strong>，{{ actionLabel }}前需全部移交至同一个角色。</p>
      <label class="target-label" for="role-transfer-target">接收角色 <b>*</b></label>
      <div @keydown.esc.capture="onEscape">
        <el-select @visible-change="choosing = $event" id="role-transfer-target" :model-value="targetId" placeholder="请选择接收角色" aria-label="接收角色" @change="choose">
          <el-option v-for="item in options" :key="item.id" :value="item.id" :label="item.name" />
        </el-select>
      </div>
      <div v-if="target?.systemRole === 'admin'" class="warning" role="alert"><TriangleAlert :size="16" />
        移交后，所有关联用户将成为系统管理员，获得全部后台权限，包括角色与权限管理。</div>
      <p v-else-if="target && !configuredAdminMenus(target, admin.menuGroups).length" class="role-hint"><Info :size="15" />移交后，这 {{ memberCount }} 名用户将无法进入管理后台。</p>
      <div v-if="difference" class="role-difference" aria-live="polite">
        <div><strong>获得权限</strong>{{ difference.added.join('、') || '无' }}</div>
        <div><strong>失去权限</strong>{{ difference.removed.join('、') || '无' }}</div>
      </div>
      <p v-if="deleting" class="role-hint"><Info :size="15" />移交后将删除原角色及其菜单权限配置，无法撤销。用户账号和门户资源授权保持不变。</p>
      <p v-else class="role-hint"><Info :size="15" />移交后按接收角色开放菜单，用户在工作门户的资源授权保持不变。</p>
    </template>
    <template #footer>
      <div class="organization-dialog-actions">
        <el-button @click="emit('close')">取消</el-button>
        <el-button :type="deleting ? 'danger' : 'primary'" :disabled="needsTransfer && !target" @click="confirm">
          {{ needsTransfer ? '确认移交并' + actionLabel : '确认删除' }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.intro { margin: 0; line-height: 1.7; color: var(--text); }
.target-label { display: block; margin: 17px 0 8px; font-weight: 600; }
.target-label b { color: var(--el-color-danger); }
.warning { display: flex; align-items: start; gap: 10px; font-size: 13px; line-height: 1.6; padding: 10px 13px; border-radius: 8px; margin-top: 14px; background: var(--el-color-warning-light-9); color: var(--el-color-warning-dark-2); }
.warning svg { flex: none; margin-top: 2px; }
.role-hint { margin: 14px 0 0; }
</style>
