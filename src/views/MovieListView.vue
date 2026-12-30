<template>
  <div>

    <section class="mb-10">
      <div class="flex flex-wrap items-center gap-3 mb-4">
        <h2 class="text-xl font-bold text-gray-800">🔥 지금 뜨는 영화</h2>
        <div class="flex rounded-lg bg-gray-100 p-1" role="group" aria-label="트렌딩 기간">
          <button
            v-for="period in trendingPeriods"
            :key="period"
            type="button"
            class="rounded-md px-3 py-1 text-sm font-semibold"
            :class="trendingWindow === period ? 'bg-gray-800 text-white' : 'text-gray-600 hover:bg-gray-200'"
            :aria-pressed="trendingWindow === period"
            @click="fetchTrending(period)"
          >
            {{ period === 'day' ? '오늘' : '이번 주' }}
          </button>
        </div>
        <p class="ml-auto text-xs text-text-secondary">전 세계 {{ trendingWindow === 'day' ? '일간' : '주간' }} 트렌드 (TMDB)</p>
      </div>
      <p v-if="trendingStatus === 'loading'" role="status">트렌딩 정보를 불러오는 중입니다…</p>
      <p v-else-if="trendingStatus === 'error'" role="alert">트렌딩 정보를 불러오지 못했습니다.</p>
      <p v-else-if="!trendingItems.length" role="status">해당 기간에 뜨는 영화가 없습니다.</p>
      <div v-else class="flex gap-4 overflow-x-auto pb-4">
        <TrendingCard
          v-for="item in trendingItems"
          :key="item.tmdb_id"
          :item="item"
          @click="goToTrendingDetail(item)"
        />
      </div>
      <p class="text-[10px] text-text-secondary mt-1">{{ trendingAttribution }}</p>
    </section>

    <!-- 추천 섹션 -->
    <!-- 로그인했고, 추천 데이터가 있을 때만 표시 -->
    <section v-if="recommendations.length > 0" class="mb-10">
      <div class="flex items-center justify-between mb-4">
        <div>
          <h2 class="text-xl font-bold text-gray-800">당신을 위한 추천</h2>
          <p class="text-sm text-text-secondary mt-1">{{ strategyText }}</p>
        </div>
        <!-- 새로고침 버튼 -->
        <button
          @click="fetchRecommendations"
          :disabled="isRecLoading"
          class="text-sm text-indigo-600 hover:text-indigo-800 disabled:opacity-50 cursor-pointer"
        >
          {{ isRecLoading ? '계산 중...' : '새로고침' }}
        </button>
      </div>

      <!-- 가로 스크롤 컨테이너 -->
      <!-- overflow-x-auto = 내용이 넘치면 가로 스크롤바 표시 -->
      <!-- flex gap-4 = 카드들을 가로로 나열, 간격 16px -->
      <!-- pb-4 = 스크롤바와 콘텐츠 사이 여백 -->
      <div class="flex gap-4 overflow-x-auto pb-4">
        <RecommendCard
          v-for="item in recommendations"
          :key="item.movie_id"
          :item="item"
          @click="goToDetail(item.movie_id)"
        />
      </div>
    </section>

    <!-- 추천 로딩 중 -->
    <section v-else-if="isRecLoading" class="mb-10">
      <h2 class="text-xl font-bold text-gray-800 mb-4">당신을 위한 추천</h2>
      <div class="text-center py-8 text-gray-500">추천 영화를 계산하는 중...</div>
    </section>

    <!-- 구분선 -->
    <hr v-if="recommendations.length > 0" class="mb-8 border-gray-200" />

    <!-- 영화 목록 섹션 -->
    <section>
      <h2 class="text-xl font-bold text-gray-800 mb-4">전체 영화</h2>

      <!-- 검색창 -->
      <div class="mb-4">
        <input
          v-model="searchQuery"
          @input="handleSearchInput"
          type="text"
          placeholder="영화 제목을 검색하세요"
          class="w-full border border-gray-300 rounded px-4 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-400"
        />
      </div>

      <!-- 필터 / 정렬 -->
      <div class="flex flex-wrap items-center gap-2 mb-6 text-sm">
        <select v-model="selectedGenre" class="border border-gray-300 rounded px-2 py-1.5">
          <option value="">전체 장르</option>
          <option v-for="g in genres" :key="g" :value="g">{{ g }}</option>
        </select>

        <input
          v-model.number="yearFrom"
          type="number"
          placeholder="연도 시작"
          class="w-24 border border-gray-300 rounded px-2 py-1.5"
        />
        <span class="text-gray-400">~</span>
        <input
          v-model.number="yearTo"
          type="number"
          placeholder="연도 끝"
          class="w-24 border border-gray-300 rounded px-2 py-1.5"
        />

        <select v-model="sortBy" class="border border-gray-300 rounded px-2 py-1.5">
          <option value="popularity">인기순</option>
          <option value="release_date">개봉일순</option>
          <option value="rating">평점순</option>
          <option value="title">제목순</option>
        </select>

        <select v-model="sortOrder" class="border border-gray-300 rounded px-2 py-1.5">
          <option value="desc">내림차순</option>
          <option value="asc">오름차순</option>
        </select>

        <button
          v-if="hasActiveFilters"
          @click="resetFilters"
          class="text-indigo-600 hover:text-indigo-800 px-2 py-1.5"
        >
          필터 초기화
        </button>
      </div>

      <!-- 로딩 상태 -->
      <div v-if="isLoading" class="text-center py-12 text-gray-500">
        불러오는 중...
      </div>

      <!-- 에러 -->
      <div v-else-if="moviesError" class="text-center py-12 text-red-500" role="alert">
        영화 목록을 불러오지 못했습니다.
        <button @click="refetchCurrentView" class="text-indigo-600 underline ml-1">다시 시도</button>
      </div>

      <!-- 검색/필터 결과 없음 -->
      <div v-else-if="movies.length === 0" class="text-center py-12 text-gray-500">
        조건에 맞는 영화가 없습니다
      </div>

      <!-- 영화 그리드 -->
      <div v-else class="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
        <MovieCard
          v-for="movie in movies"
          :key="movie.id"
          :movie="movie"
          @click="goToDetail(movie.id)"
        />
      </div>

      <!-- 더 보기 버튼 (결과가 더 없으면 숨김) -->
      <div v-show="!isLoading && !moviesError && hasMore" class="text-center mt-8">
        <button
          @click="loadMore"
          :disabled="isLoadingMore"
          class="bg-indigo-600 text-white px-6 py-2 rounded hover:bg-indigo-700 disabled:opacity-50"
        >
          {{ isLoadingMore ? '불러오는 중...' : '더 보기' }}
        </button>
      </div>
    </section>

  </div>
</template>

<script setup lang="ts">
// ref = 반응형 변수 생성 (값이 바뀌면 화면이 자동 업데이트)
// computed = 다른 반응형 변수에서 파생된 값 (자동 재계산)
// onMounted = 컴포넌트가 화면에 나타날 때 1회 실행
// watch = 특정 반응형 변수의 변화를 감시
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { Movie, MovieFilters, MovieSortBy, RecommendationItem, TrendingItem, TrendingTimeWindow } from '../types'
import { getGenres, getMovies, searchMovies } from '../api/movies'
import { getMyRecommendations } from '../api/recommendations'
import { getTrending } from '../api/trending'
import { useRecommendStore } from '../stores/recommendation'
import MovieCard from '../components/MovieCard.vue'
import RecommendCard from '../components/RecommendCard.vue'
import TrendingCard from '../components/TrendingCard.vue'

const router = useRouter()
const recommendStore = useRecommendStore()

// === 트렌딩 관련 상태 ===
const trendingItems = ref<TrendingItem[]>([])
const trendingAttribution = ref('')

const trendingPeriods: TrendingTimeWindow[] = ['day', 'week']
const trendingWindow = ref<TrendingTimeWindow>('week')
const trendingStatus = ref<'loading' | 'ready' | 'error'>('loading')
let trendingRequestId = 0

const fetchTrending = async (period = trendingWindow.value) => {
  const requestId = ++trendingRequestId
  trendingWindow.value = period
  trendingStatus.value = 'loading'
  trendingAttribution.value = ''
  try {
    const data = await getTrending(period)
    if (requestId !== trendingRequestId) return
    trendingItems.value = data.items
    trendingAttribution.value = data.attribution
    trendingStatus.value = 'ready'
  } catch (e) {
    if (requestId !== trendingRequestId) return
    trendingStatus.value = 'error'
    // TMDB 연동이 아직 안 됐거나(API 키 미설정) 장애여도 나머지 화면에는 영향 없게 함
    console.error('트렌딩 로드 실패:', e)
  }
}

const goToTrendingDetail = (item: TrendingItem) => {
  if (item.movie_id) {
    router.push(`/movies/${item.movie_id}`)
  }
  // DB에 매칭된 영화가 없으면 (TMDB 전용) 상세 페이지로 이동하지 않음
}

// === 추천 관련 상태 ===
const recommendations = ref<RecommendationItem[]>([])
const isRecLoading = ref(false)

// === 영화 목록 관련 상태 ===
const movies = ref<Movie[]>([])
const isLoading = ref(false)
const isLoadingMore = ref(false)
const isSearching = ref(false)
const moviesError = ref(false)
const searchQuery = ref('')
const skip = ref(0)
const limit = 20
// 마지막으로 받아온 개수가 limit보다 적으면 더 가져올 결과가 없는 것 -> 더보기 버튼 숨김
const hasMore = ref(true)

// === 필터 / 정렬 관련 상태 ===
const genres = ref<string[]>([])
const selectedGenre = ref('')
const yearFrom = ref<number | null>(null)
const yearTo = ref<number | null>(null)
const sortBy = ref<MovieSortBy>('popularity')
const sortOrder = ref<'asc' | 'desc'>('desc')

// v-model.number는 입력칸을 지우면 숫자가 아니라 빈 문자열(' ')을 넣는다 -
// 그대로 쿼리로 보내면 FastAPI가 int로 파싱하지 못해 422가 남
const normalizeYear = (v: number | string | null): number | undefined => {
  if (v === null || v === '') return undefined
  const n = Number(v)
  return Number.isNaN(n) ? undefined : n
}

const hasActiveFilters = computed(() =>
  !!selectedGenre.value || normalizeYear(yearFrom.value) !== undefined ||
  normalizeYear(yearTo.value) !== undefined ||
  sortBy.value !== 'popularity' || sortOrder.value !== 'desc'
)

const currentFilters = computed<MovieFilters>(() => ({
  genre: selectedGenre.value || undefined,
  year_from: normalizeYear(yearFrom.value),
  year_to: normalizeYear(yearTo.value),
  sort_by: sortBy.value,
  order: sortOrder.value,
}))

const resetFilters = () => {
  selectedGenre.value = ''
  yearFrom.value = null
  yearTo.value = null
  sortBy.value = 'popularity'
  sortOrder.value = 'desc'
}

// 추천 전략 텍스트: 평점 개수로 추측하지 않고, 백엔드가 실제로 적용한 전략의
// reason 문장을 그대로 사용함 (평점 개수만으로는 NCF 임베딩 보유 여부 같은
// 백엔드 판단 기준을 프론트가 알 수 없어 실제 전략과 어긋날 수 있었음)
const strategyText = computed(() => {
  return recommendations.value[0]?.reason ?? '맞춤 추천을 계산 중입니다'
})

// === 추천 함수 ===
const fetchRecommendations = async () => {
  isRecLoading.value = true
  try {
    const result = await getMyRecommendations(10)
    recommendations.value = result.recommendations
  } catch (e) {
    console.error('추천 로드 실패:', e)
  } finally {
    isRecLoading.value = false
  }
}

// 영화 목록/검색 요청들이 서로 역전되어(늦게 보낸 요청이 먼저 보낸 요청보다 먼저
// 도착하는 경우 등) 화면에 오래된 결과가 덮어써지는 걸 막기 위한 세대 번호.
// fetchMovies/handleSearch처럼 "새 조회"를 시작하는 함수만 증가시키고, loadMore는
// 현재 조회를 이어가는 것이므로 증가시키지 않되 결과를 반영하기 전에 확인함.
let moviesRequestId = 0

// === 영화 목록 함수 (기존 로직 유지) ===
const fetchMovies = async () => {
  const requestId = ++moviesRequestId
  isLoading.value = true
  moviesError.value = false
  try {
    const data = await getMovies(0, limit, currentFilters.value)
    if (requestId !== moviesRequestId) return
    movies.value = data
    skip.value = limit
    hasMore.value = data.length === limit
  } catch (e) {
    if (requestId !== moviesRequestId) return
    console.error('영화 목록 로드 실패:', e)
    moviesError.value = true
  } finally {
    if (requestId === moviesRequestId) isLoading.value = false
  }
}

const loadMore = async () => {
  const requestId = moviesRequestId
  const requestSkip = skip.value
  const requestFilters = currentFilters.value
  const requestIsSearching = isSearching.value
  const requestQuery = searchQuery.value
  isLoadingMore.value = true
  try {
    const data = requestIsSearching
      ? await searchMovies(requestQuery, requestSkip, limit, requestFilters)
      : await getMovies(requestSkip, limit, requestFilters)
    // 그 사이 필터나 검색어가 바뀌어 새 조회(fetchMovies/handleSearch)가 시작됐으면
    // 이 결과는 더 이상 유효하지 않으므로 버림
    if (requestId !== moviesRequestId) return
    movies.value = [...movies.value, ...data]
    skip.value += limit
    hasMore.value = data.length === limit
  } catch (e) {
    if (requestId === moviesRequestId) console.error('추가 로드 실패:', e)
  } finally {
    isLoadingMore.value = false
  }
}

const handleSearch = async () => {
  if (!searchQuery.value.trim()) {
    isSearching.value = false
    await fetchMovies()
    return
  }

  const requestId = ++moviesRequestId
  const query = searchQuery.value
  isSearching.value = true
  isLoading.value = true
  moviesError.value = false
  try {
    const data = await searchMovies(query, 0, limit, currentFilters.value)
    if (requestId !== moviesRequestId) return
    movies.value = data
    skip.value = limit
    hasMore.value = data.length === limit
  } catch (e) {
    if (requestId !== moviesRequestId) return
    console.error('검색 실패:', e)
    moviesError.value = true
  } finally {
    if (requestId === moviesRequestId) isLoading.value = false
  }
}

// 타이핑마다 바로 요청을 보내면 과도하게 많은 요청이 나가므로 200ms 디바운스함.
// (오타 순서가 뒤바뀌어 응답이 도착해도 moviesRequestId 가드가 최신 결과만 반영함)
let searchDebounceTimer: ReturnType<typeof setTimeout> | undefined
const handleSearchInput = () => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  searchDebounceTimer = setTimeout(handleSearch, 200)
}

const refetchCurrentView = () => {
  if (isSearching.value) {
    handleSearch()
  } else {
    fetchMovies()
  }
}

// 필터/정렬이 바뀌면 처음부터 다시 조회함 (현재 검색 중이면 검색 조건 유지)
watch(currentFilters, () => {
  refetchCurrentView()
})

const goToDetail = (id: number) => {
  router.push(`/movies/${id}`)
}

// 평점 변경 시 추천 자동 새로고침 (기존 RecommendView.vue에서 가져온 로직)
watch(() => recommendStore.needsRefresh, (val) => {
  if (val) {
    fetchRecommendations()
    recommendStore.clearRefreshFlag()
  }
})

// 페이지 진입 시 트렌딩 + 추천 + 영화 목록 동시 로드
onMounted(() => {
  fetchTrending()
  fetchRecommendations()
  fetchMovies()
  getGenres()
    .then((data) => { genres.value = data })
    .catch((e) => console.error('장르 목록 로드 실패:', e))
})
</script>
