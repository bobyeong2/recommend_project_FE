// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, expect, it, vi } from 'vitest'
import MovieDetailView from './MovieDetailView.vue'

const api = vi.hoisted(() => ({
  getMovie: vi.fn(), getSimilarMovies: vi.fn(), getMyRatingForMovie: vi.fn(),
}))
vi.mock('../api/movies', () => api)
vi.mock('../api/ratings', () => api)
vi.mock('../stores/recommendation', () => ({ useRecommendStore: () => ({}) }))
vi.mock('../components/MovieCard.vue', () => ({
  default: { props: ['movie'], template: '<span>{{ movie.title }}</span>' },
}))

enableAutoUnmount(afterEach)

it('refetches on a param change and ignores late details and similar movies', async () => {
  let release!: () => void
  const slow = new Promise<void>(resolve => { release = resolve })
  api.getMovie.mockImplementation(async (id: number) => {
    if (id === 1) await slow
    return { id, title: `Movie ${id}`, genres: [] }
  })
  api.getSimilarMovies.mockImplementation(async (id: number) => {
    if (id === 1) await slow
    return [{ id: id + 10, title: `Similar to ${id}` }]
  })
  // The real endpoint 404s when the user hasn't rated the movie - it never
  // resolves with null. fetchData's Promise.allSettled already handles that
  // rejection correctly; resolving with null here would violate the actual
  // API contract and mask a case the component never needs to handle.
  api.getMyRatingForMovie.mockRejectedValue(new Error('404'))
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/movies/:id', component: MovieDetailView }],
  })
  await router.push('/movies/1')
  const view = mount(MovieDetailView, { global: { plugins: [router] } })
  await flushPromises()
  expect(api.getMovie).toHaveBeenCalledWith(1)
  expect(api.getSimilarMovies).toHaveBeenCalledWith(1)

  await router.push('/movies/2')
  await flushPromises()
  expect(api.getMyRatingForMovie).toHaveBeenCalledWith(2)
  expect(view.get('h1').text()).toBe('Movie 2')
  expect(view.text()).toContain('Similar to 2')

  release()
  await flushPromises()
  expect(view.get('h1').text()).toBe('Movie 2')
  expect(view.text()).toContain('Similar to 2')
  expect(view.text()).not.toContain('Similar to 1')
})
