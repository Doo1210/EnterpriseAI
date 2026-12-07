<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { createImportWorkbook, readImportWorkbook, type ImportSheetRow } from '@/importWorkbook'
import { departmentImportHeaders, departmentPaths, userImportHeaders, type OrganizationImportKind, type OrganizationImportPlan } from '@/organizationImport'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'

const props = defineProps<{ kind: OrganizationImportKind; defaultDepartmentId?: string }>()
const open = defineModel<boolean>({ required: true })
const organization = useOrganizationAdminStore()
const input = ref<HTMLInputElement>()
const file = ref<File>()
const sheet = ref<ImportSheetRow[]>()
const reviewed = ref<OrganizationImportPlan>()
const busy = ref(false)
const error = ref('')
let request = 0
const title = computed(() => props.kind === 'user' ? '导入用户' : '导入部门')
const descriptor = computed(() => props.kind === 'user' ? '用户' : '部门')
const errors = computed(() => reviewed.value?.rows.filter(row => row.action === 'error').length ?? 0)
const skipped = computed(() => reviewed.value?.rows.filter(row => row.action === 'skip').length ?? 0)
const labels = { create: '新增', skip: '跳过', error: '待修正' } as const

watch([open, () => props.kind], () => {
  request++
  file.value = undefined
  sheet.value = undefined
  reviewed.value = undefined
  busy.value = false
  error.value = ''
})

function selectFile(event: Event) {
  const control = event.target as HTMLInputElement
  if (!control.files?.length) return
  file.value = control.files[0]
  control.value = ''
  sheet.value = undefined
  reviewed.value = undefined
  error.value = ''
}

function downloadTemplate() {
  const paths = departmentPaths(organization.departments)
  const defaultId = props.defaultDepartmentId || organization.visibleDepartments[0]?.id
  const path = (defaultId ? paths.get(defaultId) : '') || '企业总部'
  const rows = props.kind === 'user'
    ? [userImportHeaders, ['示例用户', 'example.member', path, '', '']]
    : [departmentImportHeaders, ['示例事业部', path], ['示例项目组', `${path}/示例事业部`]]
  const workbook = createImportWorkbook(rows)
  const url = URL.createObjectURL(new Blob([Uint8Array.from(workbook)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${descriptor.value}导入模板.xlsx`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function preview() {
  if (!file.value || busy.value) return
  const current = ++request
  error.value = ''
  busy.value = true
  try {
    const rows = await readImportWorkbook(file.value)
    if (current !== request || !open.value) return
    reviewed.value = organization.previewOrganizationImport(props.kind, rows)
    sheet.value = rows
  } catch (cause) {
    if (current !== request) return
    error.value = cause instanceof Error ? cause.message : '无法预检文件。'
  } finally {
    if (current === request) busy.value = false
  }
}

function commit() {
  if (!reviewed.value || !sheet.value || errors.value) return
  error.value = ''
  try {
    const count = organization.importOrganization(sheet.value, reviewed.value)
    if (!count) {
      reviewed.value = organization.previewOrganizationImport(props.kind, sheet.value)
      error.value = '组织数据已变化，请核对更新后的预检结果。'
      return
    }
    ElMessage.success(`已导入 ${count} 个${descriptor.value}${skipped.value ? `，跳过 ${skipped.value} 个` : ''}`)
    open.value = false
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '无法完成导入。'
  }
}
</script>

<template>
  <el-dialog v-model="open" :title="title" :close-on-click-modal="false" width="min(720px, calc(100vw - 24px))" append-to-body destroy-on-close>
    <p class="import-help">
      {{ kind === 'user' ? '填写姓名、登录名和已有部门的完整路径。导入的用户默认为普通成员。'
        : '填写部门名称和上级部门完整路径。可在同一文件中新增上下级部门。' }}
    </p>
    <div class="import-file-actions">
      <el-button @click="downloadTemplate">下载 Excel 模板</el-button>
      <el-button :disabled="busy" @click="input?.click()">{{ file ? '更换文件' : '选择文件' }}</el-button>
      <input ref="input" type="file" accept=".xlsx" aria-label="导入 Excel 文件" hidden @change="selectFile" />
      <span class="import-file-name">{{ file?.name ?? '单个 .xlsx 文件，最多 2 MB' }}</span>
    </div>
    <p v-if="error" class="import-error" role="alert">{{ error }}</p>
    <template v-if="reviewed">
      <p class="import-summary" role="status">预检结果 · 新增 {{ reviewed.entries.length }} · 跳过 {{ skipped }} · 待修正 {{ errors }}</p>
      <div class="import-records" tabindex="0" aria-label="导入预检明细">
        <table>
          <thead><tr><th scope="col">行号</th><th scope="col">{{ kind === 'user' ? '用户' : '部门' }}</th><th scope="col">{{ kind === 'user' ? '部门路径' : '上级部门路径' }}</th><th scope="col">预检结果</th></tr></thead>
          <tbody>
            <tr v-for="row in reviewed.rows" :key="row.number">
              <td>{{ row.number }}</td><td>{{ row.name || '—' }}</td><td>{{ row.department || '—' }}</td>
              <td :class="{ 'import-error': row.action === 'error' }">{{ labels[row.action] }}<small v-if="row.message">{{ row.message }}</small></td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <template #footer>
      <el-button @click="open = false">取消</el-button>
      <el-button v-if="reviewed" type="primary" :disabled="!!errors || !reviewed.entries.length" @click="commit">确认导入</el-button>
      <el-button v-else type="primary" :disabled="!file" :loading="busy" @click="preview">预检</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.import-help { margin: 0 0 14px; line-height: 1.6; color: var(--muted); }
.import-file-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.import-file-actions .el-button { margin-left: 0; }
.import-file-name { min-width: 0; color: var(--muted); overflow-wrap: anywhere; }
.import-summary { margin: 16px 0 8px; font-weight: 600; }
.import-error { color: var(--el-color-danger); }
.import-records { max-height: min(38dvh, 360px); overflow: auto; border: 1px solid var(--line); border-radius: 8px; }
.import-records table { width: 100%; border-collapse: collapse; table-layout: fixed; text-align: left; }
.import-records th, .import-records td { padding: 8px; overflow-wrap: anywhere; vertical-align: top; }
.import-records th { position: sticky; top: 0; background: var(--admin-panel-tint); }
.import-records th:first-child { width: 3.8em; }
.import-records tbody tr + tr { border-top: 1px solid var(--line); }
.import-records small { display: block; margin-top: 3px; }
@media (max-width: 480px) {
  .import-records th, .import-records td { padding: 6px; }
  .import-records th:first-child { width: 2.8em; }
}
</style>
