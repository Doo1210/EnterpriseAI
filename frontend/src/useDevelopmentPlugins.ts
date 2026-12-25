import { computed } from 'vue'
import { useDevelopmentStore, type Project } from './stores/development'
import { usePlatformStore } from './stores/platform'
import { useOrganizationAdminStore } from './stores/organizationAdmin'
import { pluginTypes } from './pluginProjects'

// 不写入正式目录、成员授权或个人开关。切换账号时只展示该成员正在调试的项目。
export function useDevelopmentPlugins() {
  const development = useDevelopmentStore()
  const platform = usePlatformStore()
  const organization = useOrganizationAdminStore()
  return computed(() => organization.canOpenDevelopment
    ? development.forMember(platform.currentUser.id).projects.filter(p => p.running && p.debug.debugging)
    : [])
}
export function matchesProject(p: Project, query: string) {
  return [p.name,p.description,pluginTypes[p.debugType].name,p.bundle].join(' ').toLowerCase()
    .includes(query.trim().toLowerCase())
}
export function debugLabel(p: Project) {
  return p.debugRelease ? '版本调试' : '开发版'
}
