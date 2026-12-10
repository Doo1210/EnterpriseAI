<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { organizationPickerRows } from '@/organizationPicker'
import { usePlatformStore, type User } from '@/stores/platform'
import type { SharedWorkspace, SharedWorkspacePermission } from '@/stores/sharedWorkspaces'
import OrganizationPickerList from './OrganizationPickerList.vue'

const props = defineProps<{ title: string; candidates: User[] }>()
const members = defineModel<SharedWorkspace['members']>({ required: true })
const platform = usePlatformStore()
const titleId = useId()
const search = ref('')
const collapsed = ref(new Set<string>())
const items = computed(() => {
  const query = search.value.trim().toLocaleLowerCase()
  const selected = new Map(members.value.map(member => [member.userId, member]))
  return organizationPickerRows(platform.organizationDepartments, props.candidates, query, collapsed.value, true).map(row => {
    const member = row.subject === 'member' ? selected.get(row.id) : undefined
    return {
      key: `${row.subject}:${row.id}`, row, member,
      checked: !!member, disabled: row.disabled,
      expanded: row.expandable && !query ? !collapsed.value.has(row.id) : undefined,
    }
  })
})

function toggleDepartment(id: string) {
  if (collapsed.value.has(id)) collapsed.value.delete(id)
  else collapsed.value.add(id)
}

function selectMember(userId: string, checked: boolean) {
  members.value = checked
    ? [...members.value, { userId, permission: 'view' }]
    : members.value.filter(member => member.userId !== userId)
}

function setPermission(userId: string, permission: SharedWorkspacePermission) {
  members.value = members.value.map(member => member.userId === userId ? { userId, permission } : member)
}
</script>

<template>
  <section :aria-labelledby="titleId">
    <div class="space-member-heading">
      <h3 :id="titleId">{{ title }}</h3>
      <span class="muted" aria-live="polite">已选 {{ members.length }} 位成员</span>
    </div>
    <OrganizationPickerList v-model="search" :items="items" search-label="搜索部门或成员"
      list-label="空间成员组织树" object-label="部门与成员" empty-text="没有匹配的成员"
      @toggle="item => toggleDepartment(item.row.id)" @choose="(item, checked) => selectMember(item.row.id, checked)">
      <template #permission="{ item }">
        <el-select v-if="item.member" :model-value="item.member.permission" size="small" :aria-label="item.row.name + '的权限'"
          @update:model-value="(permission: SharedWorkspacePermission) => setPermission(item.row.id, permission)">
          <el-option label="可查看" value="view" />
          <el-option label="可编辑" value="edit" />
        </el-select>
      </template>
    </OrganizationPickerList>
  </section>
</template>

<style scoped>
.space-member-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 8px; }
.space-member-heading h3 { margin: 0; font-size: 14px; font-weight: 600; }
.space-member-heading span { font-size: 12px; }
</style>
