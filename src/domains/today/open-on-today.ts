import type { Router } from 'vue-router'
import type { ISqliteAdapter } from '@/shared/db/SqliteAdapter'
import { useActiveTripStore } from './stores/active-trip-store'
import { isNewVisit, rememberVisit } from './visit'

/**
 * Opens Today before the app shows its first page. A person who follows a link
 * to another page stays on that page. The start then does not wait for the
 * trips, and the frame of the app reads them a moment later.
 */
export async function openOnToday(
  router: Router,
  db: ISqliteAdapter,
): Promise<void> {
  await router.isReady()
  const openedTheApp = router.currentRoute.value.name === 'trips'
  const isStart = openedTheApp && isNewVisit()
  rememberVisit()
  if (!isStart) return

  const activeTrip = useActiveTripStore()
  await activeTrip.refresh(db)
  if (activeTrip.slug) {
    await router.replace({ name: 'today', params: { slug: activeTrip.slug } })
  }
}
