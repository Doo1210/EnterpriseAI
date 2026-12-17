import assert from 'node:assert/strict'

export async function checkGrantDialog(manager) {
  await manager.waitFor()
  assert.doesNotMatch(await manager.textContent(), /撤回全部授权|查看授权来源/)
  assert.equal(await manager.locator('.grant-person[title*="个人授权"], .grant-person[title*="分组 ·"]').count(), 0)
}

export async function stageBatchRevocation(manager) {
  await checkGrantDialog(manager)
  await manager.getByRole('checkbox', { name: '全选可撤回的授权' }).check()
  await manager.getByRole('button', { name: '批量撤回', exact: true }).click()
  await manager.getByRole('button', { name: '保存权限', exact: true }).click()
}
