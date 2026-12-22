<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import AssetDialog from './AssetDialog.vue'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ resourceId: string; inline?: boolean }>()
const open = defineModel<boolean>({ required: true })
const platform = usePlatformStore()
const credential = ref('')
const updating = computed(() => platform.connectorAccess(props.resourceId).hasCredential)
const connection = computed(() => platform.portalConnectors.find(item => item.id === platform.resolveConnectorId(props.resourceId)))
watch([open, () => props.resourceId, () => platform.currentUser.id], () => { credential.value = '' })
function save() {
  if (!platform.saveMyConnectorCredential(props.resourceId, credential.value)) {
    ElMessage.error('绑定失败，请检查最新实例授权与凭据方式。')
    return
  }
  credential.value = ''
  if (!props.inline) open.value = false
  ElMessage.success(connection.value?.personal ? '本人凭据已保存，请重新测试连接。' : '已绑定本人凭据，可继续配置助理。')
}
</script>

<template>
  <AssetDialog v-model="open" :inline="inline" type="连接器" :title="updating ? '更新本人凭据' : '绑定本人凭据'"
    :description="inline ? undefined : connection?.name" :close-on-click-modal="false">
    <p class="muted">仅用于 {{ platform.currentUser.name }} 的演示。请使用虚构令牌，原型只保留绑定状态。</p>
    <el-form label-position="top" @submit.prevent="save">
      <el-form-item label="本人凭据" required><el-input v-model="credential" aria-label="本人凭据" type="password" autocomplete="off" :placeholder="updating ? '已绑定，输入新演示令牌以更新' : '输入演示令牌'" /></el-form-item>
    </el-form>
    <template #footer><el-button v-if="!inline" @click="open = false">取消</el-button><el-button type="primary" :disabled="!credential.trim()" @click="save">保存本人凭据</el-button></template>
  </AssetDialog>
</template>
