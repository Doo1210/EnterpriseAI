<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { FileArchive } from 'lucide-vue-next'
import { readSkillPackage, type ImportedSkill } from '@/skillPackage'
import { usePlatformStore } from '@/stores/platform'
import AssetDialog from './AssetDialog.vue'

const open = defineModel<boolean>({ required: true })
const props = withDefaults(defineProps<{ via?: 'portal' | 'admin'; initialScope?: 'personal' | 'organization' }>(), { via: 'portal' })
const emit = defineEmits<{ imported: [scope: 'personal' | 'organization'] }>()
const platform = usePlatformStore()
const candidate = ref<ImportedSkill>()
const fileName = ref('')
const error = ref('')
const reading = ref(false)
const scope = ref<'personal' | 'organization'>('personal')
const editorId = ref('')
let selection = 0

const facts = computed(() => candidate.value && [
  { label: '技能名称', value: candidate.value.name },
  { label: '技能标识', value: candidate.value.skillSlug },
  { label: '附带文件', value: `${candidate.value.skillFiles.length} 个` },
])

watch([open, () => platform.currentUser.id], ([, user], [, previousUser]) => {
  selection++
  candidate.value = undefined
  fileName.value = ''
  error.value = ''
  reading.value = false
  scope.value = props.via === 'admin' ? props.initialScope ?? 'personal' : 'personal'
  editorId.value = ''
  if (user !== previousUser) open.value = false
})

async function chooseFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const currentSelection = ++selection
  candidate.value = undefined
  fileName.value = file.name
  error.value = ''
  reading.value = true
  try {
    const parsed = await readSkillPackage(file)
    if (currentSelection === selection) candidate.value = parsed
  } catch (cause) {
    if (currentSelection === selection) error.value = (cause as Error).message
  } finally {
    if (currentSelection === selection) reading.value = false
  }
}

function confirmImport() {
  if (!open.value || !candidate.value || reading.value || (scope.value === 'organization' && !editorId.value)) return
  try {
    const item = platform.importPersonalSkill(candidate.value, props.via, scope.value === 'organization' ? editorId.value : undefined)
    open.value = false
    emit('imported', scope.value)
    ElMessage.success(`已导入「${item.name}」`)
  } catch (cause) {
    error.value = (cause as Error).message
  }
}
</script>

<template>
  <AssetDialog v-model="open" type="技能" title="导入技能">
    <el-form v-if="via === 'admin'" label-position="top">
      <el-form-item label="导入归属">
        <el-radio-group v-model="scope">
          <el-radio-button value="organization">企业组织</el-radio-button>
          <el-radio-button value="personal">个人成员</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item v-if="scope === 'organization'" label="初始编辑者" required>
        <el-select v-model="editorId" filterable aria-label="初始编辑者" placeholder="选择启用成员">
          <el-option v-for="user in platform.users.filter(user => user.status !== 'disabled')" :key="user.id" :value="user.id"
            :label="user.name + ' · ' + user.department" />
        </el-select>
      </el-form-item>
    </el-form>
    <div class="skill-import-file">
      <FileArchive :size="21" aria-hidden="true" />
      <div>
        <label for="skill-package-input">选择 ZIP 技能包</label>
        <p>单个技能包，须含 SKILL.md。压缩前后均限 1 MB。</p>
        <input id="skill-package-input" type="file" accept=".zip,application/zip" @change="chooseFile" />
      </div>
    </div>
    <p v-if="fileName" class="skill-import-status" role="status">{{ reading ? '正在检查' : '已选文件' }} · {{ fileName }}</p>
    <template v-if="candidate">
      <dl class="asset-dialog-facts">
        <div v-for="fact in facts" :key="fact.label"><dt>{{ fact.label }}</dt><dd>{{ fact.value }}</dd></div>
      </dl>
      <p class="asset-dialog-description">{{ candidate.description }}</p>
    </template>
    <el-alert v-if="error" type="error" :title="error" :closable="false" show-icon />
    <template #footer>
      <el-button @click="open = false">取消</el-button>
      <el-button type="primary" :disabled="!candidate || reading || (scope === 'organization' && !editorId)" @click="confirmImport">确认导入</el-button>
    </template>
  </AssetDialog>
</template>

<style scoped>
.skill-import-file { display: flex; align-items: flex-start; gap: 12px; padding: 14px; border: 1px solid var(--line); border-radius: var(--radius-surface); }
.skill-import-file > svg { flex: none; color: var(--accent); }
.skill-import-file > div { min-width: 0; }
.skill-import-file label { font-weight: 650; }
.skill-import-file p, .skill-import-status { margin: 4px 0 8px; color: var(--text-secondary); font-size: 13px; }
.skill-import-status { overflow-wrap: anywhere; }
.skill-import-file input { display: block; max-width: 100%; }
</style>
