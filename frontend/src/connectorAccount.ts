import type { AdminConnection } from '@/stores/organizationAdminData'

export type ConnectorProvider = 'feishu' | 'wecom' | 'dingtalk' | 'meeting' | 'oauth' | 'credential'

export interface MemberConnectorAccount {
  enabled: boolean
  prepared?: boolean
  // 退出或换绑后仍可在助理中关闭原先随认证生效的默认项，不保存原账号。
  previouslyConnected?: boolean
  app?: string
  identity?: string
  problem?: 'expired' | 'offline'
}

export const connectorPrerequisites: Partial<Record<ConnectorProvider, string>> = {
  feishu: '飞书命令行工具 lark-cli',
  wecom: '企业微信配套技能',
  dingtalk: '钉钉命令行工具 dws 和配套技能',
  meeting: '腾讯会议配套技能',
}

export function personalConnectorEnabled(connection: AdminConnection, memberId: string) {
  return connection.memberAccounts?.[memberId]?.enabled ?? !connection.accountProvider
}

// 组织接入、个人插件开关、本人认证分别校验。组织 MCP 的入口与凭据规则由 MCP 目录管理。
export function personalConnectorIssue(connection: AdminConnection, memberId: string) {
  if (connection.type === '模型' || connection.type === 'MCP') return ''
  if (!personalConnectorEnabled(connection, memberId)) return '请先在「资源 → 连接插件」开启此连接插件。'
  const account = connection.memberAccounts?.[memberId]
  if (connection.accountProvider && connectorPrerequisites[connection.accountProvider] && !account?.prepared) {
    return '连接插件依赖尚未就绪，请在「资源 → 连接插件」完成准备。'
  }
  if (account?.problem === 'offline') return '暂时无法连接，请在「资源 → 连接插件」重试。'
  if (account?.problem === 'expired') return '授权已过期，请在「资源 → 连接插件」重新连接。'
  if (connection.credentialMode !== 'member' || connection.memberCredentialRefs?.[memberId]) return ''
  if (connection.accountProvider === 'feishu') return account?.app
    ? '已关联飞书应用，请在「资源 → 连接插件」登录飞书账号。'
    : '请先在「资源 → 连接插件」关联飞书应用并登录。'
  if (connection.accountProvider === 'wecom') return '请在「资源 → 连接插件」扫码绑定机器人。'
  return connection.accountProvider && connection.accountProvider !== 'credential'
    ? '请在「资源 → 连接插件」连接本人账号。' : '请在「资源 → 连接插件」绑定本人凭据。'
}
