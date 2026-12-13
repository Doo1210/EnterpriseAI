<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { adminConnectorLabels } from '@/adminCatalogs'
import { mcpStdioFromFields } from '@/mcpConnection'
import { useOrganizationAdminStore, type AdminConnection } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const props = defineProps<{ connection?: AdminConnection }>()
const open = defineModel<boolean>({ required: true })
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const management = useResourceManagementStore()
const activeMembers = computed(() => platform.users.filter(item => item.status !== 'disabled'))
const usesStdio = computed(() => props.connection?.mcpConfig?.transport === 'stdio')
const error = ref('')
const draft = ref({
  name: '', endpoint: '', type: '业务系统' as AdminConnection['type'],
  credentialMode: 'none' as NonNullable<AdminConnection['credentialMode']>, credentialValue: '', credentialMemberId: '',
  command: '', args: '', env: '',
})

watch(open, value => {
  if (!value) {
    draft.value.credentialValue = ''
    return
  }
  const config = props.connection?.mcpConfig
  const stdio = config?.transport === 'stdio' ? config : undefined
  draft.value = {
    name: props.connection?.name ?? '', endpoint: props.connection?.endpoint ?? '',
    type: props.connection?.type ?? '业务系统',
    credentialMode: props.connection?.credentialMode ?? (props.connection ? 'environment' : 'none'),
    credentialValue: '', credentialMemberId: '', command: stdio?.command ?? '',
    args: stdio?.args.join('\n') ?? '', env: stdio?.envKeys.join('\n') ?? '',
  }
  error.value = ''
})
watch(() => draft.value.credentialMode, () => { draft.value.credentialValue = '' })
watch(() => platform.currentUser.id, () => { open.value = false })

function save() {
  if (!open.value || !admin.canManagePlatform) return
  const name = draft.value.name.trim()
  const { command, args, env, ...fields } = draft.value
  const mcpConfig = usesStdio.value ? mcpStdioFromFields(command, args, env) : undefined
  if (!management.saveConnector({ ...fields, name, mcpConfig }, props.connection?.id)) {
    error.value = usesStdio.value ? '请填写启动程序，并确认连接器名称未被使用。' : '请检查名称是否已填写且未被使用，目标地址须为完整的 HTTP 或 HTTPS 地址。'
    return
  }
  draft.value.credentialValue = ''
  open.value = false
  ElMessage.success('已保存')
}
</script>

<template>
  <el-dialog v-model="open" :title="connection?.type === 'MCP' ? '配置 MCP 服务' : '编辑连接器'" width="min(550px, 94vw)" destroy-on-close :close-on-click-modal="false">
    <el-form id="admin-connector-form" label-position="top" @submit.prevent="save">
      <el-form-item label="名称" required>
        <el-input v-model="draft.name" aria-label="名称" maxlength="60" placeholder="输入名称" />
      </el-form-item>
      <el-form-item v-if="!usesStdio" label="类型" required>
        <el-select v-model="draft.type" aria-label="类型">
          <el-option v-for="(label, type) in adminConnectorLabels" :key="type" :value="type" :label="label" />
        </el-select>
      </el-form-item>
      <template v-if="usesStdio">
        <el-form-item label="启动程序" required><el-input v-model="draft.command" aria-label="启动程序" /></el-form-item>
        <el-form-item label="参数"><el-input v-model="draft.args" aria-label="参数" type="textarea" :rows="2" placeholder="每行一个参数" /></el-form-item>
        <el-form-item label="环境变量"><el-input v-model="draft.env" aria-label="环境变量" type="textarea" :rows="2" placeholder="每行一个变量名" /></el-form-item>
      </template>
      <template v-else>
        <el-form-item label="目标地址" required>
          <el-input v-model="draft.endpoint" aria-label="目标地址" placeholder="https://service.example.com" />
        </el-form-item>
        <el-form-item label="凭据方式">
          <el-select v-model="draft.credentialMode" aria-label="凭据方式">
            <el-option label="无需凭据" value="none" /><el-option label="环境变量" value="environment" />
            <el-option label="组织凭据" value="organization" /><el-option label="成员凭据" value="member" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="draft.credentialMode === 'member'" label="成员">
          <el-select v-model="draft.credentialMemberId" aria-label="成员" filterable placeholder="选择凭据归属人">
            <el-option v-for="user in activeMembers" :key="user.id" :value="user.id" :label="user.name" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="['organization', 'member'].includes(draft.credentialMode)" label="凭据">
          <el-input v-model="draft.credentialValue" aria-label="凭据" type="password" autocomplete="off"
            :placeholder="connection ? '留空保留当前凭据' : '输入演示凭据'" />
        </el-form-item>
      </template>
      <p v-if="error" role="alert" class="resource-form-error">{{ error }}</p>
    </el-form>
    <template #footer>
      <el-button @click="open = false">取消</el-button>
      <el-button type="primary" native-type="submit" form="admin-connector-form">保存</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.resource-form-error { color: var(--el-color-danger); }
</style>
