<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { phoneTimeZone } from '@/shared/clock'
import FieldIcon from '@/shared/ui/FieldIcon.vue'
import { addContextOf } from '../add-stop-plan'
import AddStopSheet from '../components/AddStopSheet.vue'
import ChangeBar from '../components/ChangeBar.vue'
import DetailsSheet from '../components/DetailsSheet.vue'
import MoveSheet from '../components/MoveSheet.vue'
import NextStop from '../components/NextStop.vue'
import SmallMap from '../components/SmallMap.vue'
import type { StopAction } from '../components/StopActions.vue'
import StopList from '../components/StopList.vue'
import StopSheet from '../components/StopSheet.vue'
import TodaySheet from '../components/TodaySheet.vue'
import { useNow } from '../composables/use-now'
import { useQuickChanges } from '../composables/use-quick-changes'
import { useAddStopStore } from '../stores/add-stop-store'
import { useSavedTrip } from '../composables/use-saved-trip'
import { describeToday } from '../today-screen'
import {
  canMove,
  fixChange,
  skipChange,
  unskipChange,
} from '../quick-change-plan'
import type { PreparedChange } from '../quick-change-plan'
import type { StopCard } from '../today-screen'
import '../components/today.css'

const { params } = useRoute()
const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug

const { saved, reload } = useSavedTrip(slug)
const now = useNow()
const trip = computed(() =>
  saved.value.status === 'ready' ? saved.value.trip : undefined,
)
const phoneZone = computed(() => (now.value ? phoneTimeZone() : ''))
const screen = computed(
  () => trip.value && describeToday(trip.value, now.value, phoneZone.value),
)

/** One sheet is open at a time. */
type Sheet =
  | { readonly kind: 'notes' }
  | {
      readonly kind: 'stop' | 'later' | 'longer' | 'details'
      readonly stop: StopCard
    }
const sheet = ref<Sheet>()

const changes = useQuickChanges({
  tripId: slug,
  date: () => screen.value?.date,
  reload,
})
const { bar, busy, error, lastChange } = changes

// The plus button belongs to the tab bar, so a store connects both.
const addStop = useAddStopStore()
const addContext = computed(
  () => trip.value && addContextOf(trip.value, now.value, phoneZone.value),
)
watch(addContext, (context) => (addStop.isPossible = context !== undefined), {
  immediate: true,
})
onUnmounted(() => addStop.close())

function open(next: Sheet | undefined): void {
  changes.clearError()
  addStop.isOpen = false
  sheet.value = next
}

/** Another window can change the stop of the open sheet. This runs before Vue
    draws the sheet again, so the sheet never sees a stop that is gone. */
watch(trip, (current) => {
  const shown = sheet.value
  if (!current || !shown || shown.kind === 'notes' || !shown.stop.hasItem)
    return
  const { id } = shown.stop
  if (!current.items.some((item) => item.id === id)) {
    open(undefined)
    changes.tell('This stop is no longer in the plan.')
  } else if (
    (shown.kind === 'later' || shown.kind === 'longer') &&
    !canMove(current, id)
  ) {
    open(undefined)
    changes.tell('This stop changed in another window.')
  }
})

/** A failure keeps the sheet open, so that its text explains the reason. */
async function save(prepared: PreparedChange, stop?: StopCard): Promise<void> {
  const isSaved = await changes.save(prepared)
  const isGone = trip.value?.items.every((item) => item.id !== stop?.id)
  if (isSaved) open(undefined)
  else if (stop && isGone) changes.tell('This stop is no longer in the plan.')
  else if (!sheet.value && stop) sheet.value = { kind: 'stop', stop }
}

function act(action: StopAction, stop: StopCard): void {
  if (!trip.value) return
  if (action === 'skip') void save(skipChange(trip.value, stop.id), stop)
  else if (action === 'unskip') {
    void save(unskipChange(trip.value, stop.id), stop)
  } else open({ kind: action, stop })
}

function setFixed(stop: StopCard, isFixed: boolean): void {
  if (trip.value) void save(fixChange(trip.value, stop.id, isFixed), stop)
}
</script>

<template>
  <div v-if="screen" class="today">
    <header class="today__top">
      <h1 class="today__day">{{ screen.day }}</h1>
      <RouterLink
        class="today__plan"
        :to="{
          name: 'trip-detail',
          params: { slug },
          query: { day: 'today' },
        }"
      >
        Plan
        <FieldIcon name="next" />
      </RouterLink>
    </header>

    <div class="today__body">
      <button
        v-for="{ label, stop } in screen.current"
        :key="stop.id"
        type="button"
        class="today-current"
        aria-haspopup="dialog"
        @click="open({ kind: 'stop', stop })"
      >
        <span>
          {{ label }}
          <bdi class="today-current__name">{{ stop.name }}</bdi>
          <span v-if="stop.booking?.code" class="today-current__code">
            {{ stop.booking.code }}
          </span>
        </span>
        <FieldIcon name="next" />
      </button>

      <p v-if="screen.headline" class="today__headline">
        {{ screen.headline }}
      </p>
      <NextStop
        v-if="screen.next"
        :key="screen.next.id"
        :label="screen.label"
        :stop="screen.next"
        :slug="slug"
        :notes-title="screen.notes?.title"
        :busy="busy"
        :offers-to-add="screen.isEmpty && addStop.isPossible"
        @add="addStop.isOpen = true"
        @open-notes="open({ kind: 'notes' })"
        @act="act($event, screen.next)"
      />
      <button
        v-if="!screen.next && screen.isEmpty && addStop.isPossible"
        type="button"
        class="today-button"
        aria-haspopup="dialog"
        @click="addStop.isOpen = true"
      >
        Add a stop today
      </button>
      <RouterLink
        v-if="!screen.next"
        class="today-link"
        :to="{ name: 'trip-detail', params: { slug } }"
      >
        See the whole trip
      </RouterLink>
      <SmallMap
        v-if="screen.next"
        :next="screen.next"
        :current="screen.current[0]?.stop"
        :slug="slug"
      />
      <StopList
        v-for="list in screen.lists"
        :key="list.title"
        :list="list"
        @open="open({ kind: 'stop', stop: $event })"
      />
      <p v-if="lastChange && !bar" class="today-last">
        <span>Last change: {{ lastChange }}.</span>
        <button
          type="button"
          class="today-link"
          :disabled="busy"
          @click="changes.undo()"
        >
          Undo
        </button>
      </p>
    </div>

    <p v-if="screen.zoneNote" class="today__foot">{{ screen.zoneNote }}</p>

    <ChangeBar v-if="bar" :bar="bar" :busy="busy" @undo="changes.undo()" />

    <StopSheet
      v-if="sheet?.kind === 'stop'"
      :stop="sheet.stop"
      :slug="slug"
      :busy="busy"
      :error="error"
      @close="open(undefined)"
      @act="act($event, sheet.stop)"
      @fix="setFixed(sheet.stop, $event)"
    />
    <MoveSheet
      v-if="trip && (sheet?.kind === 'later' || sheet?.kind === 'longer')"
      :trip="trip"
      :stop="sheet.stop"
      :kind="sheet.kind"
      :phone-zone="phoneZone"
      :busy="busy"
      :error="error"
      @close="open(undefined)"
      @save="save"
    />
    <DetailsSheet
      v-if="trip && sheet?.kind === 'details'"
      :trip="trip"
      :stop="sheet.stop"
      :busy="busy"
      :error="error"
      @close="open(undefined)"
      @save="save"
    />
    <AddStopSheet
      v-if="trip && addContext && addStop.isOpen"
      :trip="trip"
      :context="addContext"
      :busy="busy"
      :error="error"
      @close="open(undefined)"
      @save="save"
    />
    <TodaySheet
      v-if="sheet?.kind === 'notes' && screen.notes"
      :title="screen.notes.title"
      @close="open(undefined)"
    >
      <p class="today-sheet__notes" tabindex="0">{{ screen.notes.text }}</p>
    </TodaySheet>
  </div>

  <div v-else-if="saved.status === 'loading'" class="today" aria-busy="true" />
  <div v-else class="today today__error" role="alert">
    <h1>This trip did not open</h1>
    <p v-if="saved.status === 'missing'">
      A link opens only a trip that is saved on this device.
    </p>
    <p v-else>
      The app could not read the trip. Close the app and open it again.
    </p>
    <RouterLink class="today-button" to="/">See all trips</RouterLink>
  </div>
</template>
