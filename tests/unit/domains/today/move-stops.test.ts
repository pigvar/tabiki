import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { insertStop, moveStops } from '@/domains/today/move-stops'
import type { DayPlan, Move, MovableStop } from '@/domains/today/move-stops'
import { mapItem } from '@/domains/trip-data/mappers/item-mapper'
import { parseDay } from '@/lib/trkip-format'

function sampleDay(number: number): readonly MovableStop[] {
  const file = `tests/fixtures/portugal-sample/day-${number}.trkip`
  const { data } = parseDay(readFileSync(file, 'utf8'))
  if (!data) throw new Error(`${file} does not parse.`)
  return data.items.map((item, index) => mapItem(item, `day-${number}`, index))
}

const day4 = sampleDay(4)

function stop(
  id: string,
  time_start?: string,
  time_end?: string,
  more: Partial<MovableStop> = {},
): MovableStop {
  return { id, type: 'activity', sort_order: 0, time_start, time_end, ...more }
}

function skip(stops: readonly MovableStop[], id: string): MovableStop[] {
  return stops.map((item) =>
    item.id === id ? { ...item, skipped: true } : item,
  )
}

const later = (stopId: string, minutes: number): Move => ({
  kind: 'later',
  stopId,
  minutes,
})
const longer = (stopId: string, minutes: number): Move => ({
  kind: 'longer',
  stopId,
  minutes,
})
const after = (stopId: string, afterId: string): Move => ({
  kind: 'after',
  stopId,
  afterId,
})

/** The new times of the stops that move, such as `lunch 13:00-14:00`. */
function times(plan: DayPlan, move: Move): string[] {
  return moveStops(plan, move).changes.map(
    ({ id, time_start = '', time_end = '' }) =>
      `${id} ${time_start}-${time_end}`,
  )
}

describe('the example in section 3 of the design', () => {
  const STAYS = undefined
  const withoutLunch = skip(day4, 'lunch-alfama')
  const columns = [
    moveStops({ stops: day4 }, later('tram-ride', 30)),
    moveStops({ stops: day4 }, later('tram-ride', 60)),
    moveStops({ stops: withoutLunch }, later('tram-ride', 60)),
  ]

  it.each([
    [
      'Tram ride through Alfama',
      'tram-ride',
      ['11:30 - 12:10', '12:00 - 12:40', '12:00 - 12:40'],
    ],
    [
      'Lunch in Alfama',
      'lunch-alfama',
      ['12:30 - 13:30', '13:00 - 14:00', STAYS],
    ],
    ['Oceanário de Lisboa, fixed', 'aquarium', [STAYS, STAYS, STAYS]],
    ['Buy hand-painted tiles', 'tile-shop', [STAYS, STAYS, STAYS]],
  ])('%s', (_row, id, expected) => {
    const actual = columns.map(({ changes }) => {
      const change = changes.find((candidate) => candidate.id === id)
      return change && `${change.time_start} - ${change.time_end}`
    })
    expect(actual).toEqual(expected)
  })

  it('has a clash of about 30 min only when the tram moves by 1 h with lunch', () => {
    expect(columns.map(({ clashes }) => clashes)).toEqual([
      [],
      [{ stopId: 'aquarium', minutesLate: 30 }],
      [],
    ])
  })

  it('offers to skip lunch for the clash', () => {
    expect(columns.map(({ skipToSolve }) => skipToSolve)).toEqual([
      undefined,
      'lunch-alfama',
      undefined,
    ])
  })
})

describe('the rule for the stops after a moved stop', () => {
  it('keeps a gap of up to 30 minutes and shrinks a longer gap to 30', () => {
    const stops = [
      stop('a', '10:00', '11:00'),
      stop('b', '11:10', '12:00'),
      stop('c', '13:00', '14:00'),
      stop('d', '16:00', '17:00'),
    ]
    expect(times({ stops }, later('a', 60))).toEqual([
      'a 11:00-12:00',
      'b 12:10-13:00',
      'c 13:30-14:30',
    ])
  })

  it('does not move the stops before', () => {
    expect(times({ stops: day4 }, later('tile-shop', 15))).toEqual([
      'tile-shop 17:30-18:15',
    ])
  })

  it('ignores any time stops and skipped stops', () => {
    const stops = [
      stop('a', '10:00', '11:00'),
      stop('any'),
      stop('gone', '11:00', '11:30', { skipped: true }),
      stop('b', '12:00', '13:00'),
    ]
    expect(times({ stops }, later('a', 30))).toEqual(['a 10:30-11:30'])
  })

  it('keeps the same overlap', () => {
    const stops = [stop('a', '10:00', '12:00'), stop('b', '11:30', '12:30')]
    expect(times({ stops }, later('a', 30))).toEqual([
      'a 10:30-12:30',
      'b 12:00-13:00',
    ])
  })

  it('looks at a long stop behind a short one', () => {
    const stops = [
      stop('long', '10:00', '14:00'),
      stop('short', '11:00', '12:00'),
      stop('c', '14:30', '15:00'),
    ]
    expect(times({ stops }, later('long', 60))).toEqual([
      'long 11:00-15:00',
      'short 12:00-13:00',
      'c 15:30-16:00',
    ])
  })

  it('sorts the stops by time and does not change the input', () => {
    const stops = [stop('b', '11:00', '12:00'), stop('a', '10:00', '11:00')]
    const copy = structuredClone(stops)
    expect(times({ stops }, later('a', 15))).toEqual([
      'a 10:15-11:15',
      'b 11:15-12:15',
    ])
    expect(stops).toEqual(copy)
  })
})

describe('a missing end time', () => {
  it('uses the duration and changes only the start', () => {
    const stops = [
      stop('a', '10:00', undefined, { duration: 60 }),
      stop('b', '11:10', '12:00'),
    ]
    expect(moveStops({ stops }, later('a', 30)).changes).toEqual([
      { id: 'a', time_start: '10:30' },
      { id: 'b', time_start: '11:40', time_end: '12:30' },
    ])
  })

  it('lets a stop with no known length end at the next stop', () => {
    const stops = [stop('a', '10:00'), stop('b', '12:00', '13:00')]
    expect(times({ stops }, later('a', 90))).toEqual(['a 11:30-'])
    expect(times({ stops }, later('a', 105))).toEqual([
      'a 11:45-',
      'b 12:15-13:15',
    ])
  })
})

describe('a stop past midnight', () => {
  it('has no room when a stop would end after midnight', () => {
    const stops = [
      stop('dinner', '21:00', '22:30'),
      stop('bar', '22:45', '23:45'),
    ]
    expect(moveStops({ stops }, later('dinner', 15))).toMatchObject({
      changes: [{ id: 'dinner' }, { id: 'bar', time_end: '00:00' }],
      noRoom: [],
    })
    expect(moveStops({ stops }, later('dinner', 30))).toMatchObject({
      changes: [{ id: 'dinner' }],
      noRoom: ['bar'],
    })
  })

  it('moves a stop that already ends after midnight until its start reaches midnight', () => {
    const stops = [stop('party', '23:00', '02:00')]
    expect(times({ stops }, later('party', 45))).toEqual(['party 23:45-02:45'])
    expect(moveStops({ stops }, later('party', 60))).toMatchObject({
      changes: [],
      noRoom: ['party'],
    })
  })

  it('has no room for a start at midnight when the end is unknown', () => {
    const stops = [stop('sleep', '23:30')]
    expect(times({ stops }, later('sleep', 15))).toEqual(['sleep 23:45-'])
    expect(moveStops({ stops }, later('sleep', 30)).noRoom).toEqual(['sleep'])
  })
})

describe('fixed stops', () => {
  const plan = (fixed: Partial<MovableStop>, rest?: Partial<DayPlan>) => ({
    stops: [stop('a', '10:00', '11:00'), stop('b', '11:00', '12:00', fixed)],
    ...rest,
  })
  const booking = (type: 'flight' | 'hotel' | 'activity', status = 'pending') =>
    ({
      bookings: new Map([['b', [{ type, status }]]]),
    }) as Partial<DayPlan>

  it.each([
    ['a flight', plan({ category: 'flight' }), true],
    ['a stop with a flight booking', plan({}, booking('flight')), true],
    ['a stop with the mark booked', plan({ booked: true }), true],
    ['a stop with a booking', plan({}, booking('activity')), true],
    [
      'a stop with a cancelled booking',
      plan({}, booking('activity', 'cancelled')),
      false,
    ],
    ['a booked hotel', plan({ type: 'stay', booked: true }), false],
    ['a hotel with a booking', plan({ type: 'stay' }, booking('hotel')), false],
    ['a stop with nothing', plan({}), false],
    [
      'a hotel that the planner fixed',
      plan({ type: 'stay', fixed: true }),
      true,
    ],
    [
      'a flight that the planner released',
      plan({ category: 'flight', fixed: false }),
      false,
    ],
  ])('%s', (_name, day, fixed) => {
    const { clashes, changes } = moveStops(day, later('a', 20))
    expect(clashes).toEqual(fixed ? [{ stopId: 'b', minutesLate: 20 }] : [])
    expect(changes).toHaveLength(fixed ? 1 : 2)
  })

  it('moves a fixed stop when the planner asks for it, and says so', () => {
    const result = moveStops({ stops: day4 }, later('aquarium', 30))
    expect(result).toMatchObject({
      movesFixedStop: true,
      clashes: [],
      changes: [
        { id: 'aquarium', time_start: '14:30', time_end: '17:00' },
        { id: 'tile-shop', time_start: '17:30', time_end: '18:15' },
      ],
    })
    expect(
      moveStops({ stops: day4 }, later('tram-ride', 30)).movesFixedStop,
    ).toBe(false)
  })

  it('offers no stop to skip when one is not enough', () => {
    const stops = [
      stop('a', '10:00', '11:00'),
      stop('b', '11:00', '11:10'),
      stop('c', '11:10', '11:20'),
      stop('train', '11:20', '12:00', { booked: true }),
    ]
    const result = moveStops({ stops }, later('a', 60))
    expect(result.clashes).toEqual([{ stopId: 'train', minutesLate: 60 }])
    expect(result.skipToSolve).toBeUndefined()
  })

  it('offers the stop closest to the clash when each of two is enough', () => {
    const stops = [
      stop('a', '10:00', '11:00'),
      stop('b', '11:00', '12:00'),
      stop('c', '12:00', '13:00'),
      stop('train', '14:00', '15:00', { booked: true }),
    ]
    const result = moveStops({ stops }, later('a', 60))
    expect(result.clashes).toEqual([{ stopId: 'train', minutesLate: 30 }])
    expect(result.skipToSolve).toBe('c')
  })

  it('names each moved train that has no booking', () => {
    const stops = [
      stop('a', '10:00', '11:00'),
      stop('train', '11:00', '12:00', { type: 'transport', category: 'train' }),
      stop('released', '12:00', '13:00', {
        type: 'transport',
        category: 'train',
        booked: true,
        fixed: false,
      }),
    ]
    const result = moveStops({ stops }, later('a', 15))
    expect(result.changes).toHaveLength(3)
    expect(result.checkTimetable).toEqual(['train'])
    expect(moveStops({ stops }, longer('train', 15)).checkTimetable).toEqual([])
  })
})

describe('stay longer', () => {
  it('moves only the end of the stop, then the stops after it', () => {
    const result = moveStops({ stops: day4 }, longer('tram-ride', 30))
    expect(result.changes).toEqual([
      { id: 'tram-ride', time_end: '12:10', duration: 70 },
      { id: 'lunch-alfama', time_start: '12:30', time_end: '13:30' },
    ])
  })

  it('changes the duration when the stop has no end time', () => {
    const stops = [stop('a', '10:00', undefined, { duration: 60 })]
    expect(moveStops({ stops }, longer('a', 15)).changes).toEqual([
      { id: 'a', duration: 75 },
    ])
  })

  it('gives an end to a stop that had none', () => {
    const stops = [stop('a', '10:00'), stop('b', '12:00', '13:00')]
    expect(moveStops({ stops }, longer('a', 15)).changes).toEqual([
      { id: 'a', time_end: '12:15' },
      { id: 'b', time_start: '12:15', time_end: '13:15' },
    ])
  })

  it('does not warn about a fixed time, because the start stays', () => {
    const result = moveStops({ stops: day4 }, longer('aquarium', 15))
    expect(result.movesFixedStop).toBe(false)
  })
})

describe('a new order', () => {
  const day2 = sampleDay(2)

  it('puts the tower after lunch with the gap that was there', () => {
    expect(times({ stops: day2 }, after('belem-tower', 'lunch-belem'))).toEqual(
      ['belem-tower 14:45-15:45', 'maat-visit 16:10-17:55'],
    )
  })

  it('keeps the times of the stops that it passes', () => {
    const { changes } = moveStops(
      { stops: day2 },
      after('custard-tarts', 'maat-visit'),
    )
    expect(changes).toEqual([
      { id: 'custard-tarts', time_start: '17:00', time_end: '17:40' },
    ])
  })

  it('leaves 30 minutes after the last stop of the day', () => {
    const stops = [stop('a', '10:00', '11:00'), stop('b', '12:00', '13:00')]
    expect(times({ stops }, after('a', 'b'))).toEqual(['a 13:30-14:30'])
  })

  it('does not start before the chosen stop ends when the plan overlaps', () => {
    const stops = [
      stop('a', '09:00', '10:00'),
      stop('b', '10:00', '12:00'),
      stop('c', '11:00', '13:00'),
    ]
    expect(times({ stops }, after('a', 'b'))).toEqual([
      'a 12:00-13:00',
      'c 13:00-15:00',
    ])
  })

  it('shows a clash with a fixed stop', () => {
    const result = moveStops({ stops: day4 }, after('castle', 'lunch-alfama'))
    expect(result.changes).toEqual([
      { id: 'castle', time_start: '13:30', time_end: '15:15' },
    ])
    expect(result.clashes).toEqual([{ stopId: 'aquarium', minutesLate: 105 }])
  })
})

describe('a new stop', () => {
  const now = (minutes: number, length = 15) => ({
    id: 'new',
    length,
    at: { minutes, offset: 0 },
  })
  const newTimes = (plan: DayPlan, stop: Parameters<typeof insertStop>[1]) => {
    const { added, changes } = insertStop(plan, stop)
    return [
      `new ${added.time_start}-${added.time_end}`,
      ...changes.map((c) => `${c.id} ${c.time_start}-${c.time_end}`),
    ]
  }

  it('Now: moves the tram and lunch as in the picture of the design', () => {
    const plan = { stops: day4 }
    expect(newTimes(plan, now(10 * 60 + 50))).toEqual([
      'new 10:50-11:05',
      'tram-ride 11:20-12:00',
      'lunch-alfama 12:20-13:20',
    ])
    expect(insertStop(plan, now(10 * 60 + 50)).clashes).toEqual([])
  })

  it('Now: moves nothing when the stop fits', () => {
    expect(newTimes({ stops: day4 }, now(18 * 60 + 5))).toEqual([
      'new 18:05-18:20',
    ])
  })

  it('Now: does not move a stop that already runs', () => {
    expect(newTimes({ stops: day4 }, now(9 * 60 + 30))).toEqual([
      'new 09:30-09:45',
    ])
  })

  it('Now: leaves 30 minutes when no stop comes before', () => {
    const stops = [stop('a', '10:00', '11:00')]
    expect(newTimes({ stops }, now(9 * 60 + 30))).toEqual([
      'new 09:30-09:45',
      'a 10:15-11:15',
    ])
  })

  it('After a stop: starts after the gap that was there', () => {
    const added = { id: 'new', length: 30, afterId: 'tram-ride' }
    expect(newTimes({ stops: day4 }, added)).toEqual([
      'new 12:00-12:30',
      'lunch-alfama 12:50-13:50',
    ])
  })

  it('names a clash and the stop that solves it', () => {
    const added = { id: 'new', length: 60, afterId: 'tram-ride' }
    const result = insertStop({ stops: day4 }, added)
    expect(result.clashes).toEqual([{ stopId: 'aquarium', minutesLate: 50 }])
    expect(result.skipToSolve).toBe('lunch-alfama')
  })

  it('has no room when the new stop itself passes midnight', () => {
    const late = insertStop({ stops: [] }, now(23 * 60 + 50))
    expect(late.noRoom).toEqual(['new'])
    expect(insertStop({ stops: [] }, now(24 * 60)).noRoom).toEqual(['new'])
  })

  it('works on an empty day', () => {
    expect(newTimes({ stops: [] }, now(10 * 60))).toEqual(['new 10:00-10:15'])
  })

  it('refuses a chosen stop without a time', () => {
    const added = { id: 'new', length: 15, afterId: 'nothing' }
    expect(() => insertStop({ stops: day4 }, added)).toThrow(RangeError)
  })
})

describe('a change of time zone on one day', () => {
  const stops = [
    stop('breakfast', '07:00', '08:30'),
    stop('flight', '17:00', '11:00', { category: 'flight' }),
    stop('hotel', '12:00', '12:30', { type: 'stay' }),
  ]
  const TOKYO = 540
  const LOS_ANGELES = -420
  const utcOffsets = new Map([
    ['breakfast', { start: TOKYO, end: TOKYO }],
    ['flight', { start: TOKYO, end: LOS_ANGELES }],
    ['hotel', { start: LOS_ANGELES, end: LOS_ANGELES }],
  ])

  it('keeps the real order when the plane lands at an earlier local time', () => {
    expect(times({ stops, utcOffsets }, later('flight', 45))).toEqual([
      'flight 17:45-11:45',
      'hotel 12:15-12:45',
    ])
  })

  it('does not push a stop in the new zone when breakfast moves', () => {
    expect(moveStops({ stops, utcOffsets }, later('breakfast', 60))).toEqual({
      changes: [{ id: 'breakfast', time_start: '08:00', time_end: '09:30' }],
      clashes: [],
      noRoom: [],
      skipToSolve: undefined,
      movesFixedStop: false,
      checkTimetable: [],
    })
  })
})

describe('a wrong call', () => {
  it.each([
    ['an unknown stop', later('nothing', 30)],
    ['a skipped stop', later('gone', 30)],
    ['a stop without a time', later('any', 30)],
    ['no minutes', later('a', 0)],
    ['a part of a minute', longer('a', 1.5)],
    ['a chosen stop that comes earlier', after('b', 'a')],
    ['the same stop', after('a', 'a')],
  ])('stops with an error: %s', (_name, move) => {
    const stops = [
      stop('a', '10:00', '11:00'),
      stop('b', '12:00', '13:00'),
      stop('any'),
      stop('gone', '14:00', '15:00', { skipped: true }),
    ]
    expect(() => moveStops({ stops }, move)).toThrow(RangeError)
  })
})
