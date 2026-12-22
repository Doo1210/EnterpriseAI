<script setup lang="ts">
import { computed } from 'vue'
import AssetDialog from './AssetDialog.vue'
import type { ConnectorView } from '@/stores/connectorAccounts'

const props = defineProps<{ view: ConnectorView }>()
const emit = defineEmits<{ dismiss: []; connect: [] }>()
const name = computed(() => props.view.connection.name)
const gap = computed(() => /^[a-z]/i.test(name.value) ? ' ' : '')
const label = computed(() => '连接' + gap.value + name.value)
const title = computed(() => props.view.provider === 'wecom' ? label.value : label.value + gap.value + '账号')
</script>

<template>
  <AssetDialog :model-value="true" type="连接器" compact :title="title" @update:model-value="emit('dismiss')">
    <p class="asset-dialog-description">
      {{ name + gap }}插件已开启。{{ view.provider === 'wecom' ? '扫码授权' : '连接你的' + gap + name + gap + '账号' }}后，就可以在对话中使用它。
    </p>
    <template #footer>
      <el-button @click="emit('dismiss')">稍后</el-button>
      <el-button type="primary" @click="emit('connect')">{{ label }}</el-button>
    </template>
  </AssetDialog>
</template>
