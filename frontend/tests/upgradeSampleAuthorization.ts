import assert from 'node:assert/strict'
import type { usePlatformStore } from '@/stores/platform'

/** Exercise the same precondition as the catalog before changing a seeded grant. */
export function upgradeSampleAuthorization(platform: ReturnType<typeof usePlatformStore>, id: string) {
  const bundle = platform.sourceBundleFor(id)
  assert(bundle && platform.needsAuthorizationUpgrade(id), id)
  const members = platform.bundleAuthorizedMemberIds(id)
  assert(!platform.saveResourceAssignments(id, [], 'admin'), id)
  assert.deepEqual(platform.bundleAuthorizedMemberIds(id), members)
  assert(platform.upgradeBundleAuthorization(id, bundle.id, bundle.version, members), id)
  assert(!platform.needsAuthorizationUpgrade(id), id)
}
