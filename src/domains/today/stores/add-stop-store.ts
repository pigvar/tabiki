import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * Connects the plus button of the tab bar with the Today screen. The button adds
 * a stop only while that screen shows a day of the trip.
 */
export const useAddStopStore = defineStore('add-stop', () => {
  const isPossible = ref(false)
  const isOpen = ref(false)
  function close(): void {
    isPossible.value = false
    isOpen.value = false
  }
  return { isPossible, isOpen, close }
})
