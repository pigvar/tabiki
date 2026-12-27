import { inject, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { DB_KEY } from '@/domains/trip-data/injection-keys'
import { useActiveTripStore } from '../stores/active-trip-store'
import { isNewVisit, rememberVisit } from '../visit'

/** A page or a dialog where the person can lose what they typed. */
const OPEN_FORM = 'form, textarea, [role="dialog"], dialog[open]'

const FIRST_READ_AFTER_MS = 1000

/**
 * Keeps the Today tab right while the app is open, and opens Today when the
 * person comes back after a long time. Only the frame of the app uses it.
 */
export function useActiveTrip(): ReturnType<typeof useActiveTripStore> {
  const db = inject(DB_KEY, undefined)
  const route = useRoute()
  const router = useRouter()
  const activeTrip = useActiveTripStore()

  async function comeBack(): Promise<void> {
    const wasAway = isNewVisit()
    rememberVisit()
    if (db) await activeTrip.refresh(db)
    const { slug } = activeTrip
    const isBusy =
      route.name === 'today' ||
      route.name === 'import' ||
      document.querySelector(OPEN_FORM) !== null
    if (wasAway && slug && !isBusy) {
      await router.push({ name: 'today', params: { slug } })
    }
  }
  function onVisibility(): void {
    if (document.visibilityState === 'visible') void comeBack()
    else rememberVisit()
  }

  // An import or a new date on the trip page can start or end the period.
  watch(
    () => route.path,
    () => db && void activeTrip.refresh(db),
  )
  // The first page reads its own data first. All reads share one queue.
  let firstRead: ReturnType<typeof setTimeout> | undefined
  onMounted(() => {
    firstRead = setTimeout(() => {
      if (db) void activeTrip.refresh(db)
    }, FIRST_READ_AFTER_MS)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', rememberVisit)
  })
  onUnmounted(() => {
    clearTimeout(firstRead)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', rememberVisit)
  })
  return activeTrip
}
