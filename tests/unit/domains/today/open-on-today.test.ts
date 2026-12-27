import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { openOnToday } from '@/domains/today/open-on-today'
import { clock } from '@/shared/clock'
import { sampleDevice } from '@test/helpers/backup-device'

const page = { template: '<p />' }
let phone: Awaited<ReturnType<typeof sampleDevice>>

/** Starts the app at an address and gives the page and the number of reads. */
async function start(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'trips', component: page },
      { path: '/settings', name: 'settings', component: page },
      { path: '/trips/:slug/today', name: 'today', component: page },
    ],
  })
  void router.push(path)
  const read = vi.spyOn(phone.db, 'execute')
  await openOnToday(router, phone.db)
  return {
    path: router.currentRoute.value.path,
    reads: read.mock.calls.length,
  }
}

beforeEach(async () => {
  setActivePinia(createPinia())
  sessionStorage.clear()
  vi.spyOn(clock, 'now').mockReturnValue(new Date('2027-05-13T11:00:00Z'))
  phone = await sampleDevice()
  phone.sql.exec("DELETE FROM trips WHERE id = 'second'")
})
afterEach(() => {
  vi.restoreAllMocks()
  phone.sql.close()
})

describe('the start of the app during a trip', () => {
  it('opens Today when the person opens the app itself', async () => {
    const { path, reads } = await start('/')
    expect(path).toBe('/trips/portugal-sample/today')
    expect(reads).toBeGreaterThan(0)
  })

  it('does not hold up a link to another page with a read', async () => {
    expect(await start('/settings')).toEqual({ path: '/settings', reads: 0 })
  })

  it('does not hold up a reload during a visit with a read', async () => {
    await start('/settings')
    expect(await start('/')).toEqual({ path: '/', reads: 0 })
  })
})
