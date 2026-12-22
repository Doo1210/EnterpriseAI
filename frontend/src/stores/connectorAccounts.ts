import { defineStore } from 'pinia'
import { shallowReactive, watchEffect } from 'vue'
import { connectorPrerequisites, personalConnectorEnabled, type ConnectorProvider, type MemberConnectorAccount } from '@/connectorAccount'
import { makeId, usePlatformStore } from './platform'
import type { AdminConnection } from './organizationAdminData'

type Operation = 'check' | 'link' | 'login'
interface Attempt {
  id: string
  memberId: string
  connection: AdminConnection
  operation: Operation
  choices: string[]
}
const keyFor = (id: string, memberId: string) => JSON.stringify([id, memberId])

function demoChoices(provider: ConnectorProvider, operation: Operation) {
  if (operation === 'check') return []
  if (operation === 'link') return ['办公助理应用', '项目协作应用']
  if (provider === 'wecom') return ['办公机器人 · bot_01', '项目机器人 · bot_02']
  if (provider === 'dingtalk') return ['总部组织', '项目组织']
  if (provider === 'oauth') return ['默认工作区', '项目工作区']
  return []
}

// 模拟个人 dsh 持有进行中的授权。关闭授权页、切换路由均可回来继续，迟到的回调不能完成另一笔授权。
export const useConnectorAccountsStore = defineStore('connector-accounts', () => {
  const platform = usePlatformStore()
  const attempts = shallowReactive(new Map<string, Attempt>())
  const failures = shallowReactive(new Map<string, string>())

  function usable(connection: AdminConnection, memberId: string) {
    if (!platform.organizationConnections.includes(connection) || connection.type === '模型' || connection.type === 'MCP') return false
    const access = platform.connectorAccess(connection.id, memberId)
    return access.hasUsePermission && access.ready && (connection.credentialMode !== 'organization' || access.hasCredential)
  }

  watchEffect(() => {
    for (const [key, { connection, memberId }] of attempts) {
      if (!usable(connection, memberId) || !personalConnectorEnabled(connection, memberId)) attempts.delete(key)
    }
  }, { flush: 'sync' })

  function inspect(id: string) {
    const connection = platform.organizationConnections.find(item => item.id === id)
    const memberId = platform.currentUser.id
    if (!connection || !usable(connection, memberId)) return
    const key = keyFor(id, memberId)
    const account = connection.memberAccounts?.[memberId]
    const enabled = personalConnectorEnabled(connection, memberId)
    const provider = connection.credentialMode === 'member' ? connection.accountProvider ?? 'credential' : undefined
    const prerequisite = provider && !account?.prepared ? connectorPrerequisites[provider] : undefined
    const connected = !prerequisite && !account?.problem && !!connection.memberCredentialRefs?.[memberId]
    const pending = attempts.get(key)
    const status = !enabled ? '已关闭' : pending?.operation === 'check' ? '检查中' : pending ? '连接中'
      : prerequisite || account?.problem === 'offline' ? '暂不可用' : account?.problem === 'expired' ? '需重新连接'
        : connected && provider === 'wecom' ? '已授权' : connected || !provider ? '已连接' : provider === 'credential' ? '待绑定' : '未连接'
    return { key, memberId, connection, enabled, provider, connected, status, pending, prerequisite,
      app: account?.app, identity: account?.identity, error: failures.get(key) }
  }

  function settings(connection: AdminConnection, memberId: string): MemberConnectorAccount {
    connection.memberAccounts ??= {}
    connection.memberAccounts[memberId] ??= { enabled: personalConnectorEnabled(connection, memberId) }
    return connection.memberAccounts[memberId]!
  }

  function setEnabled(id: string, enabled: boolean) {
    const view = inspect(id)
    if (!view || view.enabled === enabled) return false
    failures.delete(view.key)
    settings(view.connection, view.memberId).enabled = enabled
    if (enabled && view.provider && view.provider !== 'credential') check(id)
    return true
  }

  function start(id: string, operation: Operation) {
    const view = inspect(id)
    if (!view?.enabled || view.pending || !view.provider || view.provider === 'credential') return
    if (operation === 'link' && view.provider !== 'feishu') return
    if (operation !== 'check' && view.status === '暂不可用') return
    if (operation === 'login' && view.provider === 'feishu' && !view.app) return
    const attempt = { id: makeId('account'), memberId: view.memberId, connection: view.connection, operation,
      choices: demoChoices(view.provider, operation) }
    failures.delete(view.key)
    attempts.set(view.key, attempt)
    return attempt
  }

  function check(id: string, retry = false) {
    const attempt = start(id, 'check')
    if (!attempt) return
    const { connection, memberId } = attempt
    const key = keyFor(id, memberId)
    const preparing = !!inspect(id)?.prerequisite
    setTimeout(() => {
      if (attempts.get(key) !== attempt) return
      attempts.delete(key)
      if (!usable(connection, memberId)) return
      const account = settings(connection, memberId)
      if (preparing) account.prepared = true
      if (retry && account.problem === 'offline') delete account.problem
    }, preparing ? 1200 : 550)
  }

  function cancel(id: string, attemptId: string) {
    const view = inspect(id)
    if (!view || view.pending?.id !== attemptId || (view.pending.operation === 'check' && !view.prerequisite)) return false
    return attempts.delete(view.key)
  }

  function complete(id: string, attemptId: string, outcome: 'accept' | 'reject', alternate = false) {
    const view = inspect(id)
    if (!view?.enabled || !view.provider || view.pending?.id !== attemptId || view.pending.operation === 'check') return false
    const { connection, memberId, provider, key } = view
    attempts.delete(key)
    if (outcome === 'reject') {
      failures.set(key, '授权未完成，请重试。' + (view.connected ? '原连接仍可使用。' : ''))
      return true
    }
    const account = settings(connection, memberId)
    const choice = view.pending.choices[alternate ? 1 : 0]
    if (view.pending.operation === 'link') {
      account.app = choice
      delete connection.memberCredentialRefs?.[memberId]
      delete account.identity
      return true
    }
    account.identity = provider === 'wecom' ? choice : [platform.currentUser.name, choice].filter(Boolean).join(' · ')
    account.previouslyConnected = true
    delete account.problem
    connection.memberCredentialRefs ??= {}
    connection.memberCredentialRefs[memberId] = makeId('demo-member-credential')
    return true
  }

  function signOut(id: string) {
    const view = inspect(id)
    if (!view?.enabled || !view.provider || !view.connected || view.pending || view.provider === 'wecom') return false
    delete view.connection.memberCredentialRefs?.[view.memberId]
    delete settings(view.connection, view.memberId).identity
    failures.delete(view.key)
    return true
  }

  return { inspect, setEnabled, retry: (id: string) => check(id, true),
    begin: (id: string, operation: 'link' | 'login') => start(id, operation), cancel, complete, signOut }
})

export type ConnectorView = NonNullable<ReturnType<ReturnType<typeof useConnectorAccountsStore>['inspect']>>
