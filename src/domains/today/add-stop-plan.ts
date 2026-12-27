import type { PersistedItem } from '@/domains/itinerary/models/persisted'
import { localTime, utcOffset } from '@/shared/clock'
import { insertStop } from './move-stops'
import type { DayWithNewStop, NewStop } from './move-stops'
import { findNextStop } from './next-stop'
import {
  countStops,
  dayPlanOf,
  nameOf,
  problemOf,
  rowsOf,
  withoutStop,
} from './quick-change-plan'
import type { Day, MovePreview } from './quick-change-plan'
import { resolveZones } from './time-zones'
import type { TodayTrip } from './timeline'

export type NewStopMoment = 'now' | 'after' | 'any'

export interface NewStopInput {
  readonly id: string
  readonly name: string
  /** Text only, so that it also works with no signal. */
  readonly place: string
  readonly moment: NewStopMoment
  readonly minutes: number
}

/** The day that gets the new stop, and what the choices need. */
export interface AddContext {
  readonly dayId: string
  readonly day: Day
  /** Minutes since midnight at the place, rounded up to five. */
  readonly now: number
  readonly offset: number
  /** The next stop, if it is today and has a time. */
  readonly after?: { readonly id: string; readonly name: string }
}

const ROUND_TO = 5

/** Gives nothing on a date without a day in the plan, such as before the trip. */
export function addContextOf(
  trip: TodayTrip,
  now: Date,
  phoneZone: string,
): AddContext | undefined {
  const view = findNextStop(trip, now, phoneZone)
  const today = trip.days.find((day) => day.date === view.date)
  if (!today) return undefined
  const next =
    view.next?.date === view.date && view.next.item && view.next.start
      ? view.next
      : undefined
  const zone =
    (view.current.at(0) ?? next)?.zone ??
    resolveZones(trip, phoneZone).days.get(today.id)?.end ??
    phoneZone
  const [hours, minutes] = localTime(now, zone).split(':').map(Number)
  return {
    dayId: today.id,
    day: dayPlanOf(trip, today.id, phoneZone),
    now: Math.ceil((hours * 60 + minutes) / ROUND_TO) * ROUND_TO,
    offset: utcOffset(now, zone),
    after: next && { id: next.id, name: next.name },
  }
}

/** Calculates a new stop and the words of its sheet. It stores nothing. */
export function previewAdd(
  trip: TodayTrip,
  input: NewStopInput,
  context: AddContext,
): MovePreview {
  const name = input.name.trim()
  const label = `${name} added`
  const placed = placeOf(input, context)
  if (!placed) {
    const added = [toItem(input, context)]
    return {
      rows: [],
      change: name ? { label, changed: [], added } : undefined,
      savedText: `${name} is in the plan.`,
    }
  }

  const { day } = context
  const result = insertStop(day.plan, placed)
  const nameFor = (id: string): string =>
    id === input.id ? name || 'The new stop' : nameOf(trip, id)
  const problem = problemOf(result, nameFor)
  const rows = [
    {
      id: input.id,
      name: nameFor(input.id),
      from: result.added.time_start,
      isNew: true,
    },
    ...rowsOf(day, result),
  ]
  if (!name || problem?.kind === 'no-room') return { rows, problem }
  return {
    rows,
    problem,
    change: {
      label,
      changed: result.changes,
      added: [toItem(input, context, result.added)],
    },
    savedText: savedText(name, result),
    solution: solutionOf(trip, input, context, result),
  }
}

function solutionOf(
  trip: TodayTrip,
  input: NewStopInput,
  context: AddContext,
  { pinned, skipToSolve: skipId }: DayWithNewStop,
): MovePreview['solution'] {
  if (!skipId) return undefined
  const name = input.name.trim()
  const skipped = nameOf(trip, skipId)
  const result = insertStop(withoutStop(context.day.plan, skipId), pinned)
  return {
    button: `Skip ${skipped}`,
    change: {
      label: `${name} added, ${skipped} skipped`,
      changed: [...result.changes, { id: skipId, skipped: true }],
      added: [toItem(input, context, result.added)],
    },
    savedText: `${savedText(name, result)} 1 skipped.`,
  }
}

function placeOf(
  { id, minutes: length, moment }: NewStopInput,
  { now, offset, after }: AddContext,
): NewStop | undefined {
  if (moment === 'any') return undefined
  return moment === 'after' && after
    ? { id, length, afterId: after.id }
    : { id, length, at: { minutes: now, offset } }
}

function toItem(
  { id, name, place, minutes }: NewStopInput,
  { dayId, day }: AddContext,
  times: Partial<DayWithNewStop['added']> = {},
): PersistedItem {
  const text = place.trim()
  return {
    id,
    day_id: dayId,
    type: 'activity',
    name: name.trim(),
    ...times,
    duration: minutes,
    ...(text ? { location: { name: text } } : {}),
    sort_order: day.plan.stops.length,
  }
}

function savedText(name: string, { changes }: DayWithNewStop): string {
  const moved = changes.length
  return moved > 0
    ? `${name} is in the plan. ${countStops(moved)} moved.`
    : `${name} is in the plan.`
}
