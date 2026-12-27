import { computed, inject, onUnmounted, ref, shallowRef, watch } from 'vue'
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import { DB_KEY } from '@/domains/trip-data/injection-keys'
import { storageAdvice } from '@/shared/db/storage-full'
import { logger } from '@/shared/logger'
import type { PreparedChange } from '../quick-change-plan'
import {
  PlanChangedError,
  PlanSnapshotRepository,
} from '../repositories/PlanSnapshotRepository'
import { QuickChangeService } from '../services/QuickChangeService'

export interface QuickChanges {
  /** The large bar. It goes away by itself. */
  readonly bar: Readonly<ShallowRef<ChangeBar | undefined>>
  /** The label of the change that Undo takes back today, also after a restart. */
  readonly lastChange: Readonly<Ref<string | undefined>>
  /** Why the last save failed. The open sheet shows it. */
  readonly error: Readonly<Ref<string | undefined>>
  readonly busy: ComputedRef<boolean>
  save(prepared: PreparedChange): Promise<boolean>
  undo(): Promise<void>
  clearError(): void
  /** Shows a short text in the bar, without Undo. */
  tell(text: string): void
}

export interface ChangeBar {
  readonly text: string
  readonly canUndo: boolean
}

interface Options {
  readonly tripId: string
  /** The date of today in the trip. Undo ends with this day. */
  readonly date: () => string | undefined
  readonly reload: () => Promise<void>
}

const BAR_MS = 10_000

/** Saves the quick changes of the Today screen and takes the last one back. */
export function useQuickChanges(options: Options): QuickChanges {
  const { tripId, date, reload } = options
  const db = inject(DB_KEY, undefined)
  const service = db && new QuickChangeService(new PlanSnapshotRepository(db))
  const bar = shallowRef<ChangeBar>()
  const lastChange = ref<string>()
  const error = ref<string>()
  const running = ref(0)
  let timer: ReturnType<typeof setTimeout> | undefined
  onUnmounted(() => clearTimeout(timer))

  function show(text: string, canUndo: boolean): void {
    clearTimeout(timer)
    bar.value = { text, canUndo }
    timer = setTimeout(() => (bar.value = undefined), BAR_MS)
  }

  async function readLastChange(): Promise<void> {
    const today = date()
    lastChange.value =
      service && today ? await service.lastChange(tripId, today) : undefined
  }
  watch(
    date,
    () => {
      readLastChange().catch((reason: unknown) => {
        logger.error('[today] the last change was not read', reason)
      })
    },
    { immediate: true },
  )

  async function run(write: () => Promise<void>): Promise<boolean> {
    error.value = undefined
    running.value += 1
    try {
      await write()
      await reload()
      await readLastChange()
      return true
    } catch (reason) {
      logger.error('[today] the change was not saved', reason)
      if (reason instanceof PlanChangedError) await reload()
      error.value =
        reason instanceof PlanChangedError
          ? 'The plan changed in another window. Check the times and try again.'
          : (storageAdvice(reason) ??
            'Tabiki could not save the change. Try again.')
      return false
    } finally {
      running.value -= 1
    }
  }

  return {
    bar,
    lastChange,
    error,
    busy: computed(() => running.value > 0),
    clearError: () => (error.value = undefined),
    tell: (text) => show(text, false),
    save: ({ change, savedText }) =>
      run(async () => {
        const today = date()
        if (!service || !today) throw new Error('The trip is not open.')
        await service.save({ ...change, tripId, date: today })
        show(savedText, true)
      }),
    async undo() {
      const isDone = await run(async () => {
        const today = date()
        if (!service || !today) throw new Error('The trip is not open.')
        const result = await service.undo(tripId, today)
        if (result === 'changed') {
          show('The plan changed after this. Undo is not possible.', false)
        } else if (result === 'undone') show('The change is undone.', false)
      })
      if (!isDone && error.value) show(error.value, true)
    },
  }
}
