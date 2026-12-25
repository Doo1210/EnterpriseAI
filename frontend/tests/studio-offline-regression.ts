import assert from 'node:assert/strict'
import { strFromU8, unzipSync } from 'fflate'
import { createPinia, setActivePinia } from 'pinia'
import { readPluginDelivery } from '@/pluginPackage'
import { displayPath, useDevelopmentStore } from '@/stores/development'
import { buildOfflinePackage } from '@/studioOffline'
import type { StudioRelease } from '@/studioReleases'

setActivePinia(createPinia())
const store = useDevelopmentStore()
const [project, cad] = store.forMember('lin').projects

async function checkPackage({ snapshot }: StudioRelease) {
  const file = buildOfflinePackage(snapshot)
  assert.equal(file.name, snapshot.bundle + '-v' + snapshot.version + '.zip')
  assert.equal(file.type, 'application/zip')
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()))
  const manifest = strFromU8(files['bundle.json'])
  assert.equal(manifest, snapshot.artifact)
  const delivery = readPluginDelivery(manifest)
  assert('id' in delivery)
  assert.equal(delivery.id, snapshot.bundle)
  assert.equal(delivery.version, snapshot.version)
  const metadata = JSON.parse(strFromU8(files['release.json']))
  assert.equal(metadata.tag, 'v' + snapshot.version)
  assert.equal(metadata.type, snapshot.type)
  assert.equal(metadata.note, snapshot.note)
  assert(files[metadata.entry] && files['README.txt'])
  assert.deepEqual(Object.keys(files).sort(), [
    'README.txt', 'bundle.json', 'dist/src/display.json', 'dist/src/index.js', 'release.json',
    ...(snapshot.bom ? ['dist/src/compare.js', 'dist/src/validate.js'] : []),
  ].sort())
  return JSON.parse(strFromU8(files['dist/src/display.json']))
}

for (const item of [...project.releases, ...cad.releases]) {
  const before = item.status
  const display = await checkPackage(item)
  if (item.snapshot.bom) assert.equal(display.allowExport, item.snapshot.version === '1.3.0')
  assert.equal(item.status, before)
}

const original = project.source['src/index.ts']
const manifest = project.source['manifest.json']
project.source['src/index.ts'] = "import './missing'"
await assert.rejects(store.createVersion(project, 'workbench', '1.3.1', '交付测试'), /missing/)
assert.equal(project.source['manifest.json'], manifest)
assert.equal(project.releases.length, 3)
project.source['src/index.ts'] = original
project.source['.env'] = 'PRIVATE=testing'
project.source['src/customer.json'] = '{"internal":true}'
await store.createVersion(project, 'workbench', '1.3.1', '交付测试')
const latest = project.releases[0]
const zip = buildOfflinePackage(latest.snapshot)
assert.equal(latest.status, '未提交')
project.source['src/index.ts'] = 'export const next = 2'
project.source[displayPath] = '{}'
store.submitVersion(project, latest)
assert.equal(latest.status, '已提交')
assert.equal(buildOfflinePackage(latest.snapshot), zip)
assert.equal((await checkPackage(latest)).allowExport, true)
await checkPackage(project.releases[1])
console.log('已验证离线包、清单预检、版本隔离、构建失败重试、提交后下载和历史版本。')
