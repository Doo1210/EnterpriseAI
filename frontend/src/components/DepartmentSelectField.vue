<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElTreeSelect } from 'element-plus'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { buildDepartmentTree } from '@/stores/organizationAdminData'
import DepartmentPathTooltip from './DepartmentPathTooltip.vue'

defineProps<{
  label: string
  placeholder: string
  options: ReturnType<typeof buildDepartmentTree>
  required?: boolean
  active: boolean
}>()
const departmentId = defineModel<string>({ required: true })
const organization = useOrganizationAdminStore()
const path = computed(() => organization.departmentPath(departmentId.value))
const choosing = ref(false)
</script>

<template>
  <DepartmentPathTooltip :path="path" :disabled="!active || choosing">
    <el-form-item class="department-field" :label="label" :required="required">
      <ElTreeSelect v-model="departmentId" :data="options" node-key="id" :props="{ label: 'name' }"
        check-strictly filterable :clearable="!required" value-on-clear="" :render-after-expand="false"
        :default-expanded-keys="options.map(node => node.id)" :aria-label="label" :placeholder="placeholder"
        @visible-change="choosing = $event">
        <template #label="{ label: name }">{{ path || name }}</template>
      </ElTreeSelect>
    </el-form-item>
  </DepartmentPathTooltip>
</template>

<style scoped>
.department-field :deep(.el-select__selection) { display: grid; grid-template-columns: minmax(0, 1fr); }
.department-field :deep(.el-select__selected-item) { grid-area: 1 / 1; min-width: 0; }
.department-field :deep(.el-select__input:focus-visible) { outline: none; }
.department-field :deep(.el-select__placeholder) { position: static; transform: none; white-space: normal; overflow-wrap: anywhere; }
</style>
