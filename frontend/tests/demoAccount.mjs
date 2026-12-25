// Both the portal and the admin header open the same prototype-only picker.
export async function switchDemoAccount(page, name) {
  await page.getByRole('button', { name: '用户菜单', exact: true }).click()
  await page.getByRole('button', { name: '切换账号', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '切换账号', exact: true })
  await dialog.waitFor()
  const account = dialog.getByText(name, { exact: true })
  if (!await account.count()) await dialog.getByLabel('搜索演示账号').fill(name)
  await account.click()
  await dialog.waitFor({ state: 'hidden' })
  await page.locator('.account-button[title="' + name + '"]').waitFor()
}
