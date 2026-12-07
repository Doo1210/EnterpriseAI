import { makeSampleOrganizationDepartments } from './organizationDepartmentSample'
import type { PlatformState, User } from './platform'

const sampleVersion = 1
export const organizationUserSamplePrefix = 'sample-user-'

const departmentUsers: Record<string, readonly (readonly [name: string, title: string])[]> = {
  'department-hq': [['何明远', '经营分析专员'], ['顾清和', '总经办专员']],
  'department-corporate': [['江婉宁', '综合事务主管'], ['陆景初', '制度运营专员']],
  'department-hr': [['沈若琪', '招聘专员'], ['程一诺', '员工关系专员']],
  'department-admin-services': [['唐嘉乐', '行政专员'], ['谢安禾', '档案专员']],
  'department-finance': [['梁思宁', '会计'], ['罗文博', '预算专员'], ['苏芮', '财务分析师']],
  'department-delivery': [['郑奕辰', '交付平台主管'], ['叶子涵', '产品运营专员'], ['陶明舒', '交付协调专员']],
  'department-product': [['陈亦航', '产品经理'], ['黄雨桐', '研发工程师'], ['许知礼', '测试工程师']],
  'department-design': [['杜思远', '电气设计工程师'], ['孟青禾', '结构设计工程师'], ['方若岚', '设计评审专员']],
  'department-projects': [['赵启明', '项目经理'], ['吴佳音', '交付工程师'], ['徐嘉木', '项目文控专员']],
  'department-customer': [['许书语', '客户运营主管'], ['白景川', '市场分析专员']],
  'department-sales': [['高妍', '市场拓展专员'], ['彭亦可', '渠道专员']],
  'department-service': [['韩沐阳', '售后协调专员'], ['夏雨薇', '客户服务专员'], ['贺景瑞', '现场服务工程师']],
  'department-operations': [['俞向晨', '运营主管'], ['汪星禾', '流程专员']],
  'department-procurement': [['严嘉树', '采购专员'], ['朱诗怡', '投标专员']],
  'department-quality': [['邓文轩', '质量工程师'], ['孔雨晴', '验收专员']],
}

export function addOrganizationUserSamples(state: Pick<PlatformState, 'users' | 'organizationDepartments' | 'organizationUserSampleVersion'>) {
  if (state.organizationUserSampleVersion >= sampleVersion) return false

  const ids = new Set(state.users.map(user => user.id))
  const loginNames = new Set(state.users.map(user => (user.loginName ?? user.id).toLowerCase()))
  const memberCounts = new Map<string, number>()
  for (const user of state.users) {
    if (user.departmentId && user.status !== 'disabled') {
      memberCounts.set(user.departmentId, (memberCounts.get(user.departmentId) ?? 0) + 1)
    }
  }

  for (const example of makeSampleOrganizationDepartments()) {
    const candidates = departmentUsers[example.id]
    const department = state.organizationDepartments.find(item => item.id === example.id)
      ?? state.organizationDepartments.find(item => item.name === example.name)
    if (!department || !candidates) continue

    let count = memberCounts.get(department.id) ?? 0
    for (const [index, [name, title]] of candidates.entries()) {
      if (count >= candidates.length) break
      const id = `${organizationUserSamplePrefix}${example.id.slice('department-'.length)}-${index + 1}`
      if (ids.has(id) || loginNames.has(id)) continue
      const user: User = {
        id, loginName: id, name, title, initials: name[0]!, role: 'member', status: 'active',
        departmentId: department.id, department: department.name,
      }
      state.users.push(user)
      ids.add(id)
      loginNames.add(id)
      count++
    }
    memberCounts.set(department.id, count)
  }
  state.organizationUserSampleVersion = sampleVersion
  return true
}
