<script setup lang="ts">
import { adminDetailLocation } from '@/adminDetailDialog'
import { computed, ref, watch } from 'vue'
import { ElDrawer, ElMessage } from 'element-plus'
import AdminGroupAccessImpact from '@/components/AdminGroupAccessImpact.vue'
import { useOrganizationAdminStore, type AdminCapability } from '@/stores/organizationAdmin'
import { useUnsavedChanges } from '@/useUnsavedChanges'

const props = defineProps<{ capability: AdminCapability }>()
const organization = useOrganizationAdminStore()
const open = ref(false)
const draft = ref<string[]>([])
const assigned = computed(() => organization.groupsForCapability(props.capability.id))
const dirty = computed(() => open.value && (draft.value.length !== assigned.value.length
  || assigned.value.some(group => !draft.value.includes(group.id))))
const impact = computed(() => dirty.value ? organization.previewCapabilityGroups(props.capability.id, draft.value) : undefined)
const { beforeClose, confirmDiscard } = useUnsavedChanges(dirty)

watch(() => props.capability.id, () => { open.value = false })

function edit() {
  draft.value = assigned.value.map(group => group.id)
  open.value = true
}

async function cancel() {
  if (await confirmDiscard()) open.value = false
}

function save() {
  if (!organization.setCapabilityGroups(props.capability.id, draft.value)) {
    ElMessage.warning('请核对分组和当前账号的授权资格')
    return
  }
  open.value = false
  ElMessage.success('分组使用权已保存')
}
</script>

<template>
  <section class="capability-group-access" aria-label="用户分组授权">
    <div class="group-access-heading">
      <h3>用户分组授权</h3>
      <el-button @click="edit">编辑分组授权</el-button>
    </div>
    <div class="group-tags" v-if="assigned.length">
      <RouterLink v-for="group in assigned" :key="group.id" :to="adminDetailLocation('admin-groups', group.id)">
        <el-tag :type="group.enabled ? 'primary' : 'info'" effect="plain">{{ group.name }}{{ group.enabled ? '' : ' · 已停用' }}</el-tag>
      </RouterLink>
    </div>
    <p v-else class="muted">暂无分组授权</p>
    <ElDrawer v-model="open" :title="`编辑分组授权 · ${props.capability.name}`" size="min(100vw, 600px)" append-to-body :before-close="beforeClose">
      <el-form label-position="top" @submit.prevent="save">
        <el-form-item label="用户分组">
          <el-select v-model="draft" multiple filterable clearable aria-label="选择授权分组" placeholder="选择用户分组">
            <el-option v-for="group in organization.userGroups" :key="group.id" :value="group.id"
              :label="`${group.name} · ${group.memberIds.length} 人${group.enabled ? '' : ' · 已停用'}`" />
          </el-select>
        </el-form-item>
        <p v-if="!organization.userGroups.length" class="muted"><RouterLink :to="{ name: 'admin-groups' }">前往新建用户分组</RouterLink></p>
        <AdminGroupAccessImpact v-if="impact" :items="[impact]" />
        <div class="form-actions">
          <el-button @click="cancel">取消</el-button>
          <el-button type="primary" native-type="submit" :disabled="!dirty">保存分组授权</el-button>
        </div>
      </el-form>
    </ElDrawer>
  </section>
</template>

<style scoped>
.capability-group-access { padding-block: 14px; border-top: 1px solid var(--line); }
.group-access-heading, .group-tags, .form-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.group-access-heading { justify-content: space-between; margin-bottom: 8px; }
.group-access-heading h3, .capability-group-access p { margin: 0; }
.group-tags .el-tag { height: auto; min-height: 24px; white-space: normal; overflow-wrap: anywhere; }
.form-actions { justify-content: flex-end; margin-top: 16px; }
</style>
