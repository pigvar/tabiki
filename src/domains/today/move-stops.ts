import { clockTime, MINUTES_PER_DAY, toBlocks } from './day-minutes'
import type { Block, MovableStop, StopOffsets } from './day-minutes'
import { hasBooking, isFixedStop } from './fixed-stops'
import type { StopBookingState } from './fixed-stops'

export type { MovableStop, StopOffsets } from './day-minutes'

export interface DayPlan {
  /** The stops of one day. */
  readonly stops: readonly MovableStop[]
  /** The linked bookings of each stop, by the ID of the stop. */
  readonly bookings?: ReadonlyMap<string, readonly StopBookingState[]>
  /** Needed only when the zone changes on this day. */
  readonly utcOffsets?: ReadonlyMap<string, StopOffsets>
}

/** `later` moves the stop, `longer` moves its end, `after` changes the order. */
export type Move =
  | {
      readonly kind: 'later' | 'longer'
      readonly stopId: string
      readonly minutes: number
    }
  | {
      readonly kind: 'after'
      readonly stopId: string
      readonly afterId: string
    }

/** Only the fields that change. */
export interface StopChange {
  readonly id: string
  readonly time_start?: string
  readonly time_end?: string
  readonly duration?: number
}

export interface Clash {
  readonly stopId: string
  readonly minutesLate: number
}

export interface MovedDay {
  readonly changes: readonly StopChange[]
  /** The fixed stops that the person reaches too late. */
  readonly clashes: readonly Clash[]
  /** The stops that would pass midnight. Do not save while one is left. */
  readonly noRoom: readonly string[]
  /** The stop that solves every clash when the planner skips it. */
  readonly skipToSolve?: string
  /** True when the planner moves the start of a fixed stop. */
  readonly movesFixedStop: boolean
  /** The moved trains without a booking. */
  readonly checkTimetable: readonly string[]
}

/** A stop that the planner adds now, or behind another stop of the day. */
export type NewStop = {
  readonly id: string
  /** In minutes. */
  readonly length: number
} & (
  | {
      /** The minutes since midnight on a clock with this UTC offset. */
      readonly at: { readonly minutes: number; readonly offset: number }
      readonly afterId?: undefined
    }
  | { readonly afterId: string; readonly at?: undefined }
)

export interface DayWithNewStop extends MovedDay {
  readonly added: { readonly time_start: string; readonly time_end: string }
  /** The same place in the day, also after another stop leaves it. */
  readonly pinned: NewStop
}

interface Placed {
  readonly block: Block
  readonly start: number
  readonly end: number
  /** The end in the old plan. Gaps to the later stops count from here. */
  readonly oldEnd: number
  readonly smallestGap: number
}

interface Cascade {
  readonly placed: readonly Placed[]
  readonly clashes: readonly Clash[]
}

/** A gap up to this length is often the way to the next stop, so it stays. */
const GAP_TO_KEEP = 30

/** Moves one stop of a day. Section 3 of the F6.2 design holds the rules. */
export function moveStops(plan: DayPlan, move: Move): MovedDay {
  const result = moveOnce(plan, move)
  const calculate = (day: DayPlan) => moveOnce(day, move)
  const skipToSolve = findSkipIn(plan, result, calculate, move.stopId)
  return { ...result, skipToSolve }
}

/** Adds a stop. The stops after it follow the same rule as after a delay. */
export function insertStop(plan: DayPlan, stop: NewStop): DayWithNewStop {
  const result = insertOnce(plan, stop)
  const skipToSolve = findSkipIn(plan, result, (day) =>
    insertOnce(day, result.pinned),
  )
  return { ...result, skipToSolve }
}

function insertOnce(plan: DayPlan, stop: NewStop): DayWithNewStop {
  const blocks = toBlocks(plan.stops, plan.utcOffsets)
  const { first, rest } = placeNewStop(blocks, stop)
  const { changes, noRoom, ...others } = resultOf(plan, first, rest)
  const offset = first.block.offsets.start
  const lastEnd = MINUTES_PER_DAY - offset
  const fits = first.start < lastEnd && first.end <= lastEnd
  return {
    ...others,
    changes: changes.filter(({ id }) => id !== stop.id),
    noRoom: [
      ...(fits ? [] : [stop.id]),
      ...noRoom.filter((id) => id !== stop.id),
    ],
    movesFixedStop: false,
    pinned: {
      id: stop.id,
      length: stop.length,
      at: { minutes: first.start + offset, offset },
    },
    added: {
      time_start: clockTime(first.start, offset),
      time_end: clockTime(first.end, offset),
    },
  }
}

/** The gap before the later stops counts from the stop that comes before. */
function placeNewStop(
  blocks: readonly Block[],
  { id, length, at, afterId }: NewStop,
): { readonly first: Placed; readonly rest: readonly Block[] } {
  const chosen = blocks.findIndex(({ stop }) => stop.id === afterId)
  if (afterId !== undefined && chosen < 0) {
    throw new RangeError(`Stop ${afterId} has no time on this day.`)
  }
  const wanted = at && at.minutes - at.offset
  const firstLater = blocks.findIndex(({ start }) => start >= (wanted ?? 0))
  const next =
    wanted === undefined
      ? chosen + 1
      : firstLater < 0
        ? blocks.length
        : firstLater
  const oldEnd = next > 0 ? effectiveEnd(blocks, next - 1) : -Infinity
  const rest = blocks.slice(next)
  const start = wanted ?? oldEnd + gapAfter(oldEnd, rest)
  const offset = at?.offset ?? blocks[chosen].offsets.end
  const block: Block = {
    stop: { id, type: 'activity', sort_order: 0 },
    start,
    end: start + length,
    isOpen: false,
    offsets: { start: offset, end: offset },
  }
  return {
    first: { block, start, end: block.end, oldEnd, smallestGap: 0 },
    rest,
  }
}

function moveOnce(plan: DayPlan, move: Move): MovedDay {
  const blocks = toBlocks(plan.stops, plan.utcOffsets)
  const { first, rest } = placeMovedStop(blocks, move)
  const { movesFixedStop, ...result } = resultOf(plan, first, rest)
  return {
    ...result,
    movesFixedStop: move.kind !== 'longer' && movesFixedStop,
  }
}

function resultOf(
  plan: DayPlan,
  first: Placed,
  rest: readonly Block[],
): MovedDay {
  const bookingsOf = ({ stop }: Block): readonly StopBookingState[] =>
    plan.bookings?.get(stop.id) ?? []
  const isFixed = (block: Block): boolean =>
    isFixedStop(block.stop, bookingsOf(block))

  const { placed, clashes } = pushLaterStops(first, rest, isFixed)
  const moved = placed.filter(
    ({ block, start, end }) =>
      start !== block.start || (block === first.block && end !== block.end),
  )
  const withRoom = moved.filter(hasRoom)
  return {
    changes: withRoom.map(toChange),
    clashes,
    noRoom: moved.filter((stop) => !hasRoom(stop)).map(idOf),
    movesFixedStop: isFixed(first.block),
    checkTimetable: withRoom
      .filter(({ block, start }) => {
        const isTrain = block.stop.category === 'train'
        const hasNoBooking = !hasBooking(block.stop, bookingsOf(block))
        return isTrain && hasNoBooking && start !== block.start
      })
      .map(idOf),
  }
}

/** Walks through the later stops in order. Each moves by the smallest time that fits. */
function pushLaterStops(
  first: Placed,
  rest: readonly Block[],
  isFixed: (block: Block) => boolean,
): Cascade {
  return rest.reduce<Cascade>(
    ({ placed, clashes }, block) => {
      const earliest = Math.max(
        ...placed.map((stop) => earliestAfter(stop, block)),
      )
      const minutesLate = Math.max(0, earliest - block.start)
      const shift = isFixed(block) ? 0 : minutesLate
      const isClash = minutesLate > shift
      return {
        placed: [...placed, shifted(block, shift)],
        clashes: isClash
          ? [...clashes, { stopId: block.stop.id, minutesLate }]
          : clashes,
      }
    },
    { placed: [first], clashes: [] },
  )
}

function earliestAfter(
  { end, oldEnd, smallestGap }: Placed,
  next: Block,
): number {
  const gap = Math.min(next.start - oldEnd, GAP_TO_KEEP)
  return end + Math.max(gap, smallestGap)
}

/** A negative gap is an overlap in the plan, and the overlap stays the same. */
function shifted(block: Block, minutes: number): Placed {
  return {
    block,
    start: block.start + minutes,
    end: block.end + minutes,
    oldEnd: block.end,
    smallestGap: Number.NEGATIVE_INFINITY,
  }
}

function placeMovedStop(
  blocks: readonly Block[],
  move: Move,
): { readonly first: Placed; readonly rest: readonly Block[] } {
  const index = blocks.findIndex(({ stop }) => stop.id === move.stopId)
  const block = blocks.at(index)
  if (index < 0 || !block) {
    throw new RangeError(`Stop ${move.stopId} has no time on this day.`)
  }
  if (move.kind === 'after') return placeAfter(blocks, index, move.afterId)
  if (!Number.isInteger(move.minutes) || move.minutes <= 0) {
    throw new RangeError('The delay must be a whole number of minutes above 0.')
  }

  const rest = blocks.slice(index + 1)
  if (move.kind === 'later')
    return { first: shifted(block, move.minutes), rest }
  const oldEnd = effectiveEnd(blocks, index)
  const first = { ...shifted(block, 0), oldEnd, end: oldEnd + move.minutes }
  return { first, rest }
}

/** The stop takes the place behind the chosen stop, with the same gap on both sides. */
function placeAfter(
  blocks: readonly Block[],
  index: number,
  afterId: string,
): { readonly first: Placed; readonly rest: readonly Block[] } {
  const chosen = blocks.findIndex(({ stop }) => stop.id === afterId)
  if (chosen <= index) {
    throw new RangeError(`Stop ${afterId} does not come later on this day.`)
  }
  const block = blocks[index]
  const chosenEnd = effectiveEnd(blocks, chosen)
  const rest = blocks.slice(chosen + 1)
  const start = chosenEnd + gapAfter(chosenEnd, rest)
  const end = start + block.end - block.start
  return {
    first: { block, start, end, oldEnd: chosenEnd, smallestGap: 0 },
    rest,
  }
}

/** The gap that was there, up to 30 minutes. */
function gapAfter(end: number, rest: readonly Block[]): number {
  const oldGap = (rest.at(0)?.start ?? Infinity) - end
  return Math.max(0, Math.min(oldGap, GAP_TO_KEEP))
}

/** A stop with no known length ends at the next stop, or at midnight. */
function effectiveEnd(blocks: readonly Block[], index: number): number {
  const block = blocks[index]
  if (!block.isOpen) return block.end
  const next = blocks.slice(index + 1).find(({ start }) => start > block.start)
  return next?.start ?? MINUTES_PER_DAY - block.offsets.start
}

/** A stop that ends after midnight in the plan can still move until midnight. */
function hasRoom({ block, start, end }: Placed): boolean {
  const { offsets } = block
  const passedMidnight = block.end + offsets.end > MINUTES_PER_DAY
  return (
    start + offsets.start < MINUTES_PER_DAY &&
    (passedMidnight || end + offsets.end <= MINUTES_PER_DAY)
  )
}

function toChange({ block, start, end, oldEnd }: Placed): StopChange {
  const { stop, offsets, isOpen } = block
  const startMoves = start !== block.start
  const endTime = clockTime(end, offsets.end)
  if (startMoves) {
    return {
      id: stop.id,
      time_start: clockTime(start, offsets.start),
      ...(stop.time_end ? { time_end: endTime } : {}),
    }
  }
  return {
    id: stop.id,
    ...(stop.time_end || isOpen ? { time_end: endTime } : {}),
    ...(stop.duration ? { duration: stop.duration + end - oldEnd } : {}),
  }
}

/** The movable stop closest to the clash whose skip leaves no problem. */
function findSkipIn(
  plan: DayPlan,
  { clashes, changes }: MovedDay,
  calculate: (plan: DayPlan) => MovedDay,
  movedId?: string,
): string | undefined {
  if (clashes.length === 0) return undefined
  return changes
    .map(({ id }) => id)
    .filter((id) => id !== movedId)
    .reverse()
    .find((id) => {
      const stops = plan.stops.map((stop) =>
        stop.id === id ? { ...stop, skipped: true } : stop,
      )
      const result = calculate({ ...plan, stops })
      return result.clashes.length === 0 && result.noRoom.length === 0
    })
}

function idOf({ block }: Placed): string {
  return block.stop.id
}
