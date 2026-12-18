import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, toValue, watch, type ComponentPublicInstance, type MaybeRefOrGetter } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePlatformStore } from '@/stores/platform'

type PageSizes = readonly [number, ...number[]]
export const cardPageSizes: PageSizes = [24, 36, 48, 60]
const defaultRowSizes: PageSizes = [20, 50, 100]

interface ListOptions {
  directory: MaybeRefOrGetter<string>
  total: () => number
  filters: () => unknown[]
  rows?: MaybeRefOrGetter<boolean>
  rowSizes?: PageSizes
  // Keep existing links to a specific page working on lists that use ?page=.
  routePage?: boolean
}
interface Position {
  filters: string
  page: number
  top: number
  left: number
  cards: number
  rows: number
  asRows: boolean
}

// One snapshot per account and directory, for the lifetime of this demo only.
const positions = new Map<string, Position>()

export function useListPaging(options: ListOptions) {
  const platform = usePlatformStore()
  const route = useRoute()
  const router = useRouter()
  const key = computed(() => JSON.stringify([platform.currentUser.id, toValue(options.directory)]))
  const filters = computed(() => JSON.stringify(options.filters()))
  const asRows = computed(() => !!toValue(options.rows))
  const rowSizes = options.rowSizes ?? defaultRowSizes
  const sizes = computed(() => asRows.value ? rowSizes : cardPageSizes)
  const total = computed(options.total)
  const viewport = shallowRef<HTMLElement>()
  const pageFromUrl = () => options.routePage ? Math.trunc(Number(route.query.page)) || 1 : undefined

  function read(): Position {
    const saved = positions.get(key.value)
    const same = saved?.filters === filters.value && saved.asRows === asRows.value
    const page = pageFromUrl() ?? (same ? saved.page : 1)
    const restore = same && saved.page === page
    return {
      page, filters: filters.value, asRows: asRows.value,
      cards: saved?.cards ?? cardPageSizes[0], rows: saved?.rows ?? rowSizes[0],
      top: restore ? saved.top : 0, left: restore ? saved.left : 0,
    }
  }
  let currentKey = key.value
  const position = ref(read())
  const size = computed(() => asRows.value ? position.value.rows : position.value.cards)
  const pages = computed(() => Math.max(1, Math.ceil(total.value / size.value)))
  // A larger page size must remain reversible even when it fits all results.
  const showSize = computed(() => total.value > sizes.value[0])
  const page = computed(() => Math.max(1, Math.min(position.value.page, pages.value)))
  const start = computed(() => (page.value - 1) * size.value)

  // An offset allows different sections (e.g. packages and plugins) to share a page.
  function slice<T>(items: readonly T[], offset = 0) {
    return items.slice(Math.max(0, start.value - offset), Math.max(0, start.value + size.value - offset))
  }
  // Capture while the list still has its normal height. Replacing the toolbar
  // during navigation can clamp the last scroll offset before unmount.
  function trackScroll() {
    const el = viewport.value
    if (el) {
      position.value.top = el.scrollTop
      position.value.left = el.scrollLeft
    }
  }
  function remember() {
    positions.set(currentKey, { ...position.value })
  }
  function restore() {
    viewport.value?.scrollTo(position.value.left, position.value.top)
  }
  function bind(target: Element | ComponentPublicInstance | null) {
    const root = target instanceof Element ? target : target?.$el
    const el = root instanceof HTMLElement ? root : undefined
    if (el === viewport.value) return
    viewport.value?.removeEventListener('scroll', trackScroll)
    viewport.value = el
    if (el) {
      el.addEventListener('scroll', trackScroll, { passive: true })
      void nextTick(() => {
        // 挂载后按实际预留宽度对齐卡片，叠加式滚动条不占布局宽度。
        el.style.setProperty('--list-gutter', `${el.offsetWidth - el.clientWidth}px`)
        restore()
      })
    }
  }
  onBeforeUnmount(remember)

  function resetScroll() {
    position.value.top = position.value.left = 0
    void nextTick(restore)
  }
  function go(value: number) {
    const next = Math.max(1, Math.min(pages.value, Math.trunc(value) || 1))
    position.value.page = next
    resetScroll()
    if (options.routePage && next !== pageFromUrl()) {
      void router.replace({ query: { ...route.query, page: next > 1 ? next : undefined } })
    }
  }
  function resize(value: number) {
    if (!sizes.value.includes(value)) return
    position.value[asRows.value ? 'rows' : 'cards'] = value
    go(1)
  }

  // Both presentations use the same ordering. Keep the first visible object in view.
  function switchView(wasRows: boolean) {
    const el = viewport.value
    const items = el ? Array.from(el.querySelectorAll<HTMLElement>('[data-list-item]')) : []
    const edge = (el?.getBoundingClientRect().top ?? 0) + (el?.querySelector('thead')?.clientHeight ?? 0)
    const first = Math.max(0, items.findIndex(item => item.getBoundingClientRect().bottom > edge + 1))
    const oldSize = wasRows ? position.value.rows : position.value.cards
    const index = (position.value.page - 1) * oldSize + first
    position.value.asRows = asRows.value
    go(Math.floor(index / size.value) + 1)
    void nextTick(() => {
      const list = viewport.value
      const item = list?.querySelectorAll<HTMLElement>('[data-list-item]')[index - start.value]
      if (!list || !item || index === start.value) return
      list.scrollTop += item.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.querySelector('thead')?.clientHeight ?? 0)
      trackScroll()
    })
  }
  watch([key, filters, asRows, pageFromUrl], ([id, query, rows, linked], [oldId, oldQuery, oldRows]) => {
    if (id !== oldId) {
      remember()
      currentKey = id
      position.value = read()
      void nextTick(restore)
    } else if (query !== oldQuery) {
      position.value.filters = query
      position.value.asRows = rows
      position.value.page = 1
      resetScroll()
    } else if (rows !== oldRows) {
      switchView(oldRows)
    } else if (linked && linked !== position.value.page) {
      position.value.page = linked
      resetScroll()
    }
  })
  watch(pages, last => {
    if (position.value.page > last && viewport.value) go(last)
  }, { flush: 'post' })

  return reactive({ page, pages, size, sizes, showSize, asRows, viewport, slice, go, resize, bind })
}
export type ListPaging = ReturnType<typeof useListPaging>
