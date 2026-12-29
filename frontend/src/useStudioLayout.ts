import { computed, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { defaultPanels, panelSizes, type Layout, type Project, type StudioSettings } from '@/stores/development'

export type StudioSize = keyof ReturnType<typeof panelSizes>
type MobileView = 'files' | 'editor' | 'agent' | 'list'

export function useStudioLayout(p: Project, settings: StudioSettings, body: Ref<HTMLElement | undefined>, preferredChatShare?: () => number | undefined) {
  const route = useRoute()
  const router = useRouter()
  const width = ref(window.innerWidth)
  const height = ref(window.innerHeight - 136)
  const narrow = computed(() => width.value < 940)
  const agent = computed(() => p.layout === 'agent')
  const panels = computed(() => p.panels[p.layout])
  const mobile = ref<MobileView>(agent.value ? 'agent' : 'editor')
  const show = computed(() => {
    if (narrow.value) return {
      files: mobile.value === 'files', editor: mobile.value === 'editor', chat: mobile.value === 'agent', list: agent.value && mobile.value === 'list',
    }
    return { ...panels.value, editor: true, chat: agent.value || panels.value.chat }
  })
  const collapsed = computed(() => !narrow.value && !(agent.value ? show.value.list : show.value.files))
  function apply(layout: Layout) {
    p.layout = layout
    mobile.value = layout === 'agent' ? 'agent' : 'editor'
  }
  if (!settings.rememberSizes) p.sizes = { editor: panelSizes(), agent: panelSizes() }
  if (!settings.rememberLayout && p.layout !== settings.layout) apply(settings.layout)
  watch(() => route.query.layout ?? route.query.mode, raw => {
    if (route.params.projectId !== p.id) return
    const layout = raw === 'ide' ? 'editor' : raw === 'vibe' ? 'agent' : raw
    if ((layout === 'agent' || layout === 'editor') && layout !== p.layout) apply(layout)
  }, { immediate: true })
  function setLayout(layout: Layout) {
    if (layout === p.layout) return
    apply(layout)
    if (route.query.layout || route.query.mode) void router.replace({ query: { layout } })
  }
  function restore() {
    p.sizes[p.layout] = panelSizes()
    p.panels[p.layout] = defaultPanels(p.layout)
    p.dock = '终端'
    p.explorer = '文件'
    apply(p.layout)
  }
  function revealEditor() {
    mobile.value = 'editor'
  }
  function revealChat() {
    panels.value.chat = true
    mobile.value = 'agent'
  }
  function toggleList() {
    if (!agent.value) return
    if (narrow.value) mobile.value = show.value.list ? 'agent' : 'list'
    else panels.value.list = !panels.value.list
  }
  function toggleFiles() {
    const next = !show.value.files
    panels.value.files = next
    mobile.value = next ? 'files' : 'editor'
  }
  function toggleChat() {
    if (agent.value) return
    if (!show.value.chat) return revealChat()
    panels.value.chat = false
    mobile.value = 'editor'
  }
  function toggleDock() {
    const hide = show.value.editor && !!p.dock
    revealEditor()
    p.dock = hide ? '' : p.dock || '终端'
  }
  const observer = new ResizeObserver(entries => {
    width.value = entries[0].contentRect.width
    height.value = entries[0].contentRect.height
  })
  onMounted(() => { if (body.value) observer.observe(body.value) })
  onUnmounted(() => observer.disconnect())
  const clamp = (x: number, min: number, limit: number) => Math.max(min, Math.min(x, limit))
  const usable = computed(() => width.value - (collapsed.value ? 44 : 0))
  const mins = { files: 174, chat: 308, list: 172, dock: 110 }
  const sizes = computed(() => {
    const w = usable.value
    const s = p.sizes[p.layout]
    const desired = {
      files: show.value.files ? clamp(s.files || w * .185, mins.files, s.files ? 480 : 280) : 0,
      list: show.value.list ? clamp(s.list || w * .155, mins.list, s.list ? 380 : 250) : 0,
      chat: show.value.chat ? clamp(s.chat || w * (preferredChatShare?.() ?? (agent.value ? .316 : .29)), 338, s.chat ? w : 610) : 0,
    }
    const keys = ['chat', 'list', 'files'] as const
    const flex = (k: typeof keys[number]) => Math.max(0, desired[k] - mins[k])
    const spare = keys.reduce((sum, k) => sum + flex(k), 0)
    const gap = Math.max(0, keys.reduce((sum, k) => sum + desired[k], 0) + 284 - w)
    if (gap && spare) {
      const ratio = Math.min(1, gap / spare)
      for (const k of keys) desired[k] -= flex(k) * ratio
    }
    return { ...desired, dock: clamp(s.dock || height.value * .235, mins.dock, height.value - 150) }
  })
  const cssSizes = computed(() => Object.fromEntries(Object.entries(sizes.value).map(([k, v]) => ['--' + k + '-size', v + 'px'])))
  function resize(key: StudioSize, amount: number | null) {
    const s = sizes.value
    const sign = key === 'dock' ? -1 : (key === 'files') !== agent.value ? 1 : -1
    const free = usable.value - s.list - s.files - s.chat - 284
    const limit = { dock: height.value - 150, list: 380, files: 480, chat: usable.value }[key]
    const upper = key === 'dock' ? limit : Math.min(limit, s[key] + free)
    p.sizes[p.layout][key] = amount === null ? 0 : clamp(s[key] + sign * amount, mins[key], upper)
  }
  return { width, narrow, mobile, agent, collapsed, show, cssSizes, setLayout, restore, revealEditor, revealChat,
    toggleChat, toggleFiles, toggleList, toggleDock, resize }
}
