import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import { useNotInterestedStore } from './notInterested'

const api = vi.hoisted(() => ({
  addNotInterested: vi.fn(),
  getNotInterestedIds: vi.fn(),
}))
vi.mock('../api/notInterested', () => api)

beforeEach(() => {
  vi.clearAllMocks()
  setActivePinia(createPinia())
})

it('sends only one request for two synchronous dismissals of the same movie', async () => {
  const store = useNotInterestedStore()
  api.addNotInterested.mockResolvedValueOnce(undefined)

  const first = store.dismiss(1)
  const second = store.dismiss(1)
  expect(store.isPending(1)).toBe(true)

  await Promise.all([first, second])
  expect(api.addNotInterested).toHaveBeenCalledTimes(1)
  expect(api.addNotInterested).toHaveBeenCalledWith(1)
  expect(store.has(1)).toBe(true)
  expect(store.isPending(1)).toBe(false)
})

it('rolls back an optimistic dismissal when the request fails', async () => {
  const store = useNotInterestedStore()
  api.addNotInterested.mockRejectedValueOnce(new Error('offline'))

  const dismissal = store.dismiss(1)
  expect(store.has(1)).toBe(true)
  expect(store.isPending(1)).toBe(true)

  await dismissal
  expect(store.has(1)).toBe(false)
  expect(store.isPending(1)).toBe(false)
})

it('applies a late fetch only to the set detached by clear', async () => {
  const store = useNotInterestedStore()
  const previousIds = store.ids
  let resolve!: (ids: number[]) => void
  api.getNotInterestedIds.mockReturnValueOnce(new Promise<number[]>(yes => {
    resolve = yes
  }))

  const fetch = store.fetchIds()
  store.clear()
  resolve([2, 3])
  await fetch

  expect(previousIds).toEqual(new Set([2, 3]))
  expect(store.ids.size).toBe(0)
})

it('merges fetched ids with existing dismissals', async () => {
  const store = useNotInterestedStore()
  api.addNotInterested.mockResolvedValueOnce(undefined)
  await store.dismiss(1)
  api.getNotInterestedIds.mockResolvedValueOnce([2, 3])

  await store.fetchIds()

  expect(store.ids).toEqual(new Set([1, 2, 3]))
})
