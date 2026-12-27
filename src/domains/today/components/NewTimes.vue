<script setup lang="ts">
import { useId } from 'vue'
import FieldIcon from '@/shared/ui/FieldIcon.vue'
import type { MovePreview } from '../quick-change-plan'

defineProps<{
  rows: MovePreview['rows']
  problem?: MovePreview['problem']
  /** Why the last save failed. */
  error?: string
}>()
const titleId = useId()
</script>

<template>
  <template v-if="rows.length > 0">
    <p :id="titleId" class="today-sheet__label">New times</p>
    <ul :aria-labelledby="titleId" aria-live="polite">
      <li v-for="row in rows" :key="row.id" class="today-change">
        <span>
          <bdi>{{ row.name }}</bdi>
          <span v-if="row.hint" class="today-change__hint">{{ row.hint }}</span>
        </span>
        <span v-if="row.to" class="today-change__time">
          {{ row.from }} to <b>{{ row.to }}</b>
        </span>
        <span v-else class="today-change__time">
          <template v-if="row.isNew">new, {{ row.from }}</template>
          <template v-else>{{ row.from }} stays</template>
        </span>
      </li>
    </ul>
  </template>
  <template v-for="text in [problem?.text, error]" :key="text">
    <p v-if="text" class="today-problem" role="alert">
      <FieldIcon name="warning" />
      <span>{{ text }}</span>
    </p>
  </template>
</template>
