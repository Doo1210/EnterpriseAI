<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { TriangleAlert } from 'lucide-vue-next'
import WorkspaceDialog from './WorkspaceDialog.vue'

export interface DeleteTarget { id: string; name: string; loginName?: string }

const props = defineProps<{
  enterprise?: boolean
  kind: '助理' | '共享空间' | '知识库' | '用户'
  remove: (id: string, confirmedName: string) => boolean
}>()
const target = defineModel<DeleteTarget>()
const inputId = useId()
const fieldName = computed(() => props.kind === '用户' ? '用户姓名' : props.kind + '名称')
const typedName = ref('')
const blurred = ref(false)
const matches = computed(() => !!typedName.value && typedName.value === target.value?.name)
const mismatch = computed(() => !!typedName.value && !matches.value
  && (blurred.value || !target.value?.name.startsWith(typedName.value)))
watch(target, () => {
  typedName.value = ''
  blurred.value = false
})

function confirm() {
  if (!target.value || !matches.value) return
  const deleted = props.remove(target.value.id, typedName.value)
  target.value = undefined
  if (deleted) ElMessage.success(`已删除${props.kind}`)
  else ElMessage.error(`无法删除${props.kind}，请重新核对${props.kind === '用户' ? '姓名' : '名称'}和操作权限。`)
}
</script>

<template>
  <WorkspaceDialog v-if="target" :model-value="true" :title="'删除' + kind" :close-on-click-modal="false"
    @update:model-value="target = undefined">
    <div class="delete-check">
      <p class="impact">
        <TriangleAlert :size="17" aria-hidden="true" />
        <span v-if="kind === '用户'">删除后，该用户将无法登录，所有访问权限失效。其个人资源、云盘文件、自动化任务和历史记录将一并删除，无法恢复。其他成员将无法继续使用该用户共享的原件。</span>
        <span v-else-if="enterprise && kind === '助理'">助理将从目录移除，历史会话仍可查阅。</span>
        <span v-else-if="enterprise && kind === '知识库'">库内资料将一并删除，已有引用将无法继续使用该知识库。</span>
        <span v-else-if="kind === '助理'">删除后，所有成员都将无法继续使用此助理，关联授权将失效。历史会话仍可查阅。</span>
        <span v-else-if="kind === '知识库'">库内资料将一并删除，所有成员的授权将失效，引用此知识库的助理将无法继续使用它。</span>
        <span v-else>空间中的文件和文件夹将一并删除，所有成员将失去访问权限。</span>
      </p>
      <label :for="inputId">请输入以下{{ fieldName }}以确认删除</label>
      <div class="target-identity">
        <strong class="target-name">{{ target.name }}</strong>
        <span v-if="kind === '用户'" class="target-login">用户名 {{ target.loginName }}</span>
      </div>
      <el-input :id="inputId" v-model="typedName" :aria-label="fieldName" :placeholder="'输入完整的' + fieldName"
        autocomplete="off" autocapitalize="off" :spellcheck="false" :aria-invalid="mismatch"
        :aria-describedby="inputId + '-hint'" @input="blurred = false" @blur="blurred = true" />
      <p :id="inputId + '-hint'" class="hint" :class="{ mismatch }" aria-live="polite">
        <template v-if="kind === '用户'">{{ mismatch ? '姓名不一致，请重新输入。' : '请填写完整姓名，包括姓名中的空格和标点。' }}</template>
        <template v-else>{{ mismatch ? '名称不一致，请核对大小写、空格和标点。' : '名称须完全一致，包括大小写、空格和标点。' }}</template>
      </p>
    </div>
    <template #footer>
      <el-button @click="target = undefined">取消</el-button>
      <el-button type="danger" :disabled="!matches" @click="confirm">{{ kind === '用户' ? '确认删除' : kind === '共享空间' ? '删除空间' : '删除' + kind }}</el-button>
    </template>
  </WorkspaceDialog>
</template>

<style scoped>
.delete-check { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; font-size: 14px; line-height: 1.55; }
.delete-check p { margin: 0; }
.delete-check .impact { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 6px; padding: 10px 12px;
  color: var(--el-color-danger-dark-2); background: var(--el-color-danger-light-9); border-radius: 8px; font-size: 13px; }
.impact svg { flex: none; margin-top: 2px; }
.target-identity { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 10px; }
.target-login { color: var(--muted); font-size: 13px; overflow-wrap: anywhere; }
.target-name { white-space: break-spaces; overflow-wrap: anywhere; user-select: text; font-size: 16px; }
.delete-check :deep(.el-input__wrapper.is-focus .el-input__inner:focus-visible) { outline: none; }
.delete-check :deep(.el-input__wrapper:has(input[aria-invalid="true"])) { box-shadow: 0 0 0 1px var(--el-color-danger) inset; }
.hint { color: var(--muted); font-size: 12px; }
.hint.mismatch { color: var(--el-color-danger-dark-2); }
</style>
