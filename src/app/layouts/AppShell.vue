<script setup lang="ts">
import { storageAdvice } from '@/shared/db/storage-full'
import FieldIcon from '@/shared/ui/FieldIcon.vue'
import { inject, ref } from 'vue'
import { RouterView, RouterLink, useRoute, useRouter } from 'vue-router'
import { useTabDirection } from '../composables/useTabDirection'
import { DB_KEY } from '@/domains/trip-data/injection-keys'
import { TripRepository } from '@/domains/trip/repositories/TripRepository'
import { usePreferencesStore } from '@/shared/stores/preferences-store'
import { logger } from '@/shared/logger'
import { useActiveTrip } from '@/domains/today/composables/use-active-trip'
import { useAddStopStore } from '@/domains/today/stores/add-stop-store'
import RadialFab from '@/app/components/RadialFab.vue'
import NewTripModal from '@/domains/trip/components/NewTripModal.vue'

const route = useRoute()
const router = useRouter()
const { transitionName } = useTabDirection()
const db = inject(DB_KEY)
const prefs = usePreferencesStore()
const activeTrip = useActiveTrip()
const addStop = useAddStopStore()

const isModalOpen = ref(false)
const createError = ref<string | null>(null)
const radialRef = ref<InstanceType<typeof RadialFab> | null>(null)

function onRadialNew(): void {
  radialRef.value?.close()
  createError.value = null
  isModalOpen.value = true
}

async function onRadialImport(): Promise<void> {
  radialRef.value?.close()
  await router.push({ name: 'import' })
}

function onModalClose(): void {
  createError.value = null
  isModalOpen.value = false
}

async function onModalSubmit(payload: {
  name: string
  start_date: string
  end_date: string
}): Promise<void> {
  if (!db) {
    createError.value = 'Storage is unavailable. Reload Tabiki.'
    return
  }

  const repo = new TripRepository(db)
  const id = crypto.randomUUID()
  createError.value = null

  try {
    const { trip, createdDayNumbers } = await repo.createWithDays({
      id,
      slug: id,
      format_version: '1.0',
      name: payload.name,
      start_date: payload.start_date,
      end_date: payload.end_date,
      home_currency: prefs.defaultHomeCurrency,
      status: 'planning',
      body: '',
      created_at: '',
      updated_at: '',
    })

    isModalOpen.value = false
    await router.push({
      name: 'trip-detail',
      params: { slug: trip.slug },
      query:
        createdDayNumbers.length > 0
          ? { scaffolded: createdDayNumbers.join(',') }
          : undefined,
    })
  } catch (error) {
    createError.value =
      storageAdvice(error) ?? 'Tabiki could not create the trip. Try again.'
    logger.error('[trip-create] create failed', error)
  }
}
</script>

<template>
  <div class="app-shell">
    <slot name="notice" />

    <main class="app-shell__content">
      <RouterView v-slot="{ Component }">
        <Transition :name="transitionName" mode="out-in">
          <component :is="Component" :key="route.path" />
        </Transition>
      </RouterView>
    </main>

    <slot name="prompt" />

    <!-- Bottom tab bar: always visible, full-width, every viewport -->
    <nav class="tab-bar" aria-label="Main navigation">
      <div class="tab-bar__group">
        <RouterLink
          v-if="activeTrip.slug"
          :to="{ name: 'today', params: { slug: activeTrip.slug } }"
          class="tab-item"
          :class="{ 'tab-item--active': route.name === 'today' }"
          aria-label="Today"
        >
          <span class="tab-item__icon">
            <FieldIcon name="clock" />
          </span>
          <span class="tab-item__label">Today</span>
        </RouterLink>
        <RouterLink
          to="/"
          class="tab-item icon-trigger"
          :class="{ 'tab-item--active': route.name === 'trips' }"
          aria-label="Trips"
        >
          <span class="tab-item__icon">
            <FieldIcon name="compass" />
          </span>
          <span class="tab-item__label">Trips</span>
        </RouterLink>
      </div>

      <div class="tab-bar__fab-slot">
        <button
          v-if="route.name === 'today' && addStop.isPossible"
          type="button"
          class="add-stop"
          aria-haspopup="dialog"
          aria-label="Add a stop"
          @click="addStop.isOpen = true"
        >
          <FieldIcon name="add" />
        </button>
        <RadialFab
          v-else
          ref="radialRef"
          :suppress-close="isModalOpen"
          @new="onRadialNew"
          @import="onRadialImport"
        />
      </div>

      <div class="tab-bar__group">
        <RouterLink
          to="/settings"
          class="tab-item"
          :class="{ 'tab-item--active': route.name === 'settings' }"
          aria-label="Settings"
        >
          <span class="tab-item__icon">
            <FieldIcon name="settings" />
          </span>
          <span class="tab-item__label">Settings</span>
        </RouterLink>
      </div>
    </nav>

    <NewTripModal
      :open="isModalOpen"
      :error-message="createError"
      @close="onModalClose"
      @submit="onModalSubmit"
    />
  </div>
</template>

<!-- Global: transition classes applied to child component roots (cannot be scoped) -->
<style>
.slide-left-enter-active,
.slide-left-leave-active,
.slide-right-enter-active,
.slide-right-leave-active {
  transition:
    transform var(--motion-panel) var(--ease-standard),
    opacity var(--motion-panel) var(--ease-standard);
}

.slide-left-leave-active,
.slide-right-leave-active {
  transition-duration: var(--motion-exit);
  transition-timing-function: var(--ease-exit);
}

.slide-left-enter-from {
  transform: translateX(28px);
  opacity: 0;
}
.slide-left-leave-to {
  transform: translateX(-28px);
  opacity: 0;
}
.slide-right-enter-from {
  transform: translateX(-28px);
  opacity: 0;
}
.slide-right-leave-to {
  transform: translateX(28px);
  opacity: 0;
}

.none-enter-active,
.none-leave-active {
  transition: none;
}

@media (prefers-reduced-motion: reduce) {
  .slide-left-enter-active,
  .slide-left-leave-active,
  .slide-right-enter-active,
  .slide-right-leave-active {
    transition: opacity var(--motion-feedback) var(--ease-standard);
    transform: none !important;
  }
}
</style>

<style scoped>
.app-shell {
  height: 100dvh;
  display: flex;
  flex-direction: column;
  color: var(--color-ink);
  font-family: var(--font-body);
  overflow: hidden;
  /* The tab bar pads the bottom inset, so its paper reaches the screen edge. */
  padding: env(safe-area-inset-top) env(safe-area-inset-right) 0
    env(safe-area-inset-left);
}

.app-shell__content {
  flex: 1;
  overflow: auto;
  position: relative;
  min-height: 0;
}

/* Bottom tab bar — always visible, full width, every viewport */
.tab-bar {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: 1fr 72px 1fr;
  background: var(--color-surface);
  border-top: 1px solid var(--color-border);
  box-shadow: var(--shadow-sm);
  padding-bottom: env(safe-area-inset-bottom);
  overflow: visible;
  position: relative;
  z-index: 10;
}

.tab-bar__group {
  display: flex;
}

.tab-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 10px 4px;
  text-decoration: none;
  color: var(--color-ink-dim);
  transition: color var(--motion-feedback) var(--ease-standard);
  min-height: 60px;
  -webkit-tap-highlight-color: transparent;
}

.tab-item--active {
  color: var(--color-accent-primary);
}

.tab-item__icon {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.tab-item__icon svg {
  width: 24px;
  height: 24px;
}

.tab-item__label {
  font-size: var(--text-xs);
  font-family: var(--font-body);
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0.01em;
}

.tab-bar__fab-slot {
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

/* The same look as the plus button of the other pages. */
.add-stop {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border: 3px solid var(--color-card);
  border-radius: var(--radius-full);
  background: var(--color-ink);
  box-shadow: var(--shadow-sm);
  color: var(--color-on-accent);
}

.add-stop svg {
  width: 22px;
  height: 22px;
}
</style>
