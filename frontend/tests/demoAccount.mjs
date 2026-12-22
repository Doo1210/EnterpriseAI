// Both the portal and the admin header open the same prototype-only picker.
export async function switchDemoAccount(page, name) {
  await page.getByRole('button', { name: '用户菜单', exact: true }).click()
  await page.getByRole('button', { name: '切换账号', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '切换账号', exact: true })
  await dialog.getByText(name, { exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  await page.locator('.account-button[title="' + name + '"]').waitFor()
}
