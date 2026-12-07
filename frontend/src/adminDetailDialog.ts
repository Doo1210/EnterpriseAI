import { computed } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'

type OrganizationList = 'admin-members' | 'admin-roles' | 'admin-groups'

export function adminDetailLocation(name: OrganizationList, id: string, query: LocationQueryRaw = {}) {
  return { name, query: { ...query, detail: id } }
}

export function useAdminDetailDialog() {
  const route = useRoute()
  const router = useRouter()
  const detailId = computed(() => typeof route.query.detail === 'string' ? route.query.detail : '')

  function showDetail(id: string) {
    void router.replace({ query: { ...route.query, detail: id, tab: undefined } })
  }

  function closeDetail() {
    void router.replace({ query: { ...route.query, detail: undefined, tab: undefined } })
  }

  return { detailId, showDetail, closeDetail }
}
