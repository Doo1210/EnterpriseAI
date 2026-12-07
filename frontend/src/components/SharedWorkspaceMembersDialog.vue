<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { usePlatformStore } from '@/stores/platform'
import { useSharedWorkspacesStore, type SharedWorkspacePermission } from '@/stores/sharedWorkspaces'
import WorkspaceDialog from './WorkspaceDialog.vue'

const props = defineProps<{ spaceId: string }>()
const open = defineModel<boolean>({ default: false })
const platform = usePlatformStore()
const sharedWorkspaces = useSharedWorkspacesStore()
const space = computed(() => sharedWorkspaces.workspaces.find(item => item.id === props.spaceId))
const canManage = computed(() => sharedWorkspaces.canManage(props.spaceId))
const visible = computed({
  get: () => open.value && canManage.value && !!space.value,
  set: (value: boolean) => { open.value = value },
})
const people = computed(() => new Map(platform.users.map(person => [person.id, person])))
const creator = computed(() => people.value.get(space.value?.creatorId ?? ''))
const members = computed(() => (space.value?.members ?? []).map(member => ({
  ...member,
  person: people.value.get(member.userId),
})).sort((left, right) => (left.person?.name ?? left.userId).localeCompare(right.person?.name ?? right.userId, 'zh-CN')))
const candidates = computed(() => {
  const assigned = new Set(space.value?.members.map(member => member.userId))
  return platform.users.filter(person => person.status !== 'disabled'
    && person.id !== space.value?.creatorId && !assigned.has(person.id))
})
const inviteId = ref('')
const invitePermission = ref<SharedWorkspacePermission>('view')
const invitee = computed(() => candidates.value.find(person => person.id === inviteId.value))

watch(() => props.spaceId, () => { open.value = false })
watch(canManage, (allowed) => { if (!allowed) open.value = false })
watch(visible, () => {
  inviteId.value = ''
  invitePermission.value = 'view'
})

function inviteMember() {
  const person = invitee.value
  if (!person || !visible.value) return
  if (!sharedWorkspaces.setMember(props.spaceId, person.id, invitePermission.value)) {
    ElMessage.error('暂时无法邀请该成员')
    return
  }
  inviteId.value = ''
  invitePermission.value = 'view'
  ElMessage.success(`已邀请 ${person.name}`)
}

function updatePermission(userId: string, previous: SharedWorkspacePermission, event: Event) {
  const field = event.target as HTMLSelectElement
  const permission = field.value
  if (visible.value && (permission === 'view' || permission === 'edit')
    && sharedWorkspaces.setMember(props.spaceId, userId, permission)) {
    ElMessage.success('已更新成员权限')
    return
  }
  field.value = previous
  ElMessage.error('暂时无法更新成员权限')
}

function removeMember(userId: string) {
  if (!visible.value) return
  if (sharedWorkspaces.removeMember(props.spaceId, userId)) ElMessage.success('已移除成员')
  else ElMessage.error('暂时无法移除该成员')
}
</script>

<template>
  <WorkspaceDialog v-model="visible" title="成员管理" :context="space?.name" :width="586" destroy-on-close>
    <div v-if="space && canManage" class="members-content">
      <form v-if="candidates.length" class="invite-form" @submit.prevent="inviteMember">
        <label>
          <span>选择成员</span>
          <select v-model="inviteId" class="workspace-dialog-select">
            <option value="" disabled>请选择成员</option>
            <option v-for="person in candidates" :key="person.id" :value="person.id">
              {{ person.name }}{{ person.department ? ' · ' + person.department : '' }}
            </option>
          </select>
        </label>
        <label>
          <span>权限</span>
          <select v-model="invitePermission" class="workspace-dialog-select">
            <option value="view">可查看</option>
            <option value="edit">可编辑</option>
          </select>
        </label>
        <el-button native-type="submit" type="primary" :disabled="!invitee">邀请成员</el-button>
      </form>
      <p v-else class="members-muted">暂无可邀请成员</p>

      <ul class="members-list" aria-label="空间成员">
        <li class="member-row">
          <div class="member-person">
            <strong>{{ creator?.name ?? '创建者' }}</strong>
            <span v-if="creator?.department">{{ creator.department }}</span>
          </div>
          <span class="creator-role">创建者</span>
        </li>
        <li v-for="member in members" :key="member.userId" class="member-row">
          <div class="member-person">
            <strong>{{ member.person?.name ?? '成员已停用' }}</strong>
            <span v-if="member.person?.status === 'disabled'">已停用</span>
            <span v-else-if="member.person?.department">{{ member.person.department }}</span>
          </div>
          <select class="workspace-dialog-select" :aria-label="`${member.person?.name ?? member.userId}的权限`" :value="member.permission"
            :disabled="!member.person || member.person.status === 'disabled'"
            @change="updatePermission(member.userId, member.permission, $event)">
            <option value="view">可查看</option>
            <option value="edit">可编辑</option>
          </select>
          <button type="button" class="workspace-dialog-remove" :aria-label="`移除${member.person?.name ?? member.userId}`"
            @click="removeMember(member.userId)">移除</button>
        </li>
      </ul>
    </div>
    <template #footer><el-button @click="visible = false">关闭</el-button></template>
  </WorkspaceDialog>
</template>

<style scoped>
.members-content { container-type: inline-size; display: grid; gap: 15px; }
.members-muted { margin: 0; color: var(--muted); font-size: 12px; }
.invite-form {
  display: grid; grid-template-columns: minmax(0, 1fr) 88px auto; align-items: end; gap: 9px;
}
.invite-form label { display: grid; gap: 5px; min-width: 0; font-size: 13px; }
.invite-form label > span { font-weight: 600; }
.invite-form .el-button { margin: 0; min-height: 34px; border-radius: 7px; }
.members-list { margin: 0; padding: 0; list-style: none; }
.member-row { display: grid; grid-template-columns: minmax(0, 1fr) 88px 34px; align-items: center; gap: 8px; padding-block: 8px; }
.member-row + .member-row { border-top: 1px solid var(--line); }
.member-person { display: grid; gap: 2px; min-width: 0; }
.member-person strong { color: var(--text); font-size: 13px; }
.member-person span { color: var(--muted); font-size: 12px; }
.member-person strong, .member-person span { overflow-wrap: anywhere; }
.creator-role { color: var(--accent); font-size: 12px; }
@container (max-width: 360px) {
  .invite-form { grid-template-columns: minmax(0, 1fr) 86px; gap: 8px; }
  .invite-form .el-button { justify-self: start; }
  .member-row { grid-template-columns: minmax(0, 1fr) 76px 34px; gap: 6px; }
}
</style>
