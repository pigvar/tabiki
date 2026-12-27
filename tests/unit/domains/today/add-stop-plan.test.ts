import { describe, expect, it } from 'vitest'
import { addContextOf, previewAdd } from '@/domains/today/add-stop-plan'
import type { NewStopInput } from '@/domains/today/add-stop-plan'
import { instantAt } from '@/shared/clock'
import { itemsOfDay, removeItems, sampleTrip } from '@test/helpers/sample-trip'

const LISBON = 'Europe/Lisbon'
const PHONE = 'Asia/Singapore'
const sample = sampleTrip()

function contextAt(time: string, trip = sample, date = '2027-05-13') {
  return addContextOf(trip, instantAt(date, time, LISBON), PHONE)
}
function preview(input: Partial<NewStopInput>, time = '10:48', trip = sample) {
  const context = contextAt(time, trip)
  if (!context) throw new Error('No day for a new stop')
  return previewAdd(
    trip,
    {
      id: 'new-1',
      name: 'Pharmacy',
      place: '',
      moment: 'now',
      minutes: 15,
      ...input,
    },
    context,
  )
}

describe('the moments of a new stop in section 3 of the design', () => {
  it('Now: now, rounded up to five minutes', () => {
    const { rows, change, savedText } = preview({})
    expect(rows.map(({ name, from, to }) => [name, from, to])).toEqual([
      ['Pharmacy', '10:50', undefined],
      ['Tram ride through Alfama', '11:00', '11:20'],
      ['Lunch in Alfama', '12:00', '12:20'],
      ['Oceanário de Lisboa, fixed', '14:00', undefined],
    ])
    expect(change?.label).toBe('Pharmacy added')
    expect(change?.added?.[0]).toMatchObject({
      id: 'new-1',
      name: 'Pharmacy',
      type: 'activity',
      time_start: '10:50',
      time_end: '11:05',
      duration: 15,
      sort_order: 6,
    })
    expect(savedText).toBe('Pharmacy is in the plan. 2 stops moved.')
  })

  it('After the tram: its end, and the gap that was there', () => {
    expect(contextAt('10:48')?.after).toEqual({
      id: 'tram-ride',
      name: 'Tram ride through Alfama',
    })
    const { change } = preview({ moment: 'after' })
    expect(change?.added?.[0]).toMatchObject({
      time_start: '12:00',
      time_end: '12:15',
    })
  })

  it('Any time: no time, and nothing moves', () => {
    const { rows, change, savedText } = preview({ moment: 'any' })
    expect(rows).toEqual([])
    expect(change?.changed).toEqual([])
    expect(change?.added?.[0]).not.toHaveProperty('time_start')
    expect(change?.added?.[0]).toMatchObject({ duration: 15 })
    expect(savedText).toBe('Pharmacy is in the plan.')
  })
})

describe('a new stop', () => {
  it('uses the clock of the place and not of the phone', () => {
    const { change } = preview({}, '18:01')
    expect(change?.added?.[0]?.time_start).toBe('18:05')
  })

  it('takes the place as text', () => {
    const { change } = preview({ place: ' Rua do Exemplo 3 ' })
    expect(change?.added?.[0]?.location).toEqual({ name: 'Rua do Exemplo 3' })
    expect(preview({}).change?.added?.[0]).not.toHaveProperty('location')
  })

  it('needs a name', () => {
    const { change, rows } = preview({ name: '  ' })
    expect(change).toBeUndefined()
    expect(rows[0]).toMatchObject({ name: 'The new stop', isNew: true })
  })

  it('names a clash and offers the stop to skip', () => {
    const { problem, solution } = preview({ moment: 'after', minutes: 60 })
    expect(problem?.text).toBe(
      'You reach Oceanário de Lisboa about 50 min late. Its time is fixed.',
    )
    expect(solution).toMatchObject({
      button: 'Skip Lunch in Alfama',
      change: {
        label: 'Pharmacy added, Lunch in Alfama skipped',
        // The skip of lunch must not move the new stop.
        added: [{ time_start: '12:00', time_end: '13:00' }],
        changed: [{ id: 'lunch-alfama', skipped: true }],
      },
    })
  })

  it('has no room shortly before midnight', () => {
    const { problem, change } = preview({}, '23:50')
    expect(problem).toEqual({
      kind: 'no-room',
      text: 'No room today. Pharmacy would end after midnight.',
    })
    expect(change).toBeUndefined()
  })

  it('fits into a day with no plan', () => {
    const trip = removeItems(sample, itemsOfDay(sample, '2027-05-13'))
    expect(contextAt('10:00', trip)?.after).toBeUndefined()
    const { change } = preview({}, '10:00', trip)
    expect(change?.added?.[0]).toMatchObject({
      time_start: '10:00',
      sort_order: 0,
    })
  })

  it('has no place before the trip, after it, and behind a stop of tomorrow', () => {
    expect(contextAt('12:00', sample, '2027-05-08')).toBeUndefined()
    expect(contextAt('12:00', sample, '2027-05-18')).toBeUndefined()
    expect(contextAt('22:40')?.after).toBeUndefined()
  })
})
