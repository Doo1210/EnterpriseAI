import type { OrganizationDepartment } from './organizationAdminData'

export const organizationDepartmentSampleVersion = 1

const departments: OrganizationDepartment[] = [
  { id: 'department-hq', name: '企业总部' },
  { id: 'department-corporate', name: '综合管理部', parentId: 'department-hq' },
  { id: 'department-hr', name: '人力资源组', parentId: 'department-corporate' },
  { id: 'department-admin-services', name: '行政支持组', parentId: 'department-corporate' },
  { id: 'department-finance', name: '财务部', parentId: 'department-hq' },
  { id: 'department-delivery', name: '产品与交付中心', parentId: 'department-hq', leaderId: 'lin' },
  { id: 'department-product', name: '产品研发部', parentId: 'department-delivery' },
  { id: 'department-design', name: '设计部', parentId: 'department-delivery' },
  { id: 'department-projects', name: '项目交付部', parentId: 'department-delivery' },
  { id: 'department-customer', name: '市场与客户中心', parentId: 'department-hq' },
  { id: 'department-sales', name: '市场拓展部', parentId: 'department-customer' },
  { id: 'department-service', name: '客户服务部', parentId: 'department-customer', leaderId: 'song' },
  { id: 'department-operations', name: '运营中心', parentId: 'department-hq' },
  { id: 'department-procurement', name: '采购与招投标部', parentId: 'department-operations' },
  { id: 'department-quality', name: '质量管理部', parentId: 'department-operations' },
]

export function makeSampleOrganizationDepartments() {
  return departments.map(department => ({ ...department }))
}

export function upgradeSampleOrganizationDepartments(saved: OrganizationDepartment[]) {
  const legacyNames = new Map([['department-delivery', '产品与交付'], ['department-service', '客户服务']])
  const sampleIds = new Map<string, string>()
  for (const example of makeSampleOrganizationDepartments()) {
    const parentId = example.parentId ? sampleIds.get(example.parentId) ?? example.parentId : undefined
    const sameName = saved.find(department => department.name === example.name)
    const current = saved.find(department => department.id === example.id) ?? sameName
    sampleIds.set(example.id, current?.id ?? example.id)
    if (!current) {
      // Existing browser data owns member responsibilities, even for departments restored from a sample.
      saved.push({ id: example.id, name: example.name, parentId })
      continue
    }
    if (current.name === legacyNames.get(current.id)) {
      if (!sameName) current.name = example.name
      if (!current.parentId && parentId) {
        const ancestors = new Set([current.id])
        let ancestor: string | undefined = parentId
        while (ancestor && !ancestors.has(ancestor)) {
          ancestors.add(ancestor)
          ancestor = saved.find(department => department.id === ancestor)?.parentId
        }
        if (!ancestor) current.parentId = parentId
      }
    }
  }
}
