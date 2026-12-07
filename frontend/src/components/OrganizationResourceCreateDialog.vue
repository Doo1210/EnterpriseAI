<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { resourceTypes } from '@/resourceNavigation'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { Resource } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'

const props = defineProps<{ defaultType?: Resource['type'] }>()
const emit = defineEmits<{ saved: [id: string] }>()
const open = defineModel<boolean>({ required: true })
const organization = useOrganizationAdminStore()
const draft = reactive<Pick<Resource, 'name' | 'description' | 'type'>>({ name: '', description: '', type: '知识' })
const dirty = computed(() => open.value && (!!draft.name || !!draft.description || draft.type !== (props.defaultType ?? '知识')))
const { beforeClose, confirmDiscard } = useUnsavedChanges(dirty)

watch(open, visible => {
  if (visible) Object.assign(draft, { name: '', description: '', type: props.defaultType ?? '知识' })
})

async function cancel() {
  if (await confirmDiscard()) open.value = false
}

function save() {
  const id = organization.createOrganizationResource(draft)
  if (!id) {
    ElMessage.warning('请核对资源名称、类型及操作权限')
    return
  }
  open.value = false
  ElMessage.success('已创建组织资源草稿')
  emit('saved', id)
}
</script>

<template>
  <el-dialog v-model="open" title="新增组织资源" width="min(500px, calc(100vw - 24px))" class="organization-dialog"
    align-center append-to-body :before-close="beforeClose" :close-on-click-modal="false">
    <el-form id="organization-resource-create-form" label-position="top" @submit.prevent="save">
      <el-form-item label="资源名称" required>
        <el-input v-model="draft.name" aria-label="资源名称" maxlength="60" />
      </el-form-item>
      <el-form-item label="资源类型" required>
        <el-select v-model="draft.type" aria-label="资源类型">
          <el-option v-for="type in resourceTypes" :key="type" :label="type" :value="type" />
        </el-select>
      </el-form-item>
      <el-form-item label="用途说明">
        <el-input v-model="draft.description" type="textarea" aria-label="用途说明" :rows="3" maxlength="400" />
      </el-form-item>
    </el-form>
    <template #footer>
      <div class="organization-dialog-actions">
        <el-button @click="cancel">取消</el-button>
        <el-button type="primary" native-type="submit" form="organization-resource-create-form" :disabled="!draft.name.trim()">创建草稿</el-button>
      </div>
    </template>
  </el-dialog>
</template>
