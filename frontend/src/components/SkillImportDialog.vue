<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { FileArchive } from 'lucide-vue-next'
import { readSkillPackage, type ImportedSkill } from '@/skillPackage'
import { usePlatformStore } from '@/stores/platform'
import AssetDialog from './AssetDialog.vue'

const open = defineModel<boolean>({ required: true })
const props = withDefaults(defineProps<{ via?: 'portal' | 'admin' }>(), { via: 'portal' })
const emit = defineEmits<{ imported: [] }>()
const platform = usePlatformStore()
const candidate = ref<ImportedSkill>()
const fileName = ref('')
const error = ref('')
const reading = ref(false)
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
  if (!open.value || !candidate.value || reading.value) return
  try {
    const item = platform.importPersonalSkill(candidate.value, props.via)
    open.value = false
    emit('imported')
    ElMessage.success(`已导入「${item.name}」`)
  } catch (cause) {
    error.value = (cause as Error).message
  }
}
</script>

<template>
  <AssetDialog v-model="open" type="技能" title="导入技能">
    <div class="skill-import-file">
      <FileArchive :size="21" aria-hidden="true" />
      <div>
        <strong>ZIP 技能包</strong>
        <p>单个技能包，须含 SKILL.md。压缩前后均限 1 MB。</p>
        <input id="skill-package-input" type="file" accept=".zip,application/zip" @change="chooseFile" />
        <label for="skill-package-input">{{ fileName ? '重新选择' : '选择文件' }}</label>
        <span v-if="fileName" class="skill-import-status" role="status">{{ reading ? '正在检查 · ' : '' }}{{ fileName }}</span>
      </div>
    </div>
    <template v-if="candidate">
      <dl class="asset-dialog-facts">
        <div v-for="fact in facts" :key="fact.label"><dt>{{ fact.label }}</dt><dd>{{ fact.value }}</dd></div>
      </dl>
      <p class="asset-dialog-description">{{ candidate.description }}</p>
    </template>
    <el-alert v-if="error" type="error" :title="error" :closable="false" show-icon />
    <template #footer>
      <el-button @click="open = false">取消</el-button>
      <el-button type="primary" :disabled="!candidate || reading" @click="confirmImport">确认导入</el-button>
    </template>
  </AssetDialog>
</template>

<style scoped>
.skill-import-file { display: flex; align-items: flex-start; gap: 12px; padding: 14px; border: 1px solid var(--line); border-radius: var(--radius-surface); }
.skill-import-file > svg { flex: none; color: var(--muted); }
.skill-import-file > div { min-width: 0; }
.skill-import-file label { display: inline-block; margin-right: 10px; padding: 6px 12px; border: 1px solid var(--line); border-radius: 7px; cursor: pointer; }
.skill-import-file label:hover { color: var(--text); background: var(--surface-hover); }
.skill-import-file input:focus-visible + label { outline: 2px solid var(--accent); }
.skill-import-file p, .skill-import-status { margin: 4px 0 8px; color: var(--text-secondary); font-size: 13px; }
.skill-import-status { overflow-wrap: anywhere; }
.skill-import-file input { position: absolute; width: 1px; height: 1px; opacity: 0; }
</style>
