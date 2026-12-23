<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Search } from 'lucide-vue-next'
import { grantDirectory, matchesMember } from '@/grantMembers'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import DepartmentPathTooltip from './DepartmentPathTooltip.vue'
import OrganizationDepartmentTree from './OrganizationDepartmentTree.vue'

const props = defineProps<{ original: ReadonlySet<string> }>()
const selected = defineModel<Set<string>>({ required: true })
const organization = useOrganizationAdminStore()
const directory = computed(() => grantDirectory(organization.visibleDepartments, organization.visibleMembers, []))
const departmentId = ref('')
const department = computed(() => organization.visibleDepartments.find(item => item.id === departmentId.value))
const scope = (id: string) => directory.value.scopes.get('department:' + id) ?? []
const counts = computed(() => new Map(organization.visibleDepartments.map(item => [item.id, scope(item.id).length])))
const query = ref('')
const onlySelected = ref(false)
const list = ref<HTMLElement>()
watch([departmentId, query, onlySelected], () => { if (list.value) list.value.scrollTop = 0 })

const people = computed(() => {
  const members = department.value ? new Set(scope(department.value.id)) : undefined
  return organization.visibleMembers.flatMap(user => {
    const person = directory.value.byId.get(user.id)
    if (!person || (members && !members.has(user.id)) || (onlySelected.value && !selected.value.has(user.id))
      || !matchesMember(person, query.value)) return []
    return [{ ...person, locked: user.status === 'disabled' && !props.original.has(user.id) }]
  })
})
const selectable = computed(() => people.value.filter(person => !person.locked))
const allSelected = computed(() => !!selectable.value.length && selectable.value.every(person => selected.value.has(person.id)))

function toggleCurrent() {
  const next = new Set(selected.value)
  for (const person of selectable.value) {
    if (allSelected.value) next.delete(person.id)
    else next.add(person.id)
  }
  selected.value = next
}
</script>

<template>
  <section aria-label="组内成员">
    <header class="member-heading">
      <h2>组内成员</h2>
      <span role="status">已选 {{ selected.size }} 人</span>
      <el-button :aria-pressed="onlySelected" :type="onlySelected ? 'primary' : 'default'" plain
        @click="onlySelected = !onlySelected">{{ onlySelected ? '查看全部' : '仅看已选' }}</el-button>
    </header>
    <div class="member-layout">
      <OrganizationDepartmentTree :selected-id="departmentId" :picker-counts="counts" @select="departmentId = $event" />
      <section class="people-panel" aria-label="人员列表">
        <header class="people-heading">
          <strong :title="department?.name">{{ department?.name ?? (onlySelected ? '已选人员' : '全部人员') }}</strong>
          <span class="muted">{{ people.length }} 人</span>
        </header>
        <div class="people-controls">
          <el-input v-model="query" :prefix-icon="Search" aria-label="搜索姓名或登录名" placeholder="搜索姓名或登录名" clearable />
          <el-button link type="primary" :disabled="!selectable.length" @click="toggleCurrent">{{ allSelected ? '取消全选' : '全选当前' }}</el-button>
        </div>
        <div ref="list" class="member-rows">
          <label v-for="person in people" :key="person.id" class="member-row" :class="{ locked: person.locked }">
            <input v-model="selected" type="checkbox" :value="person.id" :aria-label="'选中 ' + person.name" :disabled="person.locked" />
            <span class="member-avatar" aria-hidden="true">{{ person.name.slice(0, 1) }}</span>
            <span class="member-name"><strong>{{ person.name }}</strong><small>{{ person.login }}</small></span>
            <small v-if="person.user.status === 'disabled'">已停用</small>
            <DepartmentPathTooltip :path="person.path">
              <small class="member-department">{{ person.department }}</small>
            </DepartmentPathTooltip>
          </label>
          <p v-if="!people.length" class="muted">{{ onlySelected && !selected.size ? '尚未选择成员' : '没有匹配的人员' }}</p>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.member-heading, .people-heading, .people-controls, .member-row { display: flex; align-items: center; gap: 8px; }
.member-heading { margin-bottom: 8px; }
.member-heading h2 { margin: 0; color: var(--text); font-size: 14px; }
.member-heading span { padding: 2px 8px; border-radius: var(--radius-pill); background: var(--surface-muted); color: var(--muted); font-size: 12px; line-height: 18px; }
.member-heading .el-button { margin-left: auto; }
.el-button { flex: none; padding-inline: 10px; font-size: 13px; }
.member-layout { display: grid; grid-template-columns: 34% minmax(0, 1fr); gap: 10px; height: clamp(240px, 100dvh - 392px, 356px); }
.people-panel {
  display: grid; grid-template-rows: 40px auto minmax(0, 1fr); grid-template-columns: minmax(0, 1fr);
  min-height: 0; overflow: hidden; border-radius: var(--admin-card-radius); border: 1px solid var(--admin-stroke);
}
.people-heading { padding: 0 13px; gap: 14px; background: var(--admin-panel-tint); border-bottom: 1px solid var(--admin-stroke); }
.people-heading strong { color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.people-heading span { flex: none; font-size: 13px; }
.people-controls { padding: 8px 8px 6px; gap: 6px; }
.people-controls .el-input { min-width: 0; font-size: 13px; }
.member-rows { padding: 0 7px 6px; overflow: auto; overscroll-behavior: contain; }
.member-rows p { margin: 25px 0; text-align: center; }
.member-row { min-height: 44px; padding: 3px 7px; border-radius: 5px; cursor: pointer; }
.member-row:hover { background: var(--admin-row-hover); }
.member-row:has(:checked) { background: var(--soft); }
.member-row.locked { opacity: .65; cursor: not-allowed; }
.member-row input { flex: none; width: 15px; height: 15px; margin: 0; cursor: inherit; }
.member-avatar {
  display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 8px;
  background: var(--surface-muted); color: var(--muted); font-size: 13px; font-weight: 600;
}
.member-name { display: grid; min-width: 0; color: var(--text); }
.member-row small { font-size: 12px; color: var(--muted); }
.member-name > *, .member-department { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.member-department { margin-left: auto; max-width: 40%; }
@media (max-width: 640px) {
  .member-layout { grid-template-columns: minmax(0, 1fr); grid-template-rows: 204px clamp(222px, 100dvh - 590px, 310px); height: auto; }
}
@media (max-width: 440px) {
  .member-avatar { display: none; }
  .member-row { padding-inline: 4px; gap: 6px; }
  .people-controls .el-input :deep(.el-input__wrapper) { padding-inline: 6px; }
}
</style>
