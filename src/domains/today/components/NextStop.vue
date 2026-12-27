<script setup lang="ts">
import FieldIcon from '@/shared/ui/FieldIcon.vue'
import type { StopCard } from '../today-screen'
import BookingLine from './BookingLine.vue'
import MapsButton from './MapsButton.vue'
import StopActions from './StopActions.vue'
import type { StopAction } from './StopActions.vue'

defineProps<{
  label?: string
  stop: StopCard
  slug: string
  /** Missing on a day without notes. */
  notesTitle?: string
  busy: boolean
  /** On a day with no plan, the first need is a stop for today. */
  offersToAdd: boolean
}>()
const emit = defineEmits<{
  openNotes: []
  add: []
  act: [action: StopAction]
}>()
</script>

<template>
  <section class="today-next" aria-labelledby="today-next-name">
    <p class="today-next__label">{{ label }}</p>
    <p class="today-next__when">
      <template v-if="stop.start">
        <span class="today-next__clock">{{ stop.start }}</span>
        <span v-if="stop.end">to {{ stop.end }}</span>
      </template>
      <span v-else class="today-next__any">Any time</span>
    </p>
    <h2 id="today-next-name" class="today-next__name">
      <bdi>{{ stop.name }}</bdi>
    </h2>
    <p v-if="stop.place.text" class="today-place">
      <bdi>{{ stop.place.text }}</bdi>
    </p>
    <p v-else-if="!stop.place.saved" class="today-place">No place saved.</p>
    <BookingLine v-if="stop.booking" :booking="stop.booking" :slug="slug" />

    <div class="today-actions">
      <MapsButton :stop="stop" />
      <RouterLink
        v-if="!stop.hasItem"
        class="today-button today-button--wide"
        :to="{
          name: 'booking-detail',
          params: { slug, bookingId: stop.id },
        }"
      >
        Open the booking
      </RouterLink>
      <button
        v-if="offersToAdd"
        type="button"
        class="today-button today-button--wide"
        aria-haspopup="dialog"
        @click="emit('add')"
      >
        <FieldIcon name="add" />
        Add a stop today
      </button>
      <StopActions
        v-else-if="stop.hasItem"
        :stop="stop"
        :busy="busy"
        @act="emit('act', $event)"
      />
      <button
        v-if="notesTitle"
        type="button"
        class="today-button"
        aria-haspopup="dialog"
        :aria-label="notesTitle"
        @click="emit('openNotes')"
      >
        Notes
      </button>
    </div>
  </section>
</template>
