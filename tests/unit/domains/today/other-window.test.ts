import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import TodayView from '@/domains/today/views/TodayView.vue'
import { DB_KEY } from '@/domains/trip-data/injection-keys'
import { clock } from '@/shared/clock'
import { sampleDevice } from '@test/helpers/backup-device'

const GONE = 'This stop is no longer in the plan.'
let phone: Awaited<ReturnType<typeof sampleDevice>>
let unmount: () => void

const screen = () => document.body.textContent ?? ''
async function tap(name: string): Promise<void> {
  const button = [...document.querySelectorAll('button')].find(
    (candidate) => candidate.textContent?.trim() === name,
  )
  if (!button) throw new Error(`No button ${name}`)
  button.click()
  await flushPromises()
  await vi.waitFor(() => flushPromises())
}

beforeEach(async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(clock, 'now').mockReturnValue(new Date('2027-05-13T09:50:00Z'))
  phone = await sampleDevice()
  const page = { template: '<p />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/trips/:slug/today', name: 'today', component: page },
      { path: '/trips/:slug', name: 'trip-detail', component: page },
      { path: '/b/:slug/:bookingId', name: 'booking-detail', component: page },
    ],
  })
  await router.push('/trips/portugal-sample/today')
  const wrapper = mount(TodayView, {
    attachTo: document.body,
    global: {
      plugins: [router, createPinia()],
      provide: { [DB_KEY as symbol]: phone.db },
      stubs: { SmallMap: true },
    },
  })
  unmount = () => wrapper.unmount()
  await vi.waitFor(() => expect(screen()).toContain('Tram ride'))
})
afterEach(() => {
  unmount()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  phone.sql.close()
})

/** Another window changes the plan after this window read the stops. */
function changeWhileSaving(sql: string): void {
  const execute = phone.db.execute.bind(phone.db)
  let isDone = false
  vi.spyOn(phone.db, 'execute').mockImplementation(async (query, params) => {
    const rows = await execute(query, params)
    if (!isDone && query.includes('JOIN days')) {
      isDone = true
      phone.sql.exec(sql)
    }
    return rows
  })
}

describe('another window changes the stop of an open sheet', () => {
  it('closes the sheet and says that a deleted stop is gone', async () => {
    await tap('Later')
    changeWhileSaving("DELETE FROM items WHERE id = 'tram-ride'")
    await tap('Save new times')
    await vi.waitFor(() => expect(screen()).toContain(GONE))
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(screen()).toContain('Lunch in Alfama')
    expect(screen()).not.toContain('Tram ride')
  })

  it('closes the sheet of a stop that lost its time', async () => {
    await tap('Later')
    changeWhileSaving(
      "UPDATE items SET time_start = NULL WHERE id = 'tram-ride'",
    )
    await tap('Save new times')
    await vi.waitFor(() =>
      expect(screen()).toContain('This stop changed in another window.'),
    )
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('says the same when the one tap of Skip meets a deleted stop', async () => {
    changeWhileSaving("DELETE FROM items WHERE id = 'tram-ride'")
    await tap('Skip')
    await vi.waitFor(() => expect(screen()).toContain(GONE))
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('keeps the sheet open when another stop changed', async () => {
    await tap('Later')
    changeWhileSaving("UPDATE items SET name = 'New' WHERE id = 'castle'")
    await tap('Save new times')
    await vi.waitFor(() =>
      expect(screen()).toContain('The plan changed in another window.'),
    )
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })
})
