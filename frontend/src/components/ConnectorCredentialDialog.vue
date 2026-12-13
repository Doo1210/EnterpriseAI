<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import AssetDialog from './AssetDialog.vue'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ resourceId: string }>()
const open = defineModel<boolean>({ required: true })
const platform = usePlatformStore()
const credential = ref('')
const connection = computed(() => platform.portalConnectors.find(item => item.id === platform.resolveConnectorId(props.resourceId)))
watch([open, () => props.resourceId], () => { credential.value = '' })
function save() {
  if (!platform.saveMyConnectorCredential(props.resourceId, credential.value)) {
    ElMessage.error('绑定失败，请检查最新实例授权与凭据方式。')
    return
  }
  credential.value = ''
  open.value = false
  ElMessage.success(connection.value?.personal ? '本人凭据已保存，请重新测试连接。' : '已绑定本人凭据（演示），可继续配置助理')
}
</script>

<template>
  <AssetDialog v-model="open" type="连接器" title="绑定本人凭据" :description="connection?.name" :close-on-click-modal="false">
    <p class="muted">仅绑定 {{ platform.currentUser.name }} 的身份。保存后不回显；原型仅保存演示凭据引用。</p>
    <el-form label-position="top" @submit.prevent="save">
      <el-form-item label="本人凭据" required><el-input v-model="credential" aria-label="本人凭据" type="password" autocomplete="off" placeholder="输入本人身份凭据" /></el-form-item>
    </el-form>
    <template #footer><el-button @click="open = false">取消</el-button><el-button type="primary" :disabled="!credential.trim()" @click="save">保存本人凭据</el-button></template>
  </AssetDialog>
</template>
