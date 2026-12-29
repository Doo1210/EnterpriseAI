<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { RotateCcw } from 'lucide-vue-next'
import PageHeader from '@/components/PageHeader.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import AppearanceImageField from '@/components/AppearanceImageField.vue'
import AppearancePreview from '@/components/AppearancePreview.vue'
import { themeVars } from '@/themeColors'
import SettingsThemePicker from '@/components/SettingsThemePicker.vue'
import { defaultAppearance, platformNameLimit, sameAppearance, validAppearance, type OrganizationAppearance } from '@/organizationAppearance'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'

const organization = useOrganizationAdminStore()
const draft = ref<OrganizationAppearance>({ ...organization.appearance })
const screens = [
  { value: 'login', label: '登录页' },
  { value: 'portal', label: '工作门户' },
  { value: 'admin', label: '管理后台' },
] as const
const screen = ref<typeof screens[number]['value']>('login')
const compactPreview = ref(false)
const loadingLogo = ref(false)
const loadingCompactLogo = ref(false)
const loadingBackground = ref(false)
const busy = computed(() => loadingLogo.value || loadingCompactLogo.value || loadingBackground.value)
const previewStyle = computed(() => themeVars(draft.value.theme))
const invalidColor = ref(false)
const changed = computed(() => invalidColor.value || !sameAppearance(draft.value, organization.appearance))
const canSave = computed(() => changed.value && !busy.value && !invalidColor.value && validAppearance(draft.value))
const revision = ref(0)

function previewCompactLogo() {
  if (screen.value === 'login') screen.value = 'portal'
  compactPreview.value = true
}

function reset(values: Readonly<OrganizationAppearance>) {
  draft.value = { ...values }
  invalidColor.value = false
  revision.value++
}
async function save() {
  if (!canSave.value) return
  try {
    await ElMessageBox.confirm('保存后，外观设置将对所有成员生效。', '保存外观设置？', {
      confirmButtonText: '确认保存', cancelButtonText: '取消',
    })
  } catch { return }
  if (!organization.applyAppearance(draft.value)) {
    ElMessage.warning('外观设置未保存，请核对管理权限和设置内容')
    return
  }
  reset(organization.appearance)
  ElMessage.success({ message: '外观设置已保存，对所有成员生效。', grouping: true })
}
</script>

<template>
  <section v-if="organization.isAdmin" class="page-surface page-with-control-inset appearance" aria-label="外观设置">
    <PageHeader title="外观设置">
      <template #actions>
        <el-button v-if="changed" :disabled="busy" @click="reset(organization.appearance)">取消</el-button>
        <el-button type="primary" :disabled="!canSave" @click="save">保存设置</el-button>
      </template>
    </PageHeader>
    <div class="page-body">
      <div class="layout">
        <div class="editor">
          <div class="fields" :key="revision">
            <div class="name-field">
              <label for="platform-name">平台名称</label>
              <small>显示在浏览器标签页和「关于」中</small>
              <el-input id="platform-name" v-model="draft.name" :maxlength="platformNameLimit" show-word-limit
                placeholder="请输入平台名称" :aria-invalid="!draft.name.trim()" @blur="draft.name = draft.name.trim()" />
              <div v-if="!draft.name.trim()" role="alert">请输入平台名称</div>
            </div>
            <div class="logo-fields" role="group" aria-label="Logo 图片">
              <AppearanceImageField v-model="draft.logo" v-model:busy="loadingLogo" kind="logo"
                @update:model-value="compactPreview = false" />
              <AppearanceImageField v-model="draft.compactLogo" v-model:busy="loadingCompactLogo" kind="compactLogo"
                @update:model-value="previewCompactLogo" />
            </div>
            <SettingsThemePicker v-model="draft.theme" v-model:invalid="invalidColor" :applied="organization.appearance.theme" />
            <AppearanceImageField v-model="draft.loginBackground" v-model:busy="loadingBackground" kind="loginBackground"
              @update:model-value="screen = 'login'" />
          </div>
          <el-button link :icon="RotateCcw" :disabled="busy || (!invalidColor && sameAppearance(draft, defaultAppearance))"
            @click="reset(defaultAppearance)">恢复全部默认设置</el-button>
        </div>
        <section class="preview-pane" aria-label="效果预览">
          <div class="preview-heading">
            <div class="preview-options">
              <h2>效果预览</h2>
              <el-checkbox v-if="screen !== 'login'" v-model="compactPreview">收起侧边栏</el-checkbox>
            </div>
            <FilterTabs v-model="screen" label="预览页面" :options="screens" />
          </div>
          <AppearancePreview :style="previewStyle" :appearance="draft" :screen="screen" :compact="compactPreview" />
        </section>
      </div>
    </div>
  </section>
</template>

<style scoped>
.appearance { overflow: visible; }
.appearance :deep(.page-controls) { position: sticky; top: 0; z-index: 3; }
.layout {
  display: grid; align-items: start; grid-template-columns: minmax(310px, 36%) minmax(0, 1fr);
  gap: clamp(32px, 5cqi, 76px); max-width: 1330px; padding-bottom: 16px;
}
.editor { min-width: 0; container-type: inline-size; }
.fields { display: grid; gap: 25px; }
.logo-fields { display: grid; gap: 20px; }
.name-field label, h2 { display: block; font-size: 15px; font-weight: 600; margin: 0; line-height: 22px; }
.name-field label { display: inline-block; margin: 0 10px 10px 0; }
.name-field small { color: var(--muted); font-size: 12px; }
.name-field :deep(.el-input__wrapper) { min-height: 38px; }
.name-field [role="alert"] { color: var(--palette-red); font-size: 13px; margin-top: 6px; }
.editor > .el-button { margin: 24px 0 0; padding: 0; font-size: 13px; }
.preview-pane { min-width: 0; position: sticky; top: 64px; }
.preview-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin: -5px 0 15px; }
.preview-options { display: flex; align-items: center; gap: 16px; }
.preview-options :deep(.el-checkbox__label) { font-size: 13px; }
@container (max-width: 790px) {
  .layout { grid-template-columns: minmax(0, 1fr); gap: 28px; max-width: 600px; }
  .editor { max-width: 470px; }
  .preview-pane { position: static; }
  .fields { gap: 20px; }
}
@container (max-width: 510px) {
  .preview-heading :deep(.page-segment) { padding-inline: 6px; font-size: 12px; }
}
</style>
