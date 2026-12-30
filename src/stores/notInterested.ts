import { defineStore } from 'pinia'
import { ref } from 'vue'
import { addNotInterested, getNotInterestedIds } from '../api/notInterested'

export const useNotInterestedStore = defineStore('notInterested', () => {
  const ids = ref(new Set<number>())
  const pendingIds = ref(new Set<number>())
  const has = (movieId: number) => ids.value.has(movieId)
  const isPending = (movieId: number) => pendingIds.value.has(movieId)

  const fetchIds = async () => {
    const current = ids.value
    try {
      // Merge so a late session restore preserves new dismissals.
      for (const id of await getNotInterestedIds()) current.add(id)
    } catch {
      // Keep recommendations usable if the initial lookup fails.
    }
  }

  const dismiss = async (movieId: number) => {
    if (has(movieId) || isPending(movieId)) return
    const current = ids.value
    const pending = pendingIds.value
    current.add(movieId)
    pending.add(movieId)
    try {
      await addNotInterested(movieId)
    } catch {
      current.delete(movieId)
    } finally {
      pending.delete(movieId)
    }
  }

  const clear = () => {
    // Detach any requests still in flight from the next session.
    ids.value = new Set()
    pendingIds.value = new Set()
  }

  return { ids, pendingIds, has, isPending, fetchIds, dismiss, clear }
})
