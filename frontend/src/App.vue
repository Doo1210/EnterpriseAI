<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  ArrowLeft, Calculator, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Clock, CodeXml, Columns2,
  FileSearch, FolderArchive, FolderOpen, LibraryBig, ListChecks, Menu, Package, Palette, PanelsTopLeft, PenTool,
  Plus, Settings2, ShieldCheck, Ship, UsersRound, X, type LucideIcon,
} from 'lucide-vue-next'
import PlatformMark from '@/components/PlatformMark.vue'
import squareLogo from '@/assets/square-logo.svg'
import AccountMenu from '@/components/AccountMenu.vue'
import DemoAccountDialog from '@/components/DemoAccountDialog.vue'
import EmployeesSidebar from '@/components/EmployeesSidebar.vue'
import EmployeeRecentContacts from '@/components/EmployeeRecentContacts.vue'
import ConversationHistory from '@/components/ConversationHistory.vue'
import { pluginMenuNames } from '@/extensionCatalog'
import { adminCatalogs } from '@/adminCatalogs'
import { UserGroupIcon } from '@/userGroupIcon'
import { resourceModules } from '@/resourceGovernance'
import { capabilityExtensionLocation, extensionMenuIcon, resourceIcons, resourceLibraryLocation, resourceTypeFromQuery } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { configuredPortalMenus, portalMenus } from '@/stores/organizationRoles'
import { useDevelopmentPlugins } from '@/useDevelopmentPlugins'
import PluginDebugBadge from '@/components/PluginDebugBadge.vue'
import { isTestChat } from '@/studioRuntime'
import { debugLink } from '@/pluginProjects'
import { themeVars } from '@/themeColors'
import { workspaceName } from '@/workspaceDirectory'

const store = usePlatformStore()
const assetAccess = useAssetAccessStore()
const organization = useOrganizationAdminStore()
const plugins = useDevelopmentPlugins()
const debugProjects = computed(() => plugins.value.filter(p => p.runtime.enabled && p.debugType === 'workbench'))
const debugResources = computed(() => plugins.value.filter(p => p.runtime.enabled && p.debugType === 'resource'))
watch(() => organization.appearance.name, name => { document.title = name }, { immediate: true })
// 写到根节点，让挂载在 body 下的弹窗与当前页面共用已保存的配色。
watch(() => organization.appearance.theme, theme => {
  for (const [key, value] of Object.entries(themeVars(theme))) document.documentElement.style.setProperty(key, value)
}, { immediate: true })
const route = useRoute()
const router = useRouter()
const main = ref<HTMLElement>()
const mobileViewport = window.matchMedia('(max-width: 700px)')
const isMobile = ref(mobileViewport.matches)
const mobileMenu = ref(false)
const signedOut = computed(() => route.name === 'login')
const accountPickerOpen = ref(false)
const sidebarCollapsed = ref(false)
const isCompact = computed(() => sidebarCollapsed.value && !isMobile.value)
const workbenchCollapsed = reactive<Record<string, boolean>>({})
const showWorkbenches = computed(() => isCompact.value || !workbenchCollapsed[store.currentUser.id])
const sidebarAction = computed(() => isCompact.value ? '展开导航栏' : '收起导航栏')
const portalIcons = { development: CodeXml, developmentTwo: Columns2, work: PanelsTopLeft, resources: LibraryBig }
// 两个原型共用开发权限，角色菜单和默认首页仍由原「开发」入口决定。
type PortalHeaderTab = { id: keyof typeof portalIcons; name: string }
const portalHeaderTabs = computed(() => configuredPortalMenus(organization.canOpenDevelopment).flatMap<PortalHeaderTab>(tab =>
  tab.id === 'development' ? [tab, { id: 'developmentTwo', name: '开发 2' }] : [tab],
))
type PortalTab = keyof typeof portalIcons | 'employees'
const portalDefaults = {
  development: portalMenus.development.home, developmentTwo: router.resolve({ name: 'development-two' }).path,
  work: portalMenus.work.home,
  resources: portalMenus.resources.home, employees: '/employees',
}
const lastPortalPage = reactive<Record<PortalTab, string>>({ ...portalDefaults })
const adminNavigation = [
  { id: 'agent-resources', name: 'Agent 资源', items: [
    { name: adminCatalogs['admin-assistants'].title, path: '/admin/assistants', icon: resourceIcons.助理, route: 'admin-assistants' },
    { name: '模型', path: '/admin/models', icon: resourceIcons.模型, route: 'admin-models' },
    { name: '技能', path: '/admin/skills', icon: resourceIcons.技能, route: 'admin-skills' },
    { name: 'MCP', path: '/admin/mcp', icon: resourceIcons.MCP, route: 'admin-mcp' },
    { name: '知识', path: '/admin/knowledge', icon: resourceIcons.知识, route: 'admin-knowledge' },
  ] },
  { id: 'capabilities', name: '插件', items: [
    { name: resourceModules['admin-tools'], path: '/admin/tools', icon: resourceIcons.工具, route: 'admin-tools' },
    { name: resourceModules['admin-connectors'], path: '/admin/connectors', icon: resourceIcons.连接器, route: 'admin-connectors' },
    { name: pluginMenuNames.扩展, path: '/admin/extensions', icon: resourceIcons.能力扩展, route: 'admin-extensions' },
  ] },
  { id: 'organization', name: '组织与用户', items: [
    { name: '用户管理', path: '/admin/members', icon: UsersRound, route: 'admin-members' },
    { name: '角色与权限', path: '/admin/roles', icon: ShieldCheck, route: 'admin-roles' },
    { name: '用户分组', path: '/admin/groups', icon: UserGroupIcon, route: 'admin-groups' },
  ] },
  { id: 'system', name: '资产管理', items: [
    { name: '插件管理', path: '/admin/plugins', icon: Package, route: 'admin-plugins' },
    { name: '资源包管理', path: '/admin/business-assets', icon: FolderArchive, route: 'admin-business-assets' },
    { name: '资产申请', path: '/admin/asset-requests', icon: ClipboardList, route: 'admin-asset-requests' },
  ] },
  { id: 'settings', name: '系统设置', items: [
    { name: '外观设置', path: '/admin/appearance', icon: Palette, route: 'admin-appearance' },
  ] },
] as const
const adminHome = computed(() => organization.adminHome)
const lastUse = ref<string>(organization.portalHome)
const lastAdmin = ref<string>(adminHome.value)
const isAdmin = computed(() => route.path.startsWith('/admin'))
const activeAdminPath = computed(() => {
  if (route.name === 'admin-workbenches') return '/admin/extensions'
  if (route.name !== 'admin-skill-detail' && route.name !== 'admin-assistant-configuration') return route.path
  const owner = organization.resourceMemberFor(route.query.memberResourceOwner)
  if (!owner || typeof route.params.id !== 'string') return route.path
  const target = store.sharingTarget(route.params.id)
  if ((target?.kind === 'skill' || target?.kind === 'assistant') && target.item.scope !== 'organization' && target.ownerId === owner.id) {
    return '/admin/members'
  }
  return route.path
})
const showSidebar = computed(() => {
  if (route.meta.studio) return false
  if (route.name === 'admin-assistant-configuration') return organization.canVisitAdmin('admin-assistants')
  if (route.name === 'admin-skill-configuration') return organization.canVisitAdmin('admin-skills')
  return true
})
const useCompactLogo = computed(() => showSidebar.value && isCompact.value)
const debugDirectory = computed(() => {
  if (route.name !== 'project-debug' && route.name !== 'bom-preview') return ''
  const project = plugins.value.find(p => p.id === (route.params.projectId || 'bom-compare'))
  if (!project || isTestChat(project,route.query.view)) return ''
  return { tool:'工具', connector:'连接器', resource:'resource:' + project.id, draft:'', workbench:'', session:'' }[project.debugType]
})
const portalTab = computed<PortalTab>(() => {
  if (route.name === 'development-two') return 'developmentTwo'
  if (route.meta.studio) return 'development'
  if (route.path === '/employees' || route.path.startsWith('/employees/')) return 'employees'
  if (debugDirectory.value || route.path === '/work/resources' || route.path.startsWith('/work/resources/')) return 'resources'
  return 'work'
})
const adminGroups = computed(() => adminNavigation
  .map(group => {
    const items: { name: string; path: string; icon: LucideIcon; route: string }[] = group.items.filter(item => organization.canVisitAdmin(item.route))
    if (group.id === 'agent-resources') {
      for (const directory of organization.accessibleDirectories) {
        if (directory.id !== 'knowledge') items.push({ name: directory.name, path: directory.path,
          icon: extensionMenuIcon(directory.extensionId), route: 'admin-agent-directory' })
      }
    }
    return { ...group, items }
  })
  .filter(group => group.items.length))
const activeResourceType = computed(() => resourceTypeFromQuery(route.query))
const assetDetailKind = computed(() => route.name === 'asset-connector-detail' ? 'connector'
  : route.name === 'asset-detail' ? route.params.kind : undefined)
const inResourceCatalog = computed(() => route.path === '/work/resources' || assetDetailKind.value === 'resource')
function isExtensionDetail(id: string) {
  return assetDetailKind.value === id || (assetDetailKind.value === 'extension' && route.params.id === id)
}
const resourceNavigationItems = computed(() => {
  const menu = assetAccess.libraryMenu
  const inExtension = menu.some(item => item.type === '能力扩展' && isExtensionDetail(item.id))
  return menu.map(item => {
    if (item.type === '能力扩展') {
      return { ...item, key: 'extension:' + item.id, to: capabilityExtensionLocation(item.id),
        active: isExtensionDetail(item.id) || (route.name === 'asset-knowledge-extension' && route.params.id === item.id) }
    }
    if (item.type === '扩展' || item.type === '连接器') {
      const name = item.type === '扩展' ? 'asset-extensions' : 'asset-connectors'
      const kind = item.type === '扩展' ? 'extension' : 'connector'
      return { ...item, key: item.type, to: { name }, active: debugDirectory.value === item.type || route.name === name
        || (assetDetailKind.value === kind && !inExtension) }
    }
    return { ...item, key: item.type, to: resourceLibraryLocation(inResourceCatalog.value ? route.query : {}, item.type),
      active: debugDirectory.value === item.type || (inResourceCatalog.value && activeResourceType.value === item.type) }
  })
})

const enterAdminLabel = '管理后台'
const returnToPortalLabel = '返回工作门户'

const workspacePath = '/work/workspace'
const isWorkspace = computed(() => route.path === workspacePath)
const workItems = computed(() => [
  { name: '我的助理', to: '/work/assistants', icon: resourceIcons.助理, active: route.path.startsWith('/work/assistants') },
  { name: workspaceName, to: isWorkspace.value ? route.fullPath : workspacePath, icon: FolderOpen, active: isWorkspace.value },
  { name: '自动化任务', to: '/work/automations', icon: Clock, active: route.name === 'personal-automations' || route.name === 'personal-automation-detail' },
])

const workbenchIcons: Record<string, LucideIcon> = {
  'clipboard-list': ClipboardList,
  'code-xml': CodeXml,
  'pen-tool': PenTool,
  calculator: Calculator,
  'file-search': FileSearch,
  'list-checks': ListChecks,
  'panels-top-left': PanelsTopLeft,
  package: Package,
  ship: Ship,
}

function isAdminItemActive(path: string) {
  return activeAdminPath.value === path || activeAdminPath.value.startsWith(`${path}/`)
}

function updateViewport(event: MediaQueryListEvent) {
  isMobile.value = event.matches
  mobileMenu.value = false
}

onMounted(() => mobileViewport.addEventListener('change', updateViewport))
onUnmounted(() => mobileViewport.removeEventListener('change', updateViewport))

function resetNavigation() {
  Object.assign(lastPortalPage, portalDefaults)
  lastUse.value = organization.portalHome
  lastAdmin.value = adminHome.value
}

watch(() => organization.canOpenDevelopment, allowed => {
  if (allowed) return
  lastPortalPage.development = portalDefaults.development
  lastPortalPage.developmentTwo = portalDefaults.developmentTwo
  if (router.resolve(lastPortalPage.resources).meta.requiresDevelopment) lastPortalPage.resources = portalDefaults.resources
  if (router.resolve(lastPortalPage.work).meta.requiresDevelopment) lastPortalPage.work = portalDefaults.work
  if (router.resolve(lastUse.value).meta.requiresDevelopment) lastUse.value = organization.portalHome
  if (route.meta.requiresDevelopment) void router.replace(organization.portalHome)
})

watch(() => route.fullPath, async (path, previous) => {
  if (!route.matched.length) return
  mobileMenu.value = false
  if (signedOut.value) return
  if (previous === '/login') resetNavigation()
  if (isAdmin.value) {
    lastAdmin.value = path
  } else {
    lastUse.value = path
    // 临时挂载的页面在停止调试后不可用，保留原有门户落点。
    // 开发 2 的顶部入口始终回到项目空间，具体项目从列表恢复。
    if (portalTab.value !== 'developmentTwo' && (route.meta.studio || !route.meta.requiresDevelopment)) {
      lastPortalPage[portalTab.value] = path
    }
  }
  if (previous?.split('?')[0] !== path.split('?')[0]) {
    await nextTick()
    main.value?.scrollTo(0, 0)
  }
}, { immediate: true })

async function switchDemoAccount(id: string) {
  mobileMenu.value = false
  if (id === store.currentUser.id) return
  // 先让原账号处理未保存内容的离开确认，再按新账号的权限进入首页。
  if (route.fullPath !== portalDefaults.work && await router.replace(portalDefaults.work)) return
  ElMessage.closeAll()
  store.setCurrentUser(id)
  resetNavigation()
  if (route.fullPath !== organization.portalHome) await router.replace(organization.portalHome)
}
</script>

<template>
  <Teleport to="head">
    <link rel="icon" :href="organization.appearance.compactLogo || squareLogo" />
  </Teleport>
  <RouterView v-if="signedOut" />
  <div v-else class="app-shell"
    :class="{ 'admin-mode': isAdmin, 'without-sidebar': !showSidebar }" @keydown.esc="mobileMenu = false">
    <header class="shell-header">
      <button v-if="showSidebar" type="button" class="icon-button header-menu" :aria-label="mobileMenu ? '关闭菜单' : '打开菜单'" aria-controls="main-sidebar" :aria-expanded="mobileMenu" @click="mobileMenu = !mobileMenu">
        <component :is="mobileMenu ? X : Menu" :size="19" aria-hidden="true" />
      </button>
      <RouterLink class="brand-link" :class="{ 'compact-brand': useCompactLogo }" :to="isAdmin ? adminHome : organization.portalHome" :aria-label="isAdmin ? '管理后台首页' : '工作门户首页'" @click="mobileMenu = false">
        <span class="brand-logo">
          <PlatformMark :logo="useCompactLogo ? organization.appearance.compactLogo : organization.appearance.logo" :square="useCompactLogo" />
        </span>
        <span v-if="isAdmin" class="admin-home">{{ enterAdminLabel }}</span>
      </RouterLink>
      <nav v-if="!isAdmin" class="header-tabs" aria-label="工作门户区域">
        <RouterLink v-for="tab in portalHeaderTabs" :key="tab.id" :to="lastPortalPage[tab.id]" class="header-tab"
          :class="{ 'current-area': portalTab === tab.id }" :aria-current="portalTab === tab.id ? 'location' : undefined"
          @click="mobileMenu = false">
          <component :is="portalIcons[tab.id]" :size="16" :stroke-width="1.8" aria-hidden="true" />
          <span>{{ tab.name }}</span>
        </RouterLink>
      </nav>

      <div class="header-actions">
        <RouterLink v-if="isAdmin" class="mode-action" :to="lastUse" :aria-label="returnToPortalLabel" :title="returnToPortalLabel" @click="mobileMenu = false"><ArrowLeft :size="16" aria-hidden="true" /><span>{{ returnToPortalLabel }}</span></RouterLink>
        <RouterLink v-else-if="organization.canOpenAdmin" class="mode-action" :to="lastAdmin" :aria-label="enterAdminLabel" :title="enterAdminLabel" @click="mobileMenu = false"><Settings2 :size="16" aria-hidden="true" /><span>{{ enterAdminLabel }}</span></RouterLink>
        <AccountMenu @switch="accountPickerOpen = true" @logout="router.replace({ name: 'login' })" />
      </div>
    </header>
    <button v-if="showSidebar && mobileMenu" class="sidebar-scrim" type="button" aria-label="关闭侧栏" @click="mobileMenu = false"></button>

    <aside v-if="showSidebar" id="main-sidebar" class="shell-sidebar" :class="{ 'mobile-open': mobileMenu, 'is-compact': isCompact }" aria-label="当前区域菜单">
      <div class="sidebar-scroll" :class="{ 'with-conversations': !isAdmin && portalTab === 'work' && !isCompact }">
        <nav v-if="isAdmin" class="admin-navigation" aria-label="管理后台导航">
          <div v-for="group in adminGroups" :key="group.id" class="admin-nav-group" role="group" :aria-labelledby="'admin-nav-' + group.id">
            <h2 :id="'admin-nav-' + group.id" class="sidebar-label">{{ group.name }}</h2>
            <div class="sidebar-nav">
              <RouterLink v-for="item in group.items" :key="item.path" :to="item.path" class="side-link"
                :class="{ active: isAdminItemActive(item.path) }"
                :aria-current="isAdminItemActive(item.path) ? (route.path === item.path ? 'page' : 'location') : undefined"
                :aria-label="item.name" :title="isCompact ? item.name : undefined" @click="mobileMenu = false">
                <component :is="item.icon" :size="18" :stroke-width="1.8" aria-hidden="true" /><span>{{ item.name }}</span>
              </RouterLink>
            </div>
          </div>
        </nav>
        <nav v-else-if="portalTab === 'resources'" class="sidebar-nav" :aria-label="portalMenus.resources.name">
          <h2 class="sidebar-label">资源</h2>
          <template v-for="item in resourceNavigationItems" :key="item.key">
            <template v-if="item.key === '工具'">
              <RouterLink v-for="p in debugResources" :key="p.id" :to="{...debugLink(p.id),query:{view:'direct'}}"
                class="side-link" :class="{active:debugDirectory === 'resource:'+p.id}" :title="p.name + ' · 调试 ' + p.debug.version" :aria-label="p.name + '调试目录'">
                <component :is="resourceIcons.能力扩展" :size="18" />
                <span>{{ p.name.replace(/引擎$/, '') || p.name }}</span>
                <PluginDebugBadge v-if="!isCompact" />
              </RouterLink>
              <hr class="asset-nav-divider" />
              <h2 class="sidebar-label">插件</h2>
            </template>
            <RouterLink :to="item.to" custom v-slot="{ href, navigate }">
              <a :href="href" class="side-link" :class="{ active: item.active }"
                :aria-current="item.active ? (assetDetailKind ? 'location' : 'page') : undefined"
                :aria-label="item.label" :title="isCompact ? item.label : undefined" @click="mobileMenu = false; navigate($event)">
                <component :is="item.icon" :size="18" :stroke-width="1.8" aria-hidden="true" />
                <span>{{ item.label }}</span>
              </a>
            </RouterLink>
          </template>
        </nav>
        <template v-else-if="portalTab === 'employees'">
          <EmployeesSidebar :compact="isCompact" @navigate="mobileMenu = false" />
          <EmployeeRecentContacts :compact="isCompact" @navigate="mobileMenu = false" />
        </template>
        <template v-else>
          <section :aria-label="portalMenus.work.name">
            <RouterLink class="new-chat theme-primary" to="/work/chat" aria-label="新建会话" :title="isCompact ? '新建会话' : undefined" @click="mobileMenu = false">
              <Plus :size="18" aria-hidden="true" /><span>新建会话</span>
            </RouterLink>
            <div class="sidebar-nav">
              <RouterLink v-for="item in workItems" :key="item.name" :to="item.to" custom v-slot="{ href, navigate }">
                <a :href="href" class="side-link" :class="{ active: item.active }" :aria-current="item.active ? 'location' : undefined"
                  :aria-label="item.name" :title="isCompact ? item.name : undefined" @click="mobileMenu = false; navigate($event)">
                  <component :is="item.icon" :size="18" :stroke-width="1.8" aria-hidden="true" />
                  <span>{{ item.name }}</span>
                </a>
              </RouterLink>
            </div>
            <div v-if="!isCompact || store.workbenchNavigationItems.length || organization.canOpenDevelopment" class="workbench-section">
              <button v-if="!isCompact" type="button" class="sidebar-label sidebar-section-toggle"
                :aria-expanded="showWorkbenches" aria-controls="workbench-items"
                @click="workbenchCollapsed[store.currentUser.id] = showWorkbenches">
                工作台
                <ChevronDown :size="14" aria-hidden="true" />
              </button>
              <nav v-show="showWorkbenches" id="workbench-items" class="sidebar-nav" aria-label="工作台">
                <RouterLink
                  v-for="workbench in store.workbenchNavigationItems"
                  :key="workbench.id"
                  :to="{ name: 'workbench', params: { id: workbench.id } }"
                  class="side-link"
                  exact-active-class="active"
                  :aria-label="workbench.name"
                  :title="workbench.name"
                  @click="mobileMenu = false"
                >
                  <component :is="workbenchIcons[workbench.icon] ?? resourceIcons.工作台" :size="18" :stroke-width="1.8" aria-hidden="true" />
                  <span>{{ workbench.name }}</span>
                </RouterLink>
                <RouterLink v-for="project in debugProjects" :key="project.id" :to="debugLink(project.id)" class="side-link"
                  exact-active-class="active" :aria-label="project.name + '（调试）'"
                  :title="project.name + ' · 调试 ' + project.debug.version" @click="mobileMenu = false">
                  <Columns2 :size="18" :stroke-width="1.8" aria-hidden="true" />
                  <span>{{ project.name }}</span>
                  <PluginDebugBadge v-if="!isCompact" />
                </RouterLink>
                <p v-if="!debugProjects.length && !store.workbenchNavigationItems.length" class="history-empty">{{ store.workbenchDirectoryItems.length ? '暂无已启用的工作台' : '暂无可用工作台' }}</p>
              </nav>
            </div>
          </section>

          <ConversationHistory :key="store.currentUser.id" :compact="isCompact" @navigate="mobileMenu = false" />
        </template>
      </div>

    </aside>

    <div v-if="showSidebar" class="sidebar-divider">
      <button
        type="button"
        class="shell-sidebar-toggle"
        :aria-label="sidebarAction"
        :title="sidebarAction"
        :aria-expanded="!isCompact"
        aria-controls="main-sidebar"
        @click="sidebarCollapsed = !sidebarCollapsed"
      >
        <component :is="isCompact ? ChevronRight : ChevronLeft" :size="9" :stroke-width="1.5" aria-hidden="true" />
      </button>
    </div>

    <main ref="main" class="shell-main">
      <RouterView v-slot="{ Component }"><component :is="Component" :key="store.currentUser.id + (Object.hasOwn(resourceModules, String(route.name)) ? String(route.name) : '') + (route.params.projectId ?? '')" /></RouterView>
    </main>
  </div>
  <DemoAccountDialog v-if="!signedOut" v-model="accountPickerOpen" :signed-out="false" @select="switchDemoAccount" />
</template>
