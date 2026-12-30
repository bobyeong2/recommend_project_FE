import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import MovieListView from '../MovieListView.vue'
import MovieCard from '../../components/MovieCard.vue'
import type { Movie } from '../../types'

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('../../api/recommendations', () => ({
  getMyRecommendations: vi.fn().mockResolvedValue({ user_id: 1, strategy: 'popular', recommendations: [] }),
}))

vi.mock('../../api/trending', () => ({
  getTrending: vi.fn().mockResolvedValue({ time_window: 'week', items: [], attribution: '' }),
}))

vi.mock('../../api/movies', () => ({
  getMovies: vi.fn(),
  searchMovies: vi.fn(),
  getGenres: vi.fn().mockResolvedValue(['액션', 'SF']),
}))

import { getMovies } from '../../api/movies'

const mockedGetMovies = vi.mocked(getMovies)

const makeMovie = (id: number, title: string): Movie => ({
  id,
  title,
  original_title: null,
  overview: null,
  genres: null,
  runtime: null,
  release_date: null,
  poster_path: null,
  mean_rating: null,
  popularity: null,
})

const titlesOf = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAllComponents(MovieCard).map((c) => (c.props('movie') as Movie).title)

describe('MovieListView - stale response race guard', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockedGetMovies.mockReset()
  })

  // 과거 버그: 필터를 연달아 바꾸면 각각 새 요청이 나가는데, 먼저 보낸(오래된) 요청이
  // 나중에 보낸(최신) 요청보다 응답이 늦게 도착하면 화면이 오래된 결과로 덮어써졌음.
  it('keeps the result of the latest filter change even if an older request resolves later', async () => {
    mockedGetMovies.mockResolvedValueOnce([makeMovie(1, '초기 영화')]) // onMounted
    const wrapper = mount(MovieListView, { shallow: true })
    await flushPromises()
    expect(titlesOf(wrapper)).toEqual(['초기 영화'])

    let resolveOld!: (v: Movie[]) => void
    const oldRequest = new Promise<Movie[]>((resolve) => { resolveOld = resolve })
    let resolveNew!: (v: Movie[]) => void
    const newRequest = new Promise<Movie[]>((resolve) => { resolveNew = resolve })

    mockedGetMovies.mockReturnValueOnce(oldRequest)
    mockedGetMovies.mockReturnValueOnce(newRequest)

    const genreSelect = wrapper.findAll('select')[0]
    await genreSelect.setValue('액션') // 1번째(오래된) 요청 트리거
    await genreSelect.setValue('SF')   // 2번째(최신) 요청 트리거

    // 최신 요청이 먼저 응답
    resolveNew([makeMovie(2, '최신 영화')])
    await flushPromises()
    expect(titlesOf(wrapper)).toEqual(['최신 영화'])

    // 오래된 요청이 뒤늦게 응답 -> 화면에 반영되면 안 됨
    resolveOld([makeMovie(3, '오래된 영화')])
    await flushPromises()
    expect(titlesOf(wrapper)).toEqual(['최신 영화'])
  })

  it('hides load-more once a page comes back shorter than the page size', async () => {
    // v-show는 DOM에서 엘리먼트를 제거하지 않고 display:none만 거므로, exists()만으로는
    // "처음부터 숨겨져 있던 버튼"과 "보였다가 숨겨진 버튼"을 구분할 수 없음 - 매번
    // 감싼 div의 실제 display 값을 직접 확인함
    const loadMoreWrapperDiv = () =>
      wrapper.find('button[class*="bg-indigo-600"]').element.parentElement

    const fullPage = Array.from({ length: 20 }, (_, i) => makeMovie(i + 1, `영화${i + 1}`))
    mockedGetMovies.mockResolvedValueOnce(fullPage)
    const wrapper = mount(MovieListView, { shallow: true })
    await flushPromises()

    expect(loadMoreWrapperDiv()?.style.display).not.toBe('none')
    expect(wrapper.findAllComponents(MovieCard)).toHaveLength(20)

    mockedGetMovies.mockResolvedValueOnce([makeMovie(21, '마지막 영화')]) // 20개 미만 -> 더 없음
    await wrapper.find('button[class*="bg-indigo-600"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAllComponents(MovieCard)).toHaveLength(21)
    expect(loadMoreWrapperDiv()?.style.display).toBe('none')
  })
})
