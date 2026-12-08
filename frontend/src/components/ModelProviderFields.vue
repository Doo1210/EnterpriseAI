<script setup lang="ts">
import { computed, ref } from 'vue'
import { modelProtocols, modelProviders, type ModelProtocol, type ModelProvider, type ModelProviderSelection } from '@/modelConfiguration'
import FilterTabs from './FilterTabs.vue'

const provider = defineModel<ModelProviderSelection>('provider', { required: true })
const protocol = defineModel<ModelProtocol>('protocol', { required: true })
const endpoint = defineModel<string>('endpoint', { required: true })
const modes = [{ value: 'provider', label: '第三方模型供应商' }, { value: 'custom', label: '自定义模型 API' }] as const
type AccessMode = typeof modes[number]['value']
type ConnectionFields = { provider: ModelProviderSelection; protocol: ModelProtocol; endpoint: string }
const drafts = ref<Partial<Record<AccessMode, ConnectionFields>>>({})
const mode = computed<AccessMode>(() => provider.value === 'openai-compatible' ? 'custom' : 'provider')
const providerOptions = Object.entries(modelProviders).filter(([id]) => id !== 'openai-compatible')

function selectMode(value: AccessMode) {
  if (value === mode.value) return
  drafts.value[mode.value] = { provider: provider.value, protocol: protocol.value, endpoint: endpoint.value }
  const draft = drafts.value[value]
  provider.value = draft?.provider ?? (value === 'custom' ? 'openai-compatible' : '')
  protocol.value = draft?.protocol ?? 'openai-chat'
  endpoint.value = draft?.endpoint ?? ''
}

function selectProvider(value: ModelProvider) {
  const preset = modelProviders[value]
  endpoint.value = preset.endpoint
  protocol.value = preset.protocol
  provider.value = value
}
</script>

<template>
  <FilterTabs class="model-access-tabs" label="模型接入方式" :options="modes" :model-value="mode" @update:model-value="selectMode" />
  <slot name="before-fields" />
  <el-form-item v-if="mode === 'provider'" label="提供商" required>
    <el-select :model-value="provider" aria-label="提供商" filterable placeholder="选择提供商" @update:model-value="selectProvider">
      <el-option v-for="[id, preset] in providerOptions" :key="id" :label="preset.label" :value="id" />
    </el-select>
  </el-form-item>
  <el-form-item v-else label="API 协议" required>
    <el-select v-model="protocol" aria-label="API 协议">
      <el-option v-for="(label, id) in modelProtocols" :key="id" :label="label" :value="id" />
    </el-select>
  </el-form-item>
  <el-form-item label="API 地址" required>
    <el-input v-model="endpoint" aria-label="API 地址" :readonly="mode === 'provider' && !provider"
      :placeholder="mode === 'provider' && !provider ? '选择提供商后自动填写' : 'API 基础地址，例如 https://models.example.com/v1'" />
  </el-form-item>
</template>

<style scoped>
.model-access-tabs { display: flex; width: 100%; margin-bottom: 18px; }
.model-access-tabs :deep(.page-segment) { flex: 1 1 0; justify-content: center; padding-inline: 4px; }
@media (max-width: 480px) {
  .model-access-tabs :deep(.page-segment) { font-size: 12px; }
}
</style>
