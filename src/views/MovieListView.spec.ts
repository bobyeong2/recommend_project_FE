// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import MovieListView from './MovieListView.vue'

const api = vi.hoisted(() => ({ getMovies: vi.fn(), searchMovies: vi.fn() }))
vi.mock('../api/movies', () => api)
vi.mock('../api/trending', () => ({ getTrending: async () => ({ items: [], attribution: '' }) }))
vi.mock('../api/recommendations', () => ({
  getMyRecommendations: async () => ({ recommendations: [] }),
}))
vi.mock('../stores/notInterested', () => ({ useNotInterestedStore: () => ({}) }))
vi.mock('vue-router', () => ({ useRouter: () => ({}) }))
vi.mock('../components/MovieCard.vue', () => ({ default: { render: () => null } }))
vi.mock('../components/RecommendCard.vue', () => ({ default: { render: () => null } }))
vi.mock('../components/TrendingCard.vue', () => ({ default: { render: () => null } }))

interface ViewState {
  movies: { id: number }[]
  skip: number
  isSearching: boolean
  isSearchPending: boolean
  loadMore(): Promise<void>
}

function deferredPage() {
  let resolve!: (rows: ViewState['movies']) => void
  const promise = new Promise<ViewState['movies']>(done => { resolve = done })
  return { promise, resolve }
}

let wrapper: VueWrapper
let view: ViewState

beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetAllMocks()
  api.getMovies.mockResolvedValueOnce([{ id: 1 }])
  wrapper = mount(MovieListView, { global: { plugins: [createPinia()] } })
  view = wrapper.vm as unknown as ViewState
  await nextTick()
  expect(view.movies).toEqual([{ id: 1 }])
})

afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
})

async function typeQuery(query: string) {
  await wrapper.get('input').setValue(query)
  await vi.advanceTimersByTimeAsync(200)
}

it('ignores a late base page without advancing the search offset', async () => {
  const page = deferredPage()
  api.getMovies.mockReturnValueOnce(page.promise)
  const loading = view.loadMore()
  expect(api.getMovies).toHaveBeenLastCalledWith(20, 20)

  api.searchMovies.mockResolvedValueOnce([{ id: 2 }])
  await typeQuery('film')
  expect(view.movies).toEqual([{ id: 2 }])
  expect(view.skip).toBe(20)

  page.resolve([{ id: 3 }])
  await loading
  expect.soft(view.movies).toEqual([{ id: 2 }])
  expect(view.skip).toBe(20)
})

it('clears the pending indicator when a plain fetch supersedes a search', async () => {
  const search = deferredPage()
  api.searchMovies.mockReturnValueOnce(search.promise)
  await typeQuery('film')
  expect(api.searchMovies).toHaveBeenCalledWith('film')
  expect(view.isSearchPending).toBe(true)

  const base = deferredPage()
  api.getMovies.mockReturnValueOnce(base.promise)
  await typeQuery('')
  expect(api.getMovies).toHaveBeenCalledTimes(2)
  expect(api.getMovies).toHaveBeenLastCalledWith(0, 20)
  expect.soft(view.isSearchPending).toBe(false)
  base.resolve([{ id: 4 }])
  await nextTick()
  expect(view.movies).toEqual([{ id: 4 }])

  search.resolve([{ id: 2 }])
  await nextTick()
  expect(view.movies).toEqual([{ id: 4 }])
  expect(view.isSearching).toBe(false)
  expect(view.isSearchPending).toBe(false)
})
