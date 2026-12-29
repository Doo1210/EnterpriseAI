import type { Pinia } from 'pinia'
import { createRouter, createWebHashHistory, type RouteLocationNormalized, type RouteLocationRaw } from 'vue-router'
import { resourceModules, type ResourceModule } from '@/resourceGovernance'
import { adminCatalogs, adminConnectionLocation, catalogForType } from '@/adminCatalogs'
import { adminRunKind, adminRunLocation, adminRunMenus, isAdminRunRoute } from '@/adminRunRoutes'
import { adminDetailLocation } from '@/adminDetailDialog'
import { packageSource } from '@/assetImportDetail'
import { useMemberResourceCatalog } from '@/memberResourceCatalog'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { portalMenus } from '@/stores/organizationRoles'
import { useDevelopmentStore } from '@/stores/development'
import { ElMessage } from 'element-plus'
import { useAdminRuntimeStore } from '@/stores/adminRuntime'
import { assetDetailListLocation, memberAssetDirectories, resourceInfoLocation, type AssetDetailKind, type MemberAssetKind } from '@/resourceNavigation'
import { mcpDirectoryExtension, resourceApplicationsEnabled } from '@/assetAccess'

const adminCatalogView = () => import('@/views/AdminCapabilitiesView.vue')
const resourceManagementView = () => import('@/views/AdminResourceManagementView.vue')
const adminActivityView = () => import('@/views/AdminActivityView.vue')

function demoEntry(to: RouteLocationNormalized, pinia: Pinia): RouteLocationRaw {
  if (to.name === 'project-debug') return { name: 'development' }
  // 资源类别和共享空间决定当前目录，保留它们，清除搜索、筛选和弹窗。
  if (to.name === 'asset-resources') return { path: to.path, query: { type: to.query.type } }
  if (to.name === 'asset-detail') return assetDetailListLocation(to.params.kind as AssetDetailKind, { type: to.query.type })
  if (to.name === 'asset-knowledge-extension') return { name: 'asset-extensions' }
  if (to.path === '/work/workspace' && to.query.scope === 'shared') return { path: to.path, query: { scope: 'shared' } }
  if (to.name === 'workbench' && to.params.id) {
    return usePlatformStore(pinia).openableWorkbenches.some(item => item.id === to.params.id)
      ? to.path : { name: 'asset-workbenches' }
  }
  // 其余详情的首个动态参数之前是对应目录，避免刷新后引用本轮新建的对象。
  return to.matched[0]?.path.split('/:')[0] || to.path
}

export function makeRouter(pinia: Pinia) {
  const portalHome = () => useOrganizationAdminStore(pinia).portalHome
  const router = createRouter({
    history: createWebHashHistory(),
    routes: [
      { path: '/', redirect: portalHome },
      // 登录页仅用于本轮演示中的退出流程，刷新或直接打开时恢复默认门户。
      { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'),
        beforeEnter: (_to, from) => from.matched.length > 0 || portalHome() },
      { path: '/work', redirect: portalHome },
      { path: portalMenus.development.home, name: 'development', meta: { requiresDevelopment: true, studio: true }, component: () => import('@/views/ProjectHomeView.vue') },
      { path: '/work/development-2/:projectId?', name: 'development-two', meta: { requiresDevelopment: true, studio: true },
        component: () => import('@/views/developmentTwo/ProjectSpace.vue'),
        props: to => ({ memberId: usePlatformStore(pinia).currentUser.id, projectId: to.params.projectId || '' }) },
      { path: '/work/development/:projectId', name: 'development-project', meta: { requiresDevelopment: true, studio: true }, component: () => import('@/views/DevelopmentView.vue') },
      { path: '/work/workbenches/bom-compare', name: 'bom-preview', meta: { requiresDevelopment: true }, component: () => import('@/views/ProjectDebugView.vue') },
      { path: '/work/plugin-preview/:projectId', name: 'project-debug', meta: { requiresDevelopment: true }, component: () => import('@/views/ProjectDebugView.vue') },
      { path: '/work/chat/:id?', component: () => import('@/views/ConversationPage.vue') },
      { path: '/work/assistants', name: 'personal-assistants', component: () => import('@/views/AssistantsView.vue') },
      { path: '/work/assistants/manage', redirect: { name: 'personal-assistants', query: {} } },
      { path: '/work/assistants/:id/configuration', name: 'personal-assistant-configuration', component: () => import('@/views/AssistantConfigurationView.vue') },
      { path: '/admin/assistants/:id/configuration', name: 'admin-assistant-configuration', component: () => import('@/views/AssistantConfigurationView.vue') },
      { path: '/admin/skills/:id/detail', name: 'admin-skill-detail', component: () => import('@/views/AssetDetailView.vue') },
      { path: '/admin/skills/:id/configuration', name: 'admin-skill-configuration', component: () => import('@/views/AssetDetailView.vue') },
      { path: '/work/workspace', component: () => import('@/views/WorkspaceView.vue') },
      { path: '/work/automations', name: 'personal-automations', component: () => import('@/views/PersonalAutomationsView.vue') },
      { path: '/work/automations/:id', name: 'personal-automation-detail', component: () => import('@/views/PersonalAutomationsView.vue') },
      { path: '/work/resources', name: 'asset-resources', component: () => import('@/views/ResourcesView.vue') },
      { path: '/work/resources/workbenches', name: 'asset-workbenches', redirect: to => ({ name: 'asset-extensions', query: { ...to.query, tab: 'workbench' } }) },
      { path: '/work/resources/connectors', name: 'asset-connectors', component: () => import('@/views/AssetDirectoryView.vue') },
      { path: '/work/resources/connectors/:id', name: 'asset-connector-detail', component: () => import('@/views/ConnectorDetailView.vue') },
      { path: '/work/resources/session-extensions', name: 'asset-session-extensions', redirect: to => ({ name: 'asset-extensions', query: { ...to.query, tab: 'session' } }) },
      { path: '/work/resources/extensions', name: 'asset-extensions', component: () => import('@/views/AssetExtensionsView.vue') },
      { path: '/work/resources/detail/workbench/:id', redirect: to => {
        const id = String(to.params.id)
        if (usePlatformStore(pinia).openableWorkbenches.some(item => item.id === id)) return { name: 'workbench', params: { id }, query: {} }
        return { name: 'asset-workbenches', query: { q: to.query.q } }
      } },
      { path: '/work/resources/detail/:kind(resource|connector|extension|ontology|workflow)/:id', name: 'asset-detail', component: () => import('@/views/AssetDetailView.vue') },
      { path: '/work/resources/knowledge/:id(ontology|workflow)', name: 'asset-knowledge-extension', component: () => import('@/views/KnowledgeExtensionView.vue') },
      { path: '/work/resources/manage/:id?', name: 'resource-management', component: () => import('@/views/AdminView.vue') },
      { path: '/work/workbenches/manage/:id', redirect: to => ({ name: 'admin-workbenches', params: { id: to.params.id }, query: { tab: 'configuration' } }) },
      { path: '/work/workbenches/:id?', name: 'workbench', component: () => import('@/views/WorkbenchView.vue') },
      { path: '/employees', name: 'employee-directory', component: () => import('@/views/EmployeeDirectoryView.vue') },
      { path: '/employees/overview', name: 'employee-task-overview', component: () => import('@/views/EmployeeTaskOverviewView.vue') },
      { path: '/employees/tasks', name: 'employee-tasks', component: () => import('@/views/EmployeeTasksView.vue') },
      { path: '/employees/tasks/:taskId', name: 'employee-task', component: () => import('@/views/EmployeeTasksView.vue') },
      { path: '/employees/scenario-tasks/:taskId', name: 'scenario-task', component: () => import('@/views/ScenarioTaskView.vue') },
      { path: '/employees/manage/:id?', name: 'employee-management', component: () => import('@/views/AdminView.vue') },
      { path: '/employees/:id/autonomous-tasks', name: 'employee-autonomous-tasks', component: () => import('@/views/EmployeeAutonomousTasksView.vue') },
      { path: '/employees/:id', name: 'employee-contact', component: () => import('@/views/EmployeesView.vue') },
      { path: '/admin/plugins/:id?', name: 'admin-plugins', component: () => import('@/views/AdminPluginsView.vue') },
      { path: '/admin/session-extensions', name: 'admin-session-extensions', redirect: to => ({ name: 'admin-extensions', query: { ...to.query, tab: 'session' } }) },
      { path: '/admin/extensions', name: 'admin-extensions', component: () => import('@/views/AdminCapabilityExtensionsView.vue') },
      { path: '/admin/mcp', name: 'admin-mcp', component: () => import('@/views/AdminMcpView.vue') },
      { path: '/admin/agent-directory/:directoryId/:id?', name: 'admin-agent-directory', component: () => import('@/views/AdminAgentDirectoryView.vue') },
      { path: '/admin/knowledge/:id?', name: 'admin-knowledge', component: () => import('@/views/AdminKnowledgeView.vue') },
      { path: '/admin/activity', name: 'admin-activity', component: adminActivityView },
      { path: adminRunMenus.assistant.path, name: adminRunMenus.assistant.route, component: adminActivityView, props: { kind: 'assistant' } },
      { path: adminRunMenus.workbench.path, name: adminRunMenus.workbench.route, component: adminActivityView, props: { kind: 'workbench' } },
      { path: '/admin/usage', name: 'admin-usage', component: () => import('@/views/AdminUsageView.vue') },
      { path: '/admin/overview', name: 'admin-overview', component: () => import('@/views/AdminOverviewView.vue') },
      { path: '/admin/members', name: 'admin-members', component: () => import('@/views/AdminMembersView.vue') },
      { path: '/admin/members/:id/resources', name: 'admin-member-resources', component: () => import('@/views/AdminMemberResourcesView.vue') },
      { path: '/admin/members/:memberId/resources/assistants/:id', name: 'admin-member-assistant-detail', component: () => import('@/views/AssistantConfigurationView.vue') },
      { path: '/admin/members/:memberId/resources/skills/:id', name: 'admin-member-skill-detail', component: () => import('@/views/AssetDetailView.vue') },
      { path: '/admin/members/:memberId/resources/:kind(mcp|knowledge|ontology|workflow)/:id', name: 'admin-member-asset-detail', component: () => import('@/views/AdminMemberAssetDetailView.vue') },
      { path: '/admin/members/:id', redirect: to => adminDetailLocation('admin-members', String(to.params.id), to.query) },
      { path: '/admin/departments', name: 'admin-departments', redirect: to => ({ name: 'admin-members', query: to.query }) },
      { path: '/admin/roles', name: 'admin-roles', component: () => import('@/views/AdminRolesView.vue') },
      { path: '/admin/roles/:id', redirect: to => adminDetailLocation('admin-roles', String(to.params.id), to.query) },
      { path: '/admin/groups', name: 'admin-groups', component: () => import('@/views/AdminGroupsView.vue') },
      { path: '/admin/groups/:id', redirect: to => adminDetailLocation('admin-groups', String(to.params.id), to.query) },
      ...Object.keys(resourceModules).map(name => ({
        path: '/admin/' + name.slice('admin-'.length) + '/:id?', name, component: resourceManagementView,
        props: { module: name as ResourceModule },
      })),
      { path: '/admin/employees/:id?', name: 'admin-employees', component: adminCatalogView },
      { path: '/admin/resources/:id?', name: 'admin-resources', component: adminCatalogView },
      { path: '/admin/business-assets/:id?', name: 'admin-business-assets', component: () => import('@/views/AdminBusinessAssetsView.vue') },
      { path: '/admin/asset-requests', name: 'admin-asset-requests', component: () => import('@/views/AdminAssetRequestsView.vue') },
      { path: '/admin/appearance', name: 'admin-appearance', component: () => import('@/views/AdminAppearanceView.vue') },
      { path: '/admin/capabilities/:id?', name: 'admin-capabilities', component: adminCatalogView },
      { path: '/admin/connections/:id?', name: 'admin-connections', redirect: to => {
        const organization = useOrganizationAdminStore(pinia)
        if (!organization.isAdmin) return organization.adminHome
        const connection = organization.connections.find(item => item.id === to.params.id)
        if (connection) return adminConnectionLocation(connection)
        if (to.query.create === 'model') return { name: 'admin-models', params: { id: '' }, query: { modelConnection: 'new' } }
        return { name: 'admin-connectors', params: { id: '' }, query: {} }
      } },
      { path: '/admin/runs', name: 'admin-scenario-runs', component: () => import('@/views/AdminScenarioRunsView.vue') },
      { path: '/admin/changes', name: 'admin-changes', component: () => import('@/views/AdminChangesView.vue') },
      { path: '/admin/:section?/:id?', name: 'admin-legacy', component: () => import('@/views/AdminMembersView.vue') },
      { path: '/:pathMatch(.*)*', redirect: portalHome },
    ],
  })

  // 仅浏览器刷新时回到当前功能入口。直接打开链接和站内返回仍按原地址处理。
  let resetting = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload'
  router.beforeEach(to => {
    if (resetting) {
      resetting = false
      const target = router.resolve(demoEntry(to, pinia))
      if (target.fullPath !== to.fullPath) return { path: target.path, query: target.query, replace: true }
    }
    if (to.name === 'personal-automations' && typeof to.query.task === 'string' && to.query.task) {
      const { task, ...query } = to.query
      return { name: 'personal-automation-detail', params: { id: task }, query, replace: true }
    }
    if ((to.name === 'employee-directory' || to.name === 'employee-contact') && to.query.tasks === '1') {
      if (typeof to.query.task === 'string' && to.query.task) {
        return { name: 'employee-task', params: { taskId: to.query.task }, replace: true }
      }
      return { name: 'employee-tasks', replace: true }
    }

    const store = usePlatformStore(pinia)
    if (to.name === 'workbench' && !to.params.id) {
      const first = store.workbenchNavigationItems[0]
      if (first) return { name: 'workbench', params: { id: first.id }, replace: true }
      if (store.workbenchDirectoryItems.length) return { name: 'asset-workbenches', replace: true }
    }

    if (!resourceApplicationsEnabled && typeof to.name === 'string' && to.name.startsWith('asset-')
      && (to.query.tab === 'discover' || to.query.preview !== undefined)) {
      const { preview: _preview, ...query } = to.query
      if (query.tab === 'discover') delete query.tab
      return { path: to.path, query, replace: true }
    }
    // 旧资源 ID 和连接实例 ID 都定位到有权查看的 MCP 目录弹窗。
    if (to.name === 'asset-detail' && (to.params.kind === 'resource' || to.params.kind === 'connector')) {
      const id = store.resolveConnectorId(String(to.params.id))
      if (to.query.type === 'MCP' || store.personalMcpConnections.some(item => item.id === id)
        || store.organizationConnections.some(item => item.id === id && item.type === 'MCP')
        || store.resources.some(item => item.id === to.params.id && item.type === 'MCP')) {
        return { name: 'asset-resources', query: { type: 'MCP', tab: to.query.tab, q: to.query.q, inspect: id }, replace: true }
      }
      if (to.params.kind === 'connector' && !resourceApplicationsEnabled) {
        return { name: 'asset-connector-detail', params: { id: id ?? to.params.id }, query: { q: to.query.q }, replace: true }
      }
    }
    let extensionId: string | undefined
    if (to.name === 'asset-detail' && to.params.kind === 'resource' && typeof to.params.id === 'string') {
      const id = to.params.id
      const type = store.resources.find(resource => resource.id === id)?.type ?? to.query.type
      if (type === '模型' || type === '工具') return { ...resourceInfoLocation(type, id, to.query), replace: true }
      if (type === '知识') extensionId = 'knowledge'
    }
    if (to.name === 'asset-detail' && (to.params.kind === 'ontology' || to.params.kind === 'workflow')) extensionId = to.params.kind
    if (to.name === 'asset-resources' && to.query.type === '知识') extensionId = 'knowledge'
    if (to.name === 'asset-resources' && to.query.type === 'MCP') extensionId = mcpDirectoryExtension.id
    if (to.name === 'asset-knowledge-extension') extensionId = String(to.params.id)
    if (extensionId && !useAssetAccessStore(pinia).canOpenExtension(extensionId)) {
      return { name: 'asset-extensions', query: resourceApplicationsEnabled ? { tab: 'discover' } : {}, replace: true }
    }
    if (to.name === 'personal-assistants' && 'configure' in to.query) {
      const { configure, ...query } = to.query
      if (typeof configure === 'string' && store.myAssistants.some(assistant => assistant.id === configure)) {
        return {
          name: 'personal-assistant-configuration', params: { id: configure }, query: { ...query, scope: 'own' }, replace: true,
        }
      }
      return { name: 'personal-assistants', query, replace: true }
    }
    if (to.name === 'personal-assistants' && to.query.scope === 'builtin') {
      return { name: 'personal-assistants', query: { ...to.query, scope: 'own' }, replace: true }
    }
    const organization = useOrganizationAdminStore(pinia)
    // 旧的调试草稿链接只恢复同一轮会话，结束调试后回到普通新会话。
    if (to.path === '/work/chat' && to.query.debugSession) {
      const project = organization.canOpenDevelopment && useDevelopmentStore(pinia).forMember(store.currentUser.id).projects
        .find(p => p.running && p.debug.debugging && p.debugType === 'session' && p.runtime.draftId === to.query.debugSession)
      if (!project) return { path: '/work/chat', replace: true }
      const { chatId } = project.runtime
      if (chatId && store.personalConversations.some(chat => chat.id === chatId)) return { path: '/work/chat/' + chatId }
    }
    if (to.meta.requiresDevelopment && !organization.canOpenDevelopment) return { path: organization.portalHome, replace: true }
    // 开发 2 使用独立的对象项目，不读取原开发区的插件工程。
    if (to.meta.requiresDevelopment && to.name !== 'development-two') {
      const development = useDevelopmentStore(pinia)
      const projects = development.forMember(store.currentUser.id).projects
      if (to.name === 'development') {
        if ((to.query.mode === 'vibe' || to.query.mode === 'ide') && projects.some(item => item.id === 'bom-compare')) {
          return { name: 'development-project', params: { projectId: 'bom-compare' }, query: to.query, replace: true }
        }
      } else {
        const id = to.name === 'bom-preview' ? 'bom-compare' : to.params.projectId
        const project = projects.find(item => item.id === id)
        if (!project || (!to.meta.studio && !project.running)) return { name: 'development', replace: true }
        if (!to.meta.studio && project.debugType === 'session') {
          return { path: '/work/chat', query: { debugSession: project.runtime.draftId } }
        }
        if (to.meta.studio) {
          try { development.enter(project) } catch (error) {
            ElMessage.warning((error as Error).message)
            return { name: 'development', replace: true }
          }
        }
      }
    }
    const admin = store.currentUser.role === 'admin'
    if (!resourceApplicationsEnabled && to.name === 'admin-asset-requests') {
      return { path: organization.adminHome, replace: true }
    }
    if (to.name === 'admin-member-assistant-detail' || to.name === 'admin-member-skill-detail' || to.name === 'admin-member-asset-detail') {
      const member = organization.resourceMemberFor(to.params.memberId)
      if (!member) return { path: organization.adminHome, replace: true }
      const resource = to.name === 'admin-member-asset-detail'
        ? useMemberResourceCatalog(pinia).detailFor(member.id, memberAssetDirectories[to.params.kind as MemberAssetKind], String(to.params.id))
        : to.name === 'admin-member-assistant-detail'
          ? organization.assistantForResourceMember(to.params.id, member.id)
          : organization.skillForResourceMember(to.params.id, member.id)
      if (to.name === 'admin-member-asset-detail' && to.params.kind === 'mcp' && resource) {
        return { name: 'admin-member-resources', params: { id: member.id },
          query: { ...to.query, memberResourceType: 'mcp', inspect: to.params.id }, replace: true }
      }
      if (resource) return true
      return { name: 'admin-member-resources', params: { id: member.id }, query: to.query, replace: true }
    }
    if (to.name === 'personal-assistant-configuration') {
      const originalId = String(to.params.id)
      const id = store.resolveAssistantId(originalId)
      if (id !== originalId) return { name: 'personal-assistant-configuration', params: { id }, query: to.query, replace: true }
      const { section, ...query } = to.query
      if (store.myAssistants.some(item => item.id === id)) {
        return section === 'sharing'
          ? { name: 'personal-assistants', query: { scope: query.scope, q: query.q, sharing: id }, replace: true }
          : true
      }
      if (!store.sharedAssistants.some(item => item.id === id)) {
        return { name: 'personal-assistants', query: { scope: 'shared', q: query.q }, replace: true }
      }
      if (query.view === '1') return true
      return {
        name: 'personal-assistant-configuration', params: { id },
        query: { ...to.query, scope: query.scope === 'own' ? 'shared' : query.scope, view: '1' }, replace: true,
      }
    }
    const assistantDirectory = to.name === 'admin-assistants' || to.name === 'admin-assistant-configuration'
    const skillDirectory = to.name === 'admin-skills' || to.name === 'admin-skill-detail' || to.name === 'admin-skill-configuration'
    if (assistantDirectory || skillDirectory || to.name === 'admin-resources' || to.name === 'admin-capabilities') {
      const id = typeof to.params.id === 'string' ? to.params.id : undefined
      const target = id ? store.sharingTarget(id) : undefined
      if ((target?.kind === 'assistant' || target?.kind === 'skill') && target.item.scope !== 'organization'
        && (!assistantDirectory || target.kind === 'assistant') && (!skillDirectory || target.kind === 'skill')) {
        const directory = target.kind === 'assistant' ? 'admin-assistants' : 'admin-skills'
        const member = organization.resourceMemberFor(target.ownerId)
        if (!member || !organization.canInspectResource(target.kind === 'assistant' ? '助理' : '技能')) return organization.canVisitAdmin(directory)
          ? { name: directory, params: { id: '' }, replace: true } : { path: organization.adminHome, replace: true }
        if (to.query.memberResourceOwner === member.id && (to.name === 'admin-assistant-configuration' || to.name === 'admin-skill-detail')) {
          return { name: target.kind === 'assistant' ? 'admin-member-assistant-detail' : 'admin-member-skill-detail',
            params: { memberId: member.id, id }, query: to.query, replace: true }
        }
        return { name: 'admin-member-resources', params: { id: member.id }, query: {
          memberResourceType: target.kind, memberResourceId: id,
          memberResourceAction: to.query.tab === 'sharing' || to.query.tab === 'members' ? 'permissions' : undefined,
        }, replace: true }
      }
      if ((assistantDirectory || skillDirectory) && to.query.ownership !== undefined) {
        const { ownership: _ownership, ...query } = to.query
        return { path: to.path, query, hash: to.hash, replace: true }
      }
      // 普通技能旧链接与目录卡片共用详情，授权和资源包管理仍在原入口办理。
      if (to.name === 'admin-skills' && target?.kind === 'skill'
        && !['authorization', 'sharing', 'members'].includes(String(to.query.tab))
        && !(admin && packageSource(to.query.returnTo, store.businessAssetImports, 'skills', id))) {
        return { name: 'admin-skill-detail', params: to.params, query: to.query, replace: true }
      }
    }
    if (to.name === 'admin-assistant-configuration') {
      const id = String(to.params.id)
      const item = store.assistants.find(assistant => assistant.id === id)
      if (!organization.canVisitAdmin('admin-assistants')) return { path: organization.adminHome, replace: true }
      return item?.scope === 'organization' ? true : { name: 'admin-assistants', replace: true }
    }
    if (to.name === 'admin-skill-detail') {
      if (!organization.canVisitAdmin('admin-skills')) return { path: organization.adminHome, replace: true }
      return store.resources.some(item => item.id === to.params.id && item.type === '技能' && item.scope === 'organization')
        ? true : { name: 'admin-skills', replace: true }
    }
    if (to.name === 'admin-skill-configuration') {
      const id = String(to.params.id)
      return store.resources.some(item => item.id === id && item.type === '技能' && item.scope === 'organization')
        && store.canEditResourceConfiguration(id) ? true : { path: '/work/resources', query: { type: '技能' }, replace: true }
    }
    if (to.path === '/work/workspace' && to.query.scope !== 'shared') {
      const { folder, file, ...other } = to.query
      if (folder !== undefined && !store.myFolders.some(item => item.id === folder)) {
        return { path: to.path, query: other, replace: true }
      }
      if (file !== undefined && !store.myFiles.some(item => item.id === file && item.folderId === folder)) {
        return { path: to.path, query: { ...other, folder }, replace: true }
      }
    }
    if (to.path.startsWith('/admin')) {
      if (to.name === 'admin-agent-directory' || to.name === 'admin-knowledge') {
        return organization.canVisitAdmin(to.name, String(to.params.directoryId)) || { path: organization.adminHome, replace: true }
      }
      if ((to.name === 'admin-member-resources' || to.name === 'admin-appearance') && !organization.canVisitAdmin(to.name)) {
        return { path: organization.adminHome, replace: true }
      }
      if ((to.name === 'admin-legacy' && !to.params.section)
        || (isAdminRunRoute(String(to.name)) && !organization.canVisitAdmin(String(to.name)))) {
        return { path: organization.adminHome, replace: true }
      }
      if (to.name === 'admin-activity' && organization.canViewRuns) {
        const { kind, ...query } = to.query
        const record = typeof query.record === 'string'
          ? useAdminRuntimeStore(pinia).records.find(item => item.id === query.record) : undefined
        const target = organization.capabilities.find(item => item.id === query.target)
        const resolved = record?.kind ?? adminRunKind(target?.type)
          ?? (kind === 'assistant' || kind === 'workbench' ? kind : undefined)
        if (resolved) return { ...adminRunLocation(resolved, query), replace: true }
        return { name: 'admin-overview', query: { period: query.period, department: query.department }, replace: true }
      }
      if (to.name === 'admin-employees' && !admin && !organization.canViewCapabilities && organization.myEmployeeMaintenance.size) {
        return { name: 'employee-management', params: { id: to.params.id }, replace: true }
      }
      if (organization.canViewCapabilities && typeof to.name === 'string'
        && (Object.hasOwn(adminCatalogs, to.name) || (admin && to.name === 'admin-capabilities'))) {
        const { type, ...query } = to.query
        const item = to.params.id ? organization.capabilities.find(capability => capability.id === to.params.id) : undefined
        let catalog = to.name
        if (item) catalog = catalogForType(item.type)
        else if (catalog === 'admin-resources' && !to.params.id) {
          if (type === 'MCP') catalog = 'admin-connectors'
          else if (type === undefined || ['模型', '技能', '工具', '知识'].includes(String(type))) catalog = catalogForType(type ?? '模型')
        }
        else if (catalog === 'admin-capabilities') catalog = typeof type === 'string' && type ? catalogForType(type) : 'admin-workbenches'
        else if (catalog === 'admin-workbenches' && !to.params.id && type === '组织助理') catalog = 'admin-assistants'
        const keepsType = catalog === 'admin-resources'
        if (catalog !== to.name || (!keepsType && 'type' in to.query)) {
          return { name: catalog, params: to.params, query: keepsType ? to.query : query, replace: true }
        }
      }
      if (to.name === 'admin-workbenches' && organization.canVisitAdmin('admin-workbenches')) {
        const item = store.workbenches.find(item => item.id === to.params.id)
        // Retain the legacy administrator-only editor at its original deep link.
        if (admin && item && to.query.tab === 'configuration') return true
        const authorize = item && ['authorization', 'sharing', 'members'].includes(String(to.query.tab))
        return { name: 'admin-extensions', query: { ...to.query, tab: 'workbench',
          q: item?.name ?? to.query.q, authorization: authorize ? item.id : to.query.authorization }, replace: true }
      }
      if (!admin) {
        if (organization.canVisitAdmin(String(to.name)) && !['admin-members', 'admin-departments'].includes(String(to.name))) return true
        if (!organization.canOpenAdmin) return organization.portalHome
        if (to.name === 'admin-departments' && organization.canVisitAdmin('admin-departments')) return true
        if (to.name === 'admin-members' && organization.canVisitAdmin('admin-members')) {
          const { detail, tab, ...query } = to.query
          if (detail === undefined || organization.visibleMembers.some(member => member.id === detail)) return true
          return { name: 'admin-members', query, replace: true }
        }
        return { path: organization.adminHome, replace: true }
      }

      if (to.name === 'admin-legacy') return { path: organization.adminHome, replace: true }
      return true
    }
    if (to.name === 'employee-directory' && 'tab' in to.query) {
      const name = to.query.tab === 'responsible' && (admin || organization.myEmployeeMaintenance.size)
        ? 'employee-management' : 'employee-directory'
      return { name, query: { q: to.query.q }, replace: true }
    }
    if (to.name === 'employee-management') {
      const id = typeof to.params.id === 'string' ? to.params.id : ''
      const maintenance = organization.myEmployeeMaintenance
      if (id && admin && to.query.from === 'admin') return true
      if (id ? maintenance.has(id) : admin || maintenance.size > 0) return true
      return admin || maintenance.size
        ? { name: 'employee-management', params: { id: '' }, replace: true }
        : { name: 'employee-directory', replace: true }
    }
    if (admin && to.name === 'resource-management') {
      const item = store.resources.find(resource => resource.id === to.params.id)
      if (!item || ['模型', '技能', '工具', '知识'].includes(item.type)) {
        return { name: catalogForType(item?.type ?? '模型'), params: { id: item?.id }, replace: true }
      }
    }
    if (!admin && to.name === 'resource-management') {
      const allowed = organization.capabilities.some(item =>
        !['AI 员工', '组织助理', '工作台'].includes(item.type)
        && (organization.canConfigureCapability(item.id) || organization.canPublishCapability(item.id)),
      )
      if (!allowed) return '/work/resources'
    }
    return true
  })

  return router
}
