<script setup lang="ts">
import { computed } from 'vue'
import { usePlatformStore } from '@/stores/platform'
import { useSharedWorkspacesStore } from '@/stores/sharedWorkspaces'
import { automationFrequencies, weekdayOptions, automationRule, localAutomationTime } from '@/automationSchedule'
import type { AutomationDraft } from '@/stores/personalAutomations'
import { conversationDirectoryDisplay } from '@/workspaceDirectory'

const draft = defineModel<AutomationDraft>({ required: true })
defineProps<{ existingSession?: boolean; disabled?: boolean }>()
const intervalUnits: Partial<Record<AutomationDraft['frequency'], string>> = {
  minutely: '分钟',
  hourly: '小时',
  daily: '天',
  weekly: '周',
  weekdays: '周',
  monthly: '个月',
}
const platform = usePlatformStore()
const shared = useSharedWorkspacesStore()
const zones = [
  ...new Set([
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    'Asia/Shanghai',
    'Asia/Hong_Kong',
    'Asia/Tokyo',
    'Asia/Singapore',
    'UTC',
    'Europe/London',
    'America/New_York',
    'America/Los_Angeles',
    ...Intl.supportedValuesOf('timeZone'),
  ]),
]
const directories = computed(() => [
  ...[
    { space: undefined, name: undefined, folders: platform.myFolders },
    ...shared.workspaces.map((space) => ({ space: space.id, name: space.name, folders: space.folders })),
  ].flatMap((source) =>
    [undefined, ...source.folders.map((folder) => folder.id)].map((folderId) => ({
      key: JSON.stringify([source.space ?? null, folderId ?? null]),
      directory: { spaceId: source.space, folderId },
      label: conversationDirectoryDisplay(
        source.name,
        new Map(source.folders.map((folder) => [folder.id, folder])),
        folderId,
      ).path,
    })),
  ),
])
const directoryKey = computed(() =>
  JSON.stringify([draft.value.directory?.spaceId ?? null, draft.value.directory?.folderId ?? null]),
)
function change(fields: Partial<AutomationDraft>) {
  draft.value = { ...draft.value, ...fields }
}
function selectDirectory(event: Event) {
  const selected = directories.value.find((item) => item.key === (event.target as HTMLSelectElement).value)
  if (selected) change({ directory: selected.directory })
}
function toggleDay(day: number) {
  const days = draft.value.weekdays ?? []
  change({ weekdays: days.includes(day) ? days.filter((value) => value !== day) : [...days, day] })
}
function changeFrequency(event: Event) {
  const frequency = (event.target as HTMLSelectElement).value as AutomationDraft['frequency']
  change({
    frequency,
    ...(['minutely', 'hourly'].includes(frequency)
      ? { startAt: localAutomationTime(new Date(), draft.value.timeZone) }
      : {}),
    ...(frequency === 'custom' && !draft.value.customRule ? { customRule: automationRule(draft.value) } : {}),
  })
}
</script>

<template>
  <fieldset class="automation-editor-fields" :disabled="disabled">
    <label class="automation-field"
      >任务名称<input
        :value="draft.name"
        maxlength="120"
        required
        placeholder="例如：整理今日待办"
        @input="change({ name: ($event.target as HTMLInputElement).value })"
    /></label>
    <label class="automation-field"
      >任务指令<textarea
        :value="draft.instruction"
        required
        maxlength="2000"
        rows="4"
        placeholder="描述到达计划时间时需要处理的工作"
        @input="change({ instruction: ($event.target as HTMLTextAreaElement).value })"
      />
    </label>
    <div class="automation-rule-card">
      <label class="automation-rule-row"
        ><span>执行位置</span
        ><select
          :value="draft.target ?? 'new_once'"
          @change="change({ target: ($event.target as HTMLSelectElement).value as AutomationDraft['target'] })"
        >
          <option v-if="existingSession" value="session">当前关联对话</option>
          <option value="new_once">新建对话并复用</option>
          <option value="new_each">每次新建对话</option>
        </select></label
      >
      <template v-if="draft.target !== 'session'">
        <label class="automation-rule-row"
          ><span>执行助理</span
          ><select
            :value="platform.resolveAssistantId(draft.assistantId ?? 'default')"
            @change="change({ assistantId: ($event.target as HTMLSelectElement).value })"
          >
            <option
              v-if="!platform.visibleAssistants.some((item) => item.id === platform.resolveAssistantId(draft.assistantId ?? 'default'))"
              :value="platform.resolveAssistantId(draft.assistantId ?? 'default')"
            >
              原助理不可用，请重新选择
            </option>
            <option v-for="assistant in platform.visibleAssistants" :key="assistant.id" :value="assistant.id">
              {{ assistant.name }}
            </option>
          </select></label
        >
        <label class="automation-rule-row"
          ><span>工作目录</span
          ><select :value="directoryKey" @change="selectDirectory">
            <option v-if="!directories.some((item) => item.key === directoryKey)" :value="directoryKey">
              原目录不可用，请重新选择
            </option>
            <option v-for="directory in directories" :key="directory.key" :value="directory.key">
              {{ directory.label }}
            </option>
          </select></label
        >
      </template>
    </div>
    <section class="automation-repeat-section" aria-label="运行规则">
      <h3>运行规则</h3>
      <div class="automation-rule-card">
        <label class="automation-rule-row"
          ><span>重复</span
          ><select :value="draft.frequency" @change="changeFrequency">
            <option v-for="(label, value) in automationFrequencies" :key="value" :value="value">{{ label }}</option>
          </select></label
        >
        <label v-if="!['once', 'custom'].includes(draft.frequency)" class="automation-rule-row"
          ><span>间隔</span
          ><span class="automation-interval"
            ><input
              :value="draft.interval ?? 1"
              type="number"
              min="1"
              aria-label="重复间隔"
              @input="change({ interval: Number(($event.target as HTMLInputElement).value) })"
            /><span>{{ intervalUnits[draft.frequency] }}</span></span
          ></label
        >
        <div v-if="draft.frequency === 'weekly'" class="automation-rule-row">
          <span>星期</span>
          <div class="automation-weekdays" role="group" aria-label="重复星期">
            <button
              v-for="day in weekdayOptions"
              :key="day.value"
              type="button"
              :aria-label="'星期' + day.label"
              :aria-pressed="draft.weekdays?.includes(day.value)"
              @click="toggleDay(day.value)"
            >
              {{ day.label }}
            </button>
          </div>
        </div>
        <label v-if="draft.frequency === 'monthly'" class="automation-rule-row"
          ><span>日期</span
          ><input
            :value="draft.monthDay"
            type="number"
            min="1"
            max="31"
            aria-label="每月日期"
            @input="change({ monthDay: Number(($event.target as HTMLInputElement).value) })"
        /></label>
        <label v-if="draft.frequency === 'once'" class="automation-rule-row"
          ><span>日期</span
          ><input
            :value="draft.startAt.slice(0, 10)"
            type="date"
            required
            @input="change({ startAt: ($event.target as HTMLInputElement).value + 'T' + draft.startAt.slice(11) })"
        /></label>
        <label v-if="!['custom', 'minutely', 'hourly'].includes(draft.frequency)" class="automation-rule-row"
          ><span>时间</span
          ><input
            :value="draft.startAt.slice(11)"
            type="time"
            required
            @input="change({ startAt: draft.startAt.slice(0, 10) + 'T' + ($event.target as HTMLInputElement).value })"
        /></label>
        <label
          v-if="draft.frequency !== 'custom' || !draft.customRule?.trimStart().startsWith('DTSTART')"
          class="automation-rule-row"
          ><span>时区</span
          ><el-select
            :model-value="draft.timeZone"
            filterable
            allow-create
            default-first-option
            :disabled="disabled"
            aria-label="任务时区"
            @update:model-value="change({ timeZone: $event })"
          >
            <el-option v-for="zone in zones" :key="zone" :value="zone" :label="zone" /> </el-select
        ></label>
      </div>
      <p v-if="draft.frequency === 'monthly'" class="automation-field-note">当月没有所选日期时，在当月最后一天运行。</p>
      <label v-if="draft.frequency === 'custom'" class="automation-field automation-custom-rule"
        >自定义规则<textarea
          :value="draft.customRule"
          rows="3"
          required
          spellcheck="false"
          @input="change({ customRule: ($event.target as HTMLTextAreaElement).value })"
        />
      </label>
    </section>
  </fieldset>
</template>

<style>
.automation-editor-fields {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
  display: grid;
  gap: 22px;
}
.automation-field {
  display: grid;
  gap: 8px;
  min-width: 0;
  font-size: 14px;
}
.automation-field :is(input, textarea) {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--line);
  border-radius: 8px;
  color: var(--text);
  background: var(--surface);
}
.automation-field textarea {
  resize: vertical;
  line-height: 1.65;
  min-height: 90px;
}
.automation-rule-card {
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  min-width: 0;
}
.automation-rule-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 45px;
  font-size: 13px;
}
.automation-rule-row + .automation-rule-row {
  border-top: 1px solid var(--line);
}
.automation-rule-row > span:first-child {
  flex: none;
  color: var(--muted);
}
.automation-rule-row > :last-child {
  min-width: 0;
  max-width: 72%;
  overflow-wrap: anywhere;
  text-align: end;
}
.automation-rule-row :is(select, input) {
  min-width: 0;
  max-width: 72%;
  border: 0;
  padding: 6px 0 6px 6px;
  color: var(--text);
  background: transparent;
  text-align: end;
  outline-offset: 3px;
}
.automation-rule-row > .el-select {
  width: 225px;
}
.automation-rule-row .el-select__wrapper {
  background: transparent;
  box-shadow: none;
  padding-inline-end: 0;
}
.automation-repeat-section h3 {
  font-size: 14px;
  font-weight: 500;
  margin: 0 0 10px;
}
.automation-interval {
  display: flex;
  align-items: center;
  gap: 6px;
}
.automation-interval input {
  width: 62px;
}
.automation-weekdays {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 6px 0;
}
.automation-weekdays button {
  border: 0;
  width: 26px;
  height: 29px;
  border-radius: 5px;
  color: var(--muted);
  background: #f3f4f7;
}
.automation-weekdays button[aria-pressed='true'] {
  color: #3d53e5;
  background: #e9edff;
}
.automation-field-note {
  font-size: 12px;
  color: var(--muted);
  margin: 8px 0 0;
}
.automation-custom-rule {
  margin-top: 14px;
}
@media (pointer: coarse) {
  .automation-editor-fields :is(input, textarea, select),
  .automation-editor-fields .el-select__selected-item {
    font-size: 16px;
  }
}
</style>
