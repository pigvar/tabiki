<script setup lang="ts">
import { computed, ref } from 'vue'
import FieldIcon from '@/shared/ui/FieldIcon.vue'
import type { Move } from '../move-stops'
import { laterStops, previewMove } from '../quick-change-plan'
import type { PreparedChange } from '../quick-change-plan'
import type { TodayTrip } from '../timeline'
import type { StopCard } from '../today-screen'
import NewTimes from './NewTimes.vue'
import TodaySheet from './TodaySheet.vue'

const props = defineProps<{
  trip: TodayTrip
  stop: StopCard
  kind: 'later' | 'longer'
  phoneZone: string
  busy: boolean
  error?: string
}>()
const emit = defineEmits<{ save: [change: PreparedChange]; close: [] }>()

/** The last text is short, so that all four fit in one line at 360 px. */
const CHOICES = [
  { value: 15, text: '15 min' },
  { value: 30, text: '30 min' },
  { value: 60, text: '1 h' },
  { value: 90, text: '1 h 30' },
]
const minutes = ref(30)
const afterId = ref<string>()
const choosesOrder = ref(false)

/** Another window can delete the chosen stop. The delay then counts again. */
const validAfterId = computed(() =>
  others.value.some(({ id }) => id === afterId.value)
    ? afterId.value
    : undefined,
)
const move = computed<Move>(() =>
  validAfterId.value
    ? { kind: 'after', stopId: props.stop.id, afterId: validAfterId.value }
    : { kind: props.kind, stopId: props.stop.id, minutes: minutes.value },
)
const preview = computed(() =>
  previewMove(props.trip, move.value, props.phoneZone),
)
const others = computed(() =>
  props.kind === 'later'
    ? laterStops(props.trip, props.stop.id, props.phoneZone)
    : [],
)

function chooseDelay(choice: number): void {
  minutes.value = choice
  afterId.value = undefined
}
function chooseOrder(id: string): void {
  afterId.value = id
  choosesOrder.value = false
}
function save(): void {
  const { change, savedText } = preview.value
  if (change && savedText) emit('save', { change, savedText })
}
</script>

<template>
  <TodaySheet :title="stop.name" @close="emit('close')">
    <p v-if="preview.warning" class="today-move__warning">
      {{ preview.warning }}
    </p>
    <p id="today-move-label" class="today-sheet__label">
      {{ kind === 'later' ? 'Start later by' : 'Stay longer by' }}
    </p>
    <div class="today-chips" role="group" aria-labelledby="today-move-label">
      <button
        v-for="{ value, text } in CHOICES"
        :key="value"
        type="button"
        class="today-chip"
        :aria-pressed="!validAfterId && minutes === value"
        @click="chooseDelay(value)"
      >
        {{ text }}
      </button>
    </div>

    <template v-if="others.length > 0">
      <button
        type="button"
        class="today-more"
        :aria-expanded="choosesOrder"
        @click="choosesOrder = !choosesOrder"
      >
        After another stop
        <FieldIcon :name="choosesOrder ? 'up' : 'down'" />
      </button>
      <ul v-if="choosesOrder">
        <li v-for="other in others" :key="other.id">
          <button
            type="button"
            class="today-row"
            @click="chooseOrder(other.id)"
          >
            <span class="today-row__time">{{ other.start }}</span>
            <span class="today-row__name">
              <bdi>{{ other.name }}</bdi>
            </span>
          </button>
        </li>
      </ul>
    </template>

    <NewTimes :rows="preview.rows" :problem="preview.problem" :error="error" />

    <div class="today-actions">
      <button
        v-if="preview.solution"
        type="button"
        class="today-button today-button--main"
        :disabled="busy"
        @click="emit('save', preview.solution)"
      >
        {{ preview.solution.button }}
      </button>
      <button
        v-if="preview.change"
        type="button"
        class="today-button"
        :class="{ 'today-button--main': !preview.problem }"
        :disabled="busy"
        @click="save"
      >
        {{ preview.problem ? 'Save anyway' : 'Save new times' }}
      </button>
      <button
        type="button"
        class="today-button"
        :class="{ 'today-button--wide': !preview.problem }"
        @click="emit('close')"
      >
        Cancel
      </button>
    </div>
  </TodaySheet>
</template>
