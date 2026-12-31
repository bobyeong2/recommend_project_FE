// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import OnboardingView from './OnboardingView.vue'
import { getMyRatings } from '../api/ratings'
import { getOnboardingMovies } from '../api/movies'

const { push, createRating, updateRating } = vi.hoisted(() => ({
  push: vi.fn(), createRating: vi.fn(), updateRating: vi.fn(),
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('../stores/recommendation', () => ({
  useRecommendStore: () => ({ markNeedsRefresh: vi.fn() }),
}))
vi.mock('../api/movies', () => ({
  getOnboardingMovies: vi.fn(async () => [{ id: 1, title: 'A' }, { id: 2, title: 'B' }]),
}))
vi.mock('../api/ratings', () => ({
  createRating, updateRating,
  getMyRatings: vi.fn(async () => [{ id: 42, movie_id: 2, rating: 4 }]),
}))

enableAutoUnmount(afterEach)
beforeEach(() => { vi.resetAllMocks() })
afterEach(() => { vi.restoreAllMocks() })

function pendingSave() {
  let resolve!: (value: { id: number }) => void
  let reject!: (error: Error) => void
  const promise = new Promise<{ id: number }>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

async function openView() {
  const view = mount(OnboardingView)
  await flushPromises()
  const finish = view.findAll('button').find(button => button.text().includes('완료'))!
  return {
    view, finish,
    rateA: view.get('button[aria-label="A 8점 주기"]'),
    rateB: view.get('button[aria-label="B 10점 주기"]'),
  }
}

it('shows empty enabled stars without an alert on 401', async () => {
  vi.mocked(getMyRatings).mockRejectedValueOnce({ response: { status: 401 } })
  const { view, rateB } = await openView()
  expect(view.find('[role="alert"]').exists()).toBe(false)
  expect(view.text()).toContain('0/2개 평가함')
  expect(rateB.attributes('disabled')).toBeUndefined()
})

it.each([new Error('offline'), { response: { status: 503 } }])(
  'keeps movies visible and retries only ratings after %o',
  async failure => {
    vi.mocked(getMyRatings).mockRejectedValueOnce(failure)
    const { view, rateB } = await openView()
    expect(view.get('[role="alert"]').text()).toContain('기존 평점')
    expect(rateB.attributes('disabled')).toBeDefined()
    await view.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(getOnboardingMovies).toHaveBeenCalledTimes(1)
    expect(getMyRatings).toHaveBeenCalledTimes(2)
    expect(view.find('[role="alert"]').exists()).toBe(false)
    expect(view.get('button[aria-label="B 4점 주기"]').text()).toBe('★')
    await rateB.trigger('click')
    expect(updateRating).toHaveBeenCalledWith(42, 10)
  },
)

it('waits for both a new rating and an edit before leaving onboarding', async () => {
  const first = pendingSave()
  const second = pendingSave()
  createRating.mockReturnValueOnce(first.promise)
  updateRating.mockReturnValueOnce(second.promise)
  const { rateA, rateB, finish } = await openView()
  await rateA.trigger('click')
  await rateB.trigger('click')
  expect(createRating).toHaveBeenCalledWith({ movie_id: 1, rating: 8 })
  expect(updateRating).toHaveBeenCalledWith(42, 10)
  await finish.trigger('click')
  await flushPromises()
  expect(push).not.toHaveBeenCalled()
  first.resolve({ id: 11 })
  await flushPromises()
  expect(push).not.toHaveBeenCalled()
  second.resolve({ id: 42 })
  await flushPromises()
  expect(push).toHaveBeenCalledExactlyOnceWith('/movies')
})

it('keeps Finish blocked after a failure until the same movie saves successfully', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const save = pendingSave()
  createRating.mockReturnValueOnce(save.promise).mockResolvedValueOnce({ id: 11 })
  updateRating.mockResolvedValueOnce({ id: 42 })
  const { view, rateA, rateB, finish } = await openView()
  await rateA.trigger('click')
  await finish.trigger('click')
  save.reject(new Error('offline'))
  await flushPromises()
  expect(view.get('[role="alert"]').text()).toContain('실패')
  expect(push).not.toHaveBeenCalled()

  await rateB.trigger('click')
  await flushPromises()
  expect(updateRating).toHaveBeenCalledWith(42, 10)
  await finish.trigger('click')
  await flushPromises()
  expect(push).not.toHaveBeenCalled()

  await rateA.trigger('click')
  await flushPromises()
  expect(createRating).toHaveBeenCalledTimes(2)
  expect(view.find('[role="alert"]').exists()).toBe(false)
  await finish.trigger('click')
  await flushPromises()
  expect(push).toHaveBeenCalledExactlyOnceWith('/movies')
})
