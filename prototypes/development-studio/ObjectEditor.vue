<script setup>
import { computed, ref, watch } from 'vue'
import { CircleStop, FileCheck2, FileText, GitFork, UserRoundCheck } from 'lucide-vue-next'

const props = defineProps({ item: { type: Object, required: true } })

const contexts = {
  工作台: ['工艺卡详情', '当前工艺卡编号', '打开助理会话，带入当前工艺卡。'],
  资源扩展: ['资源详情', '选中的资源标识', '将所选资源交给助理处理。'],
  会话扩展: ['会话侧栏', '当前会话选中的对象标识', '在当前会话中对所选对象执行操作。'],
  连接器: ['业务系统', '目标记录标识', '向业务系统请求对应记录。'],
}
const context = computed(() => contexts[props.item.type] ?? contexts.工作台)
const isSkill = computed(() => props.item.kind === 'skill')

const limitText = ref('')
const limitLabel = computed(() => props.item.limit == null ? '—' : Number(props.item.limit).toFixed(2))
function restoreLimit() {
  if (props.item.limit != null) limitText.value = limitLabel.value
}
watch(() => [props.item.id, props.item.limit], ([id], previous) => {
  if (props.item.kind === 'flow' && (previous?.[0] !== id || Number(limitText.value) !== props.item.limit)) {
    restoreLimit()
  }
}, { immediate: true })
function changeLimit(event) {
  const field = event.target
  limitText.value = field.value
  props.item.limit = !field.validity.stepMismatch && Number.isFinite(field.valueAsNumber)
    ? field.valueAsNumber : null
}
function useExample() {
  props.item.limit = 0.2
  restoreLimit()
}
</script>

<template>
  <div class="object-editor">
    <div v-if="item.kind === 'flow'" class="oe-stack">
      <div class="oe-limit">
        <label class="oe-number">
          复核阈值
          <span class="oe-measure">
            <input :value="limitText" type="number" required min="0" max="1000" step="0.01" inputmode="decimal"
              aria-label="复核阈值（mm）" @input="changeLimit" @blur="restoreLimit" />
            <span>mm</span>
          </span>
        </label>
        <button type="button" class="oe-example" :disabled="item.limit === 0.2" @click="useExample">
          采用 0.20 mm
        </button>
      </div>
      <figure class="oe-chart">
        <figcaption><GitFork :size="16" />校核工具返回的偏差绝对值</figcaption>
        <ul>
          <li class="oe-manual">
            <span>大于 {{ limitLabel }} mm</span>
            <strong><UserRoundCheck :size="16" />人工复核</strong>
          </li>
          <li class="oe-approve">
            <span>小于或等于 {{ limitLabel }} mm</span>
            <strong><FileCheck2 :size="16" />提交审批</strong>
          </li>
          <li class="oe-stop">
            <span>缺少偏差值</span>
            <strong><CircleStop :size="16" />中止并退回补录</strong>
          </li>
        </ul>
      </figure>
    </div>

    <div v-else-if="item.kind === 'plugin'" class="oe-stack">
      <div class="oe-columns">
        <label class="oe-field">操作名称
          <input v-model="item.text" placeholder="输入界面上显示的名称" />
        </label>
        <label class="oe-field">输入字段
          <input v-model="item.key" class="oe-code" spellcheck="false" placeholder="cardId" />
        </label>
      </div>
      <dl class="oe-contract">
        <div><dt>触发位置</dt><dd>{{ context[0] }} · {{ item.text || '未命名动作' }}</dd></div>
        <div><dt>传入内容</dt><dd>{{ context[1] }} → <code>{{ item.key || '未填写' }}</code></dd></div>
        <div><dt>执行结果</dt><dd>{{ context[2] }}</dd></div>
      </dl>
    </div>

    <div v-else-if="item.kind === 'tool'" class="oe-stack">
      <label class="oe-field">工具说明
        <textarea v-model="item.text" rows="2" placeholder="说明工具的用途与调用条件" />
      </label>
      <label class="oe-field">偏差输出字段
        <input v-model="item.key" class="oe-code" spellcheck="false" placeholder="输入返回给工作流的字段名" />
      </label>
      <div class="oe-formula">
        <div><code>{{ item.key || '输出字段' }}</code> = | 实测值 − 目标值 | <small>mm</small></div>
        <p>送审工作流读取 <code>deviationMm</code>，缺值时中止。</p>
      </div>
    </div>

    <div v-else class="oe-stack">
      <label class="oe-field">
        <span v-if="isSkill" class="oe-filename"><FileText :size="15" />SKILL.md</span>
        <span v-else>人格</span>
        <textarea v-model="item.text" rows="6" :class="{ 'oe-code': isSkill }"
          :aria-label="isSkill ? '技能指令' : '人格'" :maxlength="isSkill ? undefined : 20000"
          :placeholder="isSkill ? '填写技能的适用条件和操作步骤' : '描述助理的职责、处理原则和回复方式'" />
      </label>
      <dl class="oe-contract">
        <div><dt>输入</dt><dd>{{ isSkill ? '工艺卡上的实测值与目标值' : '工作台传入的工艺卡与用户要求' }}</dd></div>
        <div><dt>输出</dt><dd>{{ isSkill ? '指导助理提取参数并调用校核工具。' : '依据技能完成校核，将偏差交给送审工作流。' }}</dd></div>
      </dl>
    </div>
  </div>
</template>

<style scoped>
.object-editor {
  container-type: inline-size;
  min-width: 0;
  color: var(--text, #192330);
  font-size: 13px;
  line-height: 1.55;
  --oe-line: var(--line, #e3e7ef);
  --oe-muted: var(--muted, #667085);
  --oe-blue: #315ce7;
}
.oe-stack, .oe-field, .oe-columns { display: grid; min-width: 0; }
.oe-stack { gap: 18px; grid-template-columns: minmax(0, 1fr); }
.oe-columns { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.oe-field { gap: 7px; font-weight: 550; }
.oe-filename, .oe-limit, .oe-number, .oe-measure, .oe-chart figcaption, .oe-chart strong {
  display: flex;
  align-items: center;
  gap: 8px;
}
.oe-filename svg, .oe-chart figcaption svg { color: var(--oe-blue); }
.oe-field input, .oe-field textarea, .oe-measure {
  box-sizing: border-box;
  background: #fff;
  border: 1px solid #d6dce6;
  border-radius: 7px;
  padding: 8px 11px;
  min-width: 0;
  width: 100%;
  color: inherit;
  font-family: inherit;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.65;
  outline: none;
}
.oe-field textarea { resize: vertical; min-height: 64px; }
.oe-field input:focus, .oe-field textarea:focus, .oe-measure:focus-within {
  border-color: var(--oe-blue);
  box-shadow: 0 0 0 3px #315ce714;
}
.oe-field .oe-code, .oe-contract code, .oe-formula code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
}
.oe-contract { display: grid; gap: 8px; margin: 0; }
.oe-contract > div { display: flex; gap: 18px; }
.oe-contract dt { color: var(--oe-muted); flex: none; }
.oe-contract dd { margin: 0; overflow-wrap: anywhere; }
.oe-contract code, .oe-formula code { color: var(--oe-blue); }
.oe-formula { padding: 12px 14px; border-radius: 8px; background: #f6f8fc; overflow-wrap: anywhere; }
.oe-formula small, .oe-formula p { color: var(--oe-muted); font-size: 12px; }
.oe-formula p { margin: 5px 0 0; }
.oe-limit { flex-wrap: wrap; gap: 10px 15px; }
.oe-number { gap: 12px; font-weight: 550; }
.oe-measure { width: 125px; padding: 7px 10px; color: var(--oe-muted); font-size: 13px; }
.oe-measure input { width: 100%; min-width: 0; border: 0; outline: 0; padding: 0; color: var(--text, #192330); font: inherit; font-size: 15px; font-variant-numeric: tabular-nums; }
.oe-measure:has(input:invalid) { border-color: #cc564e; }
.oe-example { padding: 5px 0; border: 0; background: transparent; color: var(--oe-blue); cursor: pointer; font: inherit; }
.oe-example:hover:enabled { text-decoration: underline; }
.oe-example:disabled { cursor: default; color: var(--oe-muted); }
.oe-chart { margin: 0; padding: 20px 12px; border: 1px solid var(--oe-line); border-radius: 10px; background: #fafbfd; }
.oe-chart figcaption { position: relative; justify-content: center; font-weight: 550; }
.oe-chart figcaption::after { content: ''; position: absolute; left: 50%; top: calc(100% + 7px); height: 16px; background: #c5cedd; width: 1px; }
.oe-chart ul { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 0; margin: 23px 0 0; list-style: none; }
.oe-chart li { position: relative; text-align: center; padding: 18px 5px 0; min-width: 0; }
.oe-chart li::before, .oe-chart li::after { content: ''; position: absolute; top: 0; }
.oe-chart li::before { border-top: 1px solid #c5cedd; left: 0; right: 0; }
.oe-chart li:first-child::before { left: 50%; }
.oe-chart li:last-child::before { right: 50%; }
.oe-chart li::after { left: 50%; height: 12px; border-left: 1px solid #c5cedd; }
.oe-chart li span { font-size: 12px; color: var(--oe-muted); font-variant-numeric: tabular-nums; }
.oe-chart strong { justify-content: center; margin-top: 8px; padding: 10px 3px; background: #fff; border: 1px solid var(--oe-line); border-radius: 7px; font-weight: 550; }
.oe-manual svg { color: #b97412; }
.oe-approve svg { color: #178062; }
.oe-stop svg { color: #c04e48; }
@container (max-width: 445px) {
  .oe-columns { grid-template-columns: minmax(0, 1fr); }
  .oe-chart { padding: 14px 10px; }
  .oe-chart figcaption { justify-content: flex-start; }
  .oe-chart figcaption::after { display: none; }
  .oe-chart ul { grid-template-columns: minmax(0, 1fr); gap: 8px; margin: 12px 0 0 7px; }
  .oe-chart li { display: grid; grid-template-columns: minmax(0, 1fr) 122px; gap: 5px; padding: 0 0 0 16px; align-items: center; text-align: left; }
  .oe-chart li::before, .oe-chart li:first-child::before { top: -8px; bottom: 0; left: 0; right: auto; border-left: 1px solid #c5cedd; border-top: 0; }
  .oe-chart li:last-child::before { bottom: 50%; }
  .oe-chart li::after { top: 50%; left: 0; width: 10px; border-left: none; border-top: 1px solid #c5cedd; }
  .oe-chart strong { margin: 0; padding: 7px 2px; gap: 5px; }
}
</style>
