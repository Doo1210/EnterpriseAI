<script setup lang="ts">
import FilterTabs from '@/components/FilterTabs.vue'
import PageHeader from '@/components/PageHeader.vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { adminRunKind, isAdminRunLocation, runKinds } from '@/adminRunRoutes'
import { useAdminRuntimeStore } from '@/stores/adminRuntime'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { hasMeasuredUsage, usagePeriods, type AdminUsageRecord } from '@/stores/adminUsage'

const route = useRoute()
const router = useRouter()
const runtime = useAdminRuntimeStore()
const admin = useOrganizationAdminStore()
const platform = usePlatformStore()
const value = (key: string) => typeof route.query[key] === 'string' ? String(route.query[key]) : ''
const period = computed(() => usagePeriods.find(item => item.value === value('period'))?.value ?? '7d')
const group = computed(() => value('group') === 'model' ? 'model' : 'capability')
const targets = computed(() => admin.capabilities.filter(item => adminRunKind(item.type)))
const currentKind = computed(() => runKinds.find(kind => kind === value('kind')) ?? '')
const meteringOptions = [{ id: 'measured', label: '已计量请求' }, { id: 'priced', label: '已计价' }, { id: 'unpriced', label: '已计量未计价' }] as const
const metering = computed(() => meteringOptions.find(item => item.id === value('metering'))?.id ?? '')
const meteredOnly = computed(() => group.value === 'model' || !!value('model'))
const filters = computed(() => ({
  period: period.value, department: value('department') || undefined, member: value('member') || undefined,
  target: value('target') || undefined, model: value('model') || undefined,
  metering: metering.value || (meteredOnly.value ? 'measured' : undefined),
}))
const rows = computed(() => runtime.inScope({ ...filters.value, kind: currentKind.value }))
const totals = computed(() => runtime.totals(rows.value))
const returnTo = computed(() => isAdminRunLocation(route.query.returnTo) ? route.query.returnTo : '')

const groups = computed(() => {
  const byModel = group.value === 'model'
  const buckets = new Map<string, AdminUsageRecord[]>()
  for (const item of rows.value) {
    const id = byModel ? item.modelId : item.targetId
    if (!id) continue
    const bucket = buckets.get(id) ?? []
    bucket.push(item)
    buckets.set(id, bucket)
  }
  return [...buckets].map(([id, records]) => {
    const measured = records.filter(hasMeasuredUsage)
    return {
      id, name: runtime.capabilityName(id), ...runtime.totals(records),
      input: measured.reduce((sum, item) => sum + item.inputTokens, 0),
      output: measured.reduce((sum, item) => sum + item.outputTokens, 0),
    }
  }).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
})
const amount = (value: number) => '¥' + value.toFixed(4)

function update(key: string, val: string) {
  void router.replace({ query: { ...route.query, [key]: val || undefined } })
}

function reset() {
  void router.replace({ query: { group: group.value === 'model' ? 'model' : undefined, returnTo: returnTo.value || undefined } })
}
</script>

<template>
  <section class="page page-surface page-with-control-inset list-page" aria-label="用量与费用">
    <PageHeader title="用量与费用" :parent="returnTo
      ? { label: returnTo.startsWith('/admin/workbench-runs') ? '工作台运行' : returnTo.startsWith('/admin/assistant-runs') ? '助理运行' : '运行记录', to: returnTo }
      : undefined">
      <div class="page-tabs" role="group" aria-label="用量汇总方式">
        <button class="page-tab" :aria-pressed="group === 'capability'" @click="update('group', 'capability')">按能力</button>
        <button class="page-tab" :aria-pressed="group === 'model'" @click="update('group', 'model')">按模型</button>
      </div>
      <div class="page-tab-toolbar admin-filter-grid">
        <FilterTabs :model-value="period" label="用量时间"
          :options="usagePeriods"
          @update:model-value="update('period', $event)" />
        <FilterTabs :model-value="value('department')" label="用量部门"
          :options="[{ value: '', label: '全部部门' }, ...admin.departments.map(item => ({ value: item.id, label: item.name }))]"
          @update:model-value="update('department', $event)" />
        <FilterTabs :model-value="value('model')" label="用量模型"
          :options="[{ value: '', label: '全部模型' }, ...admin.capabilities.filter(item => item.type === '模型').map(item => ({ value: item.id, label: item.name }))]"
          @update:model-value="update('model', $event)" />
        <FilterTabs :model-value="value('target')" label="用量能力"
          :options="[{ value: '', label: '全部能力' }, ...targets.map(item => ({ value: item.id, label: item.name }))]"
          @update:model-value="update('target', $event)" />
        <FilterTabs :model-value="currentKind" label="用量运行类型"
          :options="[{ value: '', label: '全部运行类型' }, { value: 'assistant', label: '助理请求' }, { value: 'workbench', label: '工作台活动' }]"
          @update:model-value="update('kind', $event)" />
        <FilterTabs v-if="value('member')" :model-value="value('member')" label="用量成员"
          :options="[{ value: '', label: '全部成员' }, ...platform.users.map(item => ({ value: item.id, label: item.name }))]"
          @update:model-value="update('member', $event)" />
        <FilterTabs :model-value="metering || (meteredOnly ? 'measured' : '')" label="用量计量状态"
          :options="[...(meteredOnly ? [] : [{ value: '', label: '全部计量状态' }]), ...meteringOptions.map(item => ({ value: item.id, label: item.label }))]"
          @update:model-value="update('metering', meteredOnly && $event === 'measured' ? '' : $event)" />
        <el-button @click="reset">重置筛选</el-button>
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <details class="admin-model-note">
        <summary>查看估算口径</summary>
        <p>模型分组按已采集的模型请求统计。按能力汇总可包含工作台访问和业务操作。访问计入工作台活动，未调用和未采集记录均不进入模型计量。示例单价为输入 ¥2／百万 Token，输出 ¥3／百万 Token。</p>
      </details>
      <dl class="admin-metrics">
        <div class="panel"><dt>已计量请求</dt><dd>{{ totals.measured }}</dd></div>
        <div class="panel"><dt>Token 用量</dt><dd>{{ totals.tokens.toLocaleString('zh-CN') }}</dd></div>
        <div class="panel"><dt>估算费用</dt><dd>{{ amount(totals.cost) }}</dd></div>
        <div class="panel"><dt>已计量未计价</dt><dd>{{ totals.unpriced }}</dd></div>
      </dl>
      <div v-if="groups.length" class="admin-table-wrap list-scroll">
        <table class="admin-data-table usage-table" aria-label="用量汇总">
          <thead><tr><th scope="col">{{ group === 'model' ? '模型' : '能力' }}</th><th scope="col">{{ group === 'model' ? '已计量请求' : '运行记录' }}</th><th scope="col">输入 Token</th><th scope="col">输出 Token</th><th scope="col">估算费用</th><th scope="col">未计价请求</th></tr></thead>
          <tbody>
            <tr v-for="item in groups" :key="item.id">
              <td>{{ item.name }}</td><td>{{ item.count }}</td><td>{{ item.input.toLocaleString('zh-CN') }}</td><td>{{ item.output.toLocaleString('zh-CN') }}</td><td class="admin-number">{{ amount(item.cost) }}</td><td>{{ item.unpriced }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <el-empty v-else description="所选范围内暂无用量"><el-button @click="reset">清除筛选</el-button></el-empty>
    </div>
  </section>
</template>

<style scoped>
.usage-table { min-width: 720px; }
</style>
