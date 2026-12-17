import { sampleDxf } from '@/components/etDrawing'
import type { PlatformState } from './platform'

export const cadExtensionId = 'cad-drawing'
export const cadSampleName = 'demo-panel.dxf'

export function addCadSample(state: PlatformState) {
  const id = cadExtensionId
  const packageId = 'plugin-cad-drawing'
  const version = '1.4.2'
  const description = '在会话右侧栏查看 DXF 图纸、框选图元，配合助理分析和拆分图纸。'
  state.organizationPlugins.push({
    id: packageId, name: 'CAD 图纸插件', description, source: '标准插件库（演示）', deliveryType: 'Bundle',
    version, versions: [version], authorizedVersion: version, enabled: true, loadStatus: '已加载',
    capabilityIds: [id], dependencyIds: [], plugins: [
      { id: 'cad-service', name: '图纸解析与拆分', requires: [] },
      { id: 'cad-viewer', name: '会话侧栏查看器', requires: ['cad-service'] },
    ],
  })
  state.organizationExtensions.push({
    id, name: 'CAD 图纸', description, kind: 'extension', type: '会话扩展', enabled: true, defaultEnabled: false,
    deployment: { kind: 'plugin', packageId },
  })
  const recipients = ['lin', 'zhou']
  state.organizationExtensionGrants[id] = recipients.map(id => ({ subject: 'member', id, permission: 'use' }))
  const content = sampleDxf()
  for (const userId of recipients) {
    state.files.push({ id: 'cad-demo-' + userId, userId, name: cadSampleName, source: 'sample', type: 'text',
      content, size: new Blob([content]).size, updatedAt: '2026-12-17T09:00:00+08:00' })
  }
}
