<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { BookOpen, Boxes, ChevronDown, ChevronRight, CircleAlert, FileUp, GitBranch, GitFork, Plus } from 'lucide-vue-next'
import ProjectIcon from './ProjectIcon.vue'
import ProjectSourcePicker from './ProjectSourcePicker.vue'
import { useDevelopmentStore } from '@/stores/development'
import { makeId, usePlatformStore } from '@/stores/platform'
import { projectLink, samples } from '@/pluginProjects'
import './projectDialogs.css'

const dialogs = {
  create: { title: '新建插件项目', icon: Plus },
  import: { title: '导入项目', icon: FileUp },
  clone: { title: '克隆仓库', icon: GitFork },
  guide: { title: '开发指南', icon: BookOpen },
  examples: { title: '插件模板', icon: Boxes },
}
const steps = [
  ['准备项目', '新建项目、导入源码 ZIP 或克隆仓库。每个项目都有独立的根目录，在「我的项目」中打开。'],
  ['管理文件', '在项目文件树中新建或上传文件。可从工作空间复制文件到项目，或在对话中只读引用原件。'],
  ['编写代码', '在 Editor 布局中编辑源文件，或切换到 Agent 布局描述需求。查看代码差异，确认后应用修改。'],
  ['在工作区调试', '点击「运行并调试」，未配置默认运行入口时可在调试前选择。通过「返回开发区」继续编辑。'],
  ['创建与交付版本', '从项目顶部打开「版本管理」，填写版本号和更新说明，选择运行入口。构建成功后，系统为代码快照添加版本标签。可将该版本提交至企业，也可下载离线包交付给其他客户。'],
]
type Action = keyof typeof dialogs
const router = useRouter()
const platform = usePlatformStore()
const store = useDevelopmentStore()
const studio = store.forMember(platform.currentUser.id)
const visible = ref(false)
const action = ref<Action>('create')
const picker = ref<InstanceType<typeof ProjectSourcePicker>>()
const form = reactive({ name: '', description: '', url: '', branch: 'main' })
const sampleIndex = ref<number>()
const sample = computed(() => sampleIndex.value === undefined ? undefined : samples[sampleIndex.value])
const error = ref('')
const busy = ref(false)
const clone = computed(() => action.value === 'clone')
const creating = computed(() => action.value === 'create' || clone.value)
const name = computed(() => form.name.trim())
const nameError = computed(() => {
  if (!creating.value || !name.value) return ''
  if (studio.projects.some(item => item.name === name.value)) return '项目名称已存在，请换一个名称。'
  return ''
})
const slug = computed(() => {
  const url = form.url.trim()
  if (!/^(?:(?:https?|ssh):\/\/(?:git@)?[\w.-]+(?::\d+)?\/|git@[\w.-]+:)[^\s?#]+$/i.test(url)) return ''
  return url.replace(/\/+$/, '').split(/[/:]/).pop()?.replace(/\.git$/i, '') || ''
})
const repoError = computed(() => clone.value && form.url.trim() && !slug.value ? '请填写有效的 HTTPS 或 SSH 仓库地址。' : '')
const branchError = computed(() => clone.value && /\s|\.\.|[~^:?*\[\\]/.test(form.branch.trim()) ? '请检查分支名称中的空格或特殊字符。' : '')
const ready = computed(() => creating.value ? !!name.value && !nameError.value && (!clone.value || (!!slug.value && !branchError.value))
  : !!picker.value?.ready)
const primary = computed(() => clone.value ? '克隆并打开' : creating.value ? '创建项目' : '导入并打开')

function open(next: Action) {
  action.value = next
  error.value = ''
  sampleIndex.value = undefined
  Object.assign(form, { name: '', description: '', url: '', branch: 'main' })
  visible.value = true
}
defineExpose({ open })

function fromSample(index: number) {
  if (!clone.value) open('create')
  const item = samples[index]
  sampleIndex.value = index
  error.value = ''
  if (clone.value) form.url = 'https://git.example.com/plugins/' + item.bundle + '.git'
  const base = item.name + '副本'
  form.name = base
  for (let i = 2; studio.projects.some(p => p.name === form.name); i++) form.name = base + ' ' + i
  form.description = item.description
}
function changeUrl(value: string) {
  const auto = !name.value || form.name === slug.value.slice(0, 24) || !!sample.value
  sampleIndex.value = undefined
  form.url = value
  form.description = ''
  if (auto) form.name = slug.value.slice(0, 24)
}
async function confirm() {
  if (!ready.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const project = creating.value ? store.addProject({
      name: name.value, description: form.description.trim(), bundle: makeId('plugin'),
      type: sample.value?.type ?? 'draft', bom: sample.value?.bom ?? false,
    }, {
      repository: clone.value ? { url: form.url.trim(), branch: form.branch.trim() || 'main' } : undefined,
    }) : picker.value?.openProject()
    if (!project) return
    visible.value = false
    await router.push(projectLink(project.id))
  } catch (e) { error.value = (e as Error).message }
  finally { busy.value = false }
}
</script>

<template>
  <el-dialog v-model="visible" :title="dialogs[action].title" class="project-dialog" width="min(520px,94vw)"
    align-center append-to-body destroy-on-close :close-on-click-modal="!creating && action !== 'import'">
    <template #header="{ titleId }">
      <h2 :id="titleId" class="dialog-title"><component :is="dialogs[action].icon" :size="19" />{{ dialogs[action].title }}</h2>
    </template>
    <form v-if="creating" class="project-form" @submit.prevent="confirm" @input="error = ''">
      <template v-if="clone">
        <div>
          <div class="field-title">
            仓库地址
            <el-dropdown class="sample-select" trigger="click" placement="bottom-end" @command="fromSample">
              <button class="text-link" type="button">选择仓库<ChevronDown :size="13" /></button>
              <template #dropdown><el-dropdown-menu>
                <el-dropdown-item v-for="(item, i) in samples" :key="item.bundle" :command="i">
                  <GitFork :size="14" />{{ item.name }}
                </el-dropdown-item>
              </el-dropdown-menu></template>
            </el-dropdown>
          </div>
          <el-input :model-value="form.url" aria-label="仓库地址" placeholder="粘贴 HTTPS 或 SSH 地址" clearable autofocus @update:model-value="changeUrl" />
          <p v-if="repoError" role="alert" class="form-error"><CircleAlert :size="15" />{{ repoError }}</p>
        </div>
        <label>
          <span class="field-title">分支</span>
          <el-input v-model="form.branch" aria-label="分支" placeholder="main" :prefix-icon="GitBranch" />
          <span v-if="branchError" role="alert" class="form-error"><CircleAlert :size="15" />{{ branchError }}</span>
        </label>
      </template>
      <div v-else-if="sample" class="based-on">
        <ProjectIcon :type="sample.type" /><div>基于「{{ sample.name }}」创建独立副本</div>
        <button type="button" class="text-link" @click="open('examples')">更换模板</button>
      </div>
      <label>
        <span class="field-title">项目名称</span>
        <el-input v-model="form.name" aria-label="项目名称" placeholder="输入项目名称" :maxlength="24" show-word-limit :autofocus="!clone" />
        <span v-if="nameError" class="form-error" role="alert"><CircleAlert :size="15" />{{ nameError }}</span>
      </label>
      <label v-if="!clone">
        <span class="field-title">项目描述 <span class="optional">选填</span></span>
        <el-input v-model="form.description" aria-label="项目描述" type="textarea" :rows="3" :maxlength="240" resize="none" placeholder="简要描述项目用途" />
      </label>
      <div v-if="clone" class="note">将使用本地模板创建项目，记录仓库地址和分支，不拉取远程代码。</div>
      <p v-else class="hint">将在个人项目空间中自动创建项目目录。</p>
    </form>
    <ProjectSourcePicker v-else-if="action === 'import'" ref="picker" @change="error = ''" />
    <div v-else-if="action === 'examples'" class="examples">
      <p>选择模板创建独立副本，可自由修改和调试。</p>
      <button v-for="(item, i) in samples" :key="item.bundle" type="button" @click="fromSample(i)">
        <ProjectIcon :type="item.type" />
        <span><b>{{ item.name }}</b><small>{{ item.description }}</small></span>
        <ChevronRight :size="15" />
      </button>
    </div>
    <template v-else-if="action === 'guide'">
      <ol class="steps">
        <li v-for="([title, text], i) in steps" :key="title">
          <span>{{ i + 1 }}</span><div><b>{{ title }}</b><p>{{ text }}</p></div>
        </li>
      </ol>
      <div class="note">调试时不执行上传的代码。刷新页面会重置项目，请先导出需要保留的源码。</div>
    </template>
    <p v-if="error" class="form-error" role="alert"><CircleAlert :size="15" />{{ error }}</p>
    <template v-if="creating || action === 'import' || action === 'guide'" #footer>
      <template v-if="action === 'guide'">
        <el-button @click="open('examples')">浏览模板</el-button>
        <el-button type="primary" @click="open('create')">新建项目</el-button>
      </template>
      <template v-else>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="busy" :disabled="!ready" @click="confirm">{{ primary }}</el-button>
      </template>
    </template>
  </el-dialog>
</template>

<style scoped>
.project-form { display:grid; grid-template-columns:minmax(0,1fr); gap:18px; }
.project-form label { display:block; }
.form-error { margin-top:7px; }
.text-link { display:inline-flex; white-space:nowrap; align-items:center; font-size:12px; background:none; border:none; color:var(--accent); padding:0; gap:3px; }
.sample-select, .based-on button { margin-left:auto; }
.based-on { display:flex; gap:10px; align-items:center; }
.based-on .project-icon { width:32px; height:32px; }
.note { border-radius:8px; padding:10px 12px; background:var(--surface-muted); color:var(--muted); font-size:12px; }
.examples p { margin:0 0 10px; color:var(--muted); }
.examples button { display:flex; align-items:center; text-align:left; width:100%; gap:12px; padding:14px 4px; border:0; border-bottom:1px solid var(--line); background:var(--surface); color:var(--muted); }
.examples button:last-child { border-bottom:0; }
.examples button:hover { background:var(--surface-subtle); }
.examples button:hover b { color:var(--accent); }
.examples button > span:nth-child(2) { min-width:0; flex:1; }
.examples small { display:block; color:var(--muted); font-size:12px; margin-top:2px; }
b { color:var(--text); font-weight:600; font-size:14px; }
.steps { list-style:none; padding:0; display:grid; gap:18px; margin:0 0 18px; }
.steps li { display:flex; gap:12px; }
.steps li > span { flex:none; display:grid; place-items:center; width:24px; height:24px; background:var(--soft); color:var(--accent); border-radius:50%; font-weight:600; }
.steps p { margin:3px 0 0; color:var(--muted); }
@media (max-width:440px) {
  .examples button { gap:9px; }
}
</style>
