<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { grantDirectory, type MemberEdits, type PermissionRow } from '@/grantMembers'
import { usePlatformStore } from '@/stores/platform'
import { useSharedWorkspacesStore, type SharedWorkspace, type SharedWorkspacePermission } from '@/stores/sharedWorkspaces'
import MemberPermissionDialog from './MemberPermissionDialog.vue'

const props = defineProps<{ spaceId: string; startAdding?: boolean }>()
const open = defineModel<boolean>({ required: true })
const platform = usePlatformStore()
const shared = useSharedWorkspacesStore()
const space = computed(() => shared.workspaces.find(item => item.id === props.spaceId))
const canManage = computed(() => shared.canManage(props.spaceId))
const directory = computed(() => grantDirectory(platform.organizationDepartments, platform.users, platform.organizationGroups))
const base = shallowRef<SharedWorkspace['members']>([])
const edits = ref<MemberEdits<SharedWorkspacePermission>>(new Map())
const levels = ['view', 'edit'] as const

watch([() => space.value?.id, () => platform.currentUser.id, canManage], () => { open.value = false })
watch(open, visible => {
  if (!visible) return
  base.value = space.value?.members.map(member => ({ ...member })) ?? []
  edits.value.clear()
}, { immediate: true })

const rows = computed<PermissionRow<SharedWorkspacePermission>[]>(() => {
  const owner = directory.value.byId.get(space.value?.creatorId ?? '')
  if (!owner) return []
  const rows: PermissionRow<SharedWorkspacePermission>[] = [{ ...owner, locked: true, retained: '创建者' }]
  const members = canManage.value ? base.value : space.value?.members ?? []
  const assigned = new Map(members.map(member => [member.userId, member.permission]))
  for (const person of directory.value.people) {
    const permission = assigned.get(person.id)
    if (!permission) continue
    rows.push({ ...person, value: { permission } })
    assigned.delete(person.id)
  }
  // 组织目录中已找不到的账号仍允许从空间移除。
  for (const [id, permission] of assigned) {
    rows.push({ id, name: '未知成员', login: id, department: '—', path: '', search: id.toLowerCase(), value: { permission } })
  }
  return rows
})

async function save() {
  if (!open.value || !canManage.value || !edits.value.size) return
  const spaceId = props.spaceId
  const removed = rows.value.filter(row => edits.value.get(row.id) === null)
  if (removed.length) {
    const names = removed.slice(0, 3).map(row => row.name).join('、') + (removed.length > 3 ? '等 ' + removed.length + ' 人' : '')
    try {
      await ElMessageBox.confirm(`确认移除${names}并保存全部变更？移除后将无法访问该空间，已上传的文件会保留。`, '移除成员', {
        type: 'warning', confirmButtonType: 'danger', confirmButtonText: '确认移除并保存', cancelButtonText: '继续编辑',
      })
    } catch { return }
    if (!open.value || props.spaceId !== spaceId || !canManage.value) return
  }
  const changes = new Map<string, SharedWorkspacePermission | null>()
  for (const [id, edit] of edits.value) changes.set(id, edit?.permission ?? null)
  if (!shared.saveMemberChanges(spaceId, base.value, changes)) {
    ElMessage.error('无法保存，请重新打开并核对成员名单与账号状态')
    return
  }
  edits.value.clear()
  ElMessage.success('成员权限已保存')
  open.value = false
}
</script>

<template>
  <MemberPermissionDialog v-if="space" v-model:open="open" v-model:edits="edits"
    :title="canManage ? '管理成员' : '查看成员'" :read-only="!canManage" :object-name="space.name" :owner-id="space.creatorId"
    workspace :start-adding="startAdding" :directory="directory" :original-rows="rows" :levels="levels"
    :editor-keys="['scope', 'group', 'space', 'folder', 'section']" @save="save" />
</template>
