<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import type { ListPaging } from '@/useListPaging'

const props = defineProps<{ paging: ListPaging }>()
const unit = computed(() => props.paging.asRows ? '条' : '项')
const nav = ref<HTMLElement>()
const jumpInput = ref<HTMLInputElement>()
const target = ref<number>()
type Key = number | 'before' | 'after'
const jumpId = useId()
const jumpFrom = ref<Key>()
const coarse = window.matchMedia('(pointer: coarse)')
const touch = ref(coarse.matches)
const space = ref(0)

watch(nav, (el, _, clean) => {
  if (!el) return
  const fit = () => {
    space.value = el.clientWidth - (el.querySelector('label')?.offsetWidth ?? 76) - 10
    touch.value = coarse.matches
  }
  const observer = new ResizeObserver(fit)
  observer.observe(el)
  coarse.addEventListener('change', fit)
  fit()
  clean(() => {
    observer.disconnect()
    coarse.removeEventListener('change', fit)
  })
}, { flush: 'post' })

const fullKeys = computed<Key[]>(() => {
  const { page, pages } = props.paging
  if (pages <= 5) return Array.from({ length: pages }, (_, i) => i + 1)
  if (page <= 3) return [1, 2, 3, 4, 'after', pages]
  if (page >= pages - 2) return [1, 'before', pages - 3, pages - 2, pages - 1, pages]
  return [1, 'before', page - 1, page, page + 1, 'after', pages]
})
const keys = computed<Key[]>(() => {
  if (space.value >= (touch.value ? 34 : 27) * (fullKeys.value.length + 2)) return fullKeys.value
  const { page, pages } = props.paging
  const start = Math.max(1, Math.min(pages - 2, page - 1))
  return Array.from({ length: Math.min(3, pages) }, (_, i) => start + i)
})
const keyWidth = computed(() => Math.min(touch.value ? 44 : 32, Math.floor(space.value / (keys.value.length + 2))))
watch(keys, () => { jumpFrom.value = undefined })

function choose(key: Key) {
  const { page, go } = props.paging
  if (typeof key === 'number' && key !== page) {
    go(key)
    return
  }
  const index = keys.value.indexOf(key)
  target.value = key === 'before' ? Number(keys.value[index + 1]) - 1
    : key === 'after' ? Number(keys.value[index - 1]) + 1 : page
  jumpFrom.value = key
  void nextTick(() => {
    jumpInput.value?.focus({ preventScroll: true })
    jumpInput.value?.select()
  })
}
function closeJump() {
  jumpFrom.value = undefined
  void nextTick(() => nav.value?.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true }))
}
function jump() {
  if (jumpInput.value?.reportValidity() && target.value) {
    props.paging.go(target.value)
    closeJump()
  }
}
function blur(event: FocusEvent) {
  if (!nav.value?.contains(event.relatedTarget as Node | null)) jumpFrom.value = undefined
}
</script>

<template>
  <nav v-if="paging.showSize" ref="nav" class="list-pager" :class="{ 'list-pagination': paging.pages > 1 }"
    :style="{ '--key-width': keyWidth + 'px' }" aria-label="列表分页" @focusout="blur">
    <label class="page-size">
      {{ paging.size }} {{ unit }}/页 <ChevronDown :size="13" aria-hidden="true" />
      <select aria-label="每页显示数量" :value="paging.size" @change="paging.resize(Number(($event.target as HTMLSelectElement).value))">
        <option v-for="value in paging.sizes" :key="value" :value="value">{{ value }} {{ unit }}/页</option>
      </select>
    </label>
    <template v-if="paging.pages > 1">
      <button type="button" class="page-key" aria-label="上一页" :disabled="paging.page === 1" @click="paging.go(paging.page - 1)">
        <ChevronLeft :size="14" aria-hidden="true" />
      </button>
      <button v-for="key in keys" :key="key" type="button" class="page-key"
        :aria-expanded="typeof key === 'string' || key === paging.page ? key === jumpFrom : undefined"
        :aria-controls="key === jumpFrom ? jumpId : undefined"
        :aria-label="typeof key === 'number' ? '第 ' + key + ' 页' + (key === paging.page ? '，跳转页码' : '') : key === 'before' ? '跳至前面的页码' : '跳至后面的页码'"
        :aria-current="key === paging.page ? 'page' : undefined" @click="choose(key)">
        {{ typeof key === 'number' ? key : '•••' }}
      </button>
      <button type="button" class="page-key" aria-label="下一页" :disabled="paging.page === paging.pages" @click="paging.go(paging.page + 1)">
        <ChevronRight :size="14" aria-hidden="true" />
      </button>
    </template>
    <form v-if="jumpFrom" :id="jumpId" class="page-jump" @submit.prevent="jump" @keydown.esc.prevent="closeJump">
      <label>第 <input ref="jumpInput" v-model.number="target" required type="number" min="1" :max="paging.pages" step="1" aria-label="目标页码"> 页</label>
      <button type="submit" @mousedown.prevent>跳转</button>
    </form>
    <span class="page-announcement" role="status">第 {{ paging.page }} 页，共 {{ paging.pages }} 页</span>
  </nav>
</template>

<style scoped>
.list-pager {
  display: flex; align-items: center; justify-content: flex-end; position: relative; flex: none;
  margin-top: auto; min-width: 0;
  font-size: 13px; font-variant-numeric: tabular-nums; color: var(--text);
}
.list-pagination { height: 36px; border-top: 1px solid var(--line); }
.page-size {
  display: inline-flex; align-items: center; gap: 4px; height: 32px; position: relative;
  color: var(--muted); font-size: 12px; white-space: nowrap;
}
.list-pagination .page-size { margin-right: 10px; }
.list-pagination .page-size::after { content: ''; height: 12px; border-right: 1px solid var(--line); margin-left: 4px; }
.page-size select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.page-size:focus-within, .page-key:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: 3px; }
.page-key {
  position: relative; display: grid; place-items: center; width: var(--key-width); min-width: 0;
  height: 32px; font: inherit; color: inherit; border: none; padding: 0; background: transparent;
}
.page-key:disabled { opacity: .32; cursor: default; }
.page-size:hover, .page-key:enabled:hover, .page-key[aria-current] { color: var(--accent); }
.page-key[aria-current] { font-weight: 600; }
.page-key[aria-current]::after {
  content: ''; position: absolute; inset: 0; margin: auto; width: min(100%, 32px); height: min(100%, 32px);
  border-radius: 3px; border: 1px solid currentColor; box-sizing: border-box;
}
.page-jump {
  position: absolute; z-index: 5; right: 0; bottom: calc(100% + 4px); display: flex; align-items: center;
  gap: 10px; border-radius: 9px; border: 1px solid var(--line); padding: 10px; background: var(--surface);
  box-shadow: 0 5px 18px #1d2e4926;
}
.page-jump input { padding: 4px; border: 1px solid var(--line); border-radius: 5px; width: 56px; font: inherit; text-align: center; }
.page-jump button { background: var(--accent); color: white; padding: 6px 12px; font: inherit; border: none; border-radius: 6px; }
.page-announcement { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (pointer: coarse) {
  .list-pagination, .page-size, .page-key, .page-jump :is(input, button) { height: 44px; }
  .page-jump input { font-size: 16px; }
}
@media (max-width: 480px) { .list-pagination { font-size: 12px; } }
</style>
