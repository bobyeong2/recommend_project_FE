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
        <p class="ml-auto text-xs text-gray-400">전 세계 {{ trendingWindow === 'day' ? '일간' : '주간' }} 트렌드 (TMDB)</p>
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
      <p class="text-[10px] text-gray-400 mt-1">{{ trendingAttribution }}</p>
    </section>

    <!-- 추천 섹션 -->
    <!-- 로그인했고, 추천 데이터가 있을 때만 표시 -->
    <section v-if="recommendations.length > 0" class="mb-10">
      <div class="flex items-center justify-between mb-4">
        <div>
          <h2 class="text-xl font-bold text-gray-800">당신을 위한 추천</h2>
          <p class="text-sm text-gray-500 mt-1">{{ strategyText }}</p>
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
          @dismissed="notInterested.dismiss"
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
      <div class="mb-6 relative">
        <input
          v-model="searchQuery"
          @input="handleSearchInput"
          type="text"
          placeholder="영화 제목을 검색하세요"
          class="w-full border border-gray-300 rounded px-4 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-400"
        />
        <span
          v-if="isSearchPending"
          class="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400"
        >
          검색 중…
        </span>
      </div>

      <!-- 로딩 상태 (최초 로드 시에만 표시 - 검색 중엔 이전 결과를 그대로 보여줘서 깜박임 방지) -->
      <div v-if="isLoading" class="text-center py-12 text-gray-500">
        불러오는 중...
      </div>

      <!-- 검색 결과 없음 -->
      <div v-else-if="movies.length === 0" class="text-center py-12 text-gray-500">
        검색 결과가 없습니다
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

      <!-- 더 보기 버튼 -->
      <div v-show="!isSearching && !isLoading" class="text-center mt-8">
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
import type { Movie, RecommendationItem, TrendingItem, TrendingTimeWindow } from '../types'
import { getMovies, searchMovies } from '../api/movies'
import { getMyRecommendations } from '../api/recommendations'
import { getMyRatings } from '../api/ratings'
import { getTrending } from '../api/trending'
import { useRecommendStore } from '../stores/recommendation'
import { useNotInterestedStore } from '../stores/notInterested'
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
const notInterested = useNotInterestedStore()
const fetchedRecommendations = ref<RecommendationItem[]>([])
// Keep the original order so a failed dismissal restores the card in place.
const recommendations = computed(() =>
  fetchedRecommendations.value.filter(item => !notInterested.has(item.movie_id))
)
const isRecLoading = ref(false)
const ratingCount = ref(0)

// === 영화 목록 관련 상태 ===
const movies = ref<Movie[]>([])
const isLoading = ref(false)
const isSearchPending = ref(false)
const isLoadingMore = ref(false)
const isSearching = ref(false)
const searchQuery = ref('')
const skip = ref(0)
const limit = 20
// 검색/목록 조회가 뒤섞여 늦게 보낸 요청의 응답이 먼저 보낸 요청보다 먼저
// 도착해도 오래된 결과로 덮어쓰지 않도록 막는 세대 번호 (trendingRequestId와 동일 패턴)
let moviesRequestId = 0

// 추천 전략 텍스트 (평점 개수에 따라 달라짐)
const strategyText = computed(() => {
  if (ratingCount.value === 0) return '인기 영화를 추천합니다'
  if (ratingCount.value <= 4) return `장르 기반 추천 (평점 ${ratingCount.value}개 반영)`
  return `AI 하이브리드 추천 (평점 ${ratingCount.value}개 반영)`
})

// === 추천 함수 ===
const fetchRecommendations = async () => {
  isRecLoading.value = true
  try {
    // 추천 결과와 평점 개수를 동시 요청
    // Promise.allSettled = 하나가 실패해도 나머지 결과를 받을 수 있습니다
    const [recResult, ratingsResult] = await Promise.allSettled([
      getMyRecommendations(10),
      getMyRatings()
    ])

    if (recResult.status === 'fulfilled') {
      fetchedRecommendations.value = recResult.value.recommendations
    }

    if (ratingsResult.status === 'fulfilled') {
      ratingCount.value = ratingsResult.value.length
    }
  } catch (e) {
    console.error('추천 로드 실패:', e)
  } finally {
    isRecLoading.value = false
  }
}

// === 영화 목록 함수 (기존 로직 유지) ===
const fetchMovies = async () => {
  const requestId = ++moviesRequestId
  isLoading.value = true
  try {
    const data = await getMovies(0, limit)
    if (requestId !== moviesRequestId) return
    movies.value = data
    skip.value = limit
  } catch (e) {
    if (requestId !== moviesRequestId) return
    console.error('영화 목록 로드 실패:', e)
  } finally {
    if (requestId === moviesRequestId) isLoading.value = false
  }
}

const loadMore = async () => {
  isLoadingMore.value = true
  try {
    const data = await getMovies(skip.value, limit)
    movies.value = [...movies.value, ...data]
    skip.value += limit
  } catch (e) {
    console.error('추가 로드 실패:', e)
  } finally {
    isLoadingMore.value = false
  }
}

const handleSearch = async () => {
  const query = searchQuery.value.trim()

  if (!query) {
    isSearching.value = false
    await fetchMovies()
    return
  }

  const requestId = ++moviesRequestId
  isSearching.value = true
  // 이미 보여줄 결과가 있으면 그리드를 비우지 않고 그대로 둔 채 검색 중 표시만 함
  // (매 검색마다 "불러오는 중..."으로 전체를 갈아치우면 깜박이는 것처럼 보임)
  if (movies.value.length === 0) isLoading.value = true
  isSearchPending.value = true
  try {
    const data = await searchMovies(query)
    if (requestId !== moviesRequestId) return
    movies.value = data
    skip.value = limit
  } catch (e) {
    if (requestId !== moviesRequestId) return
    console.error('검색 실패:', e)
  } finally {
    if (requestId === moviesRequestId) {
      isLoading.value = false
      isSearchPending.value = false
    }
  }
}

// 타이핑마다 바로 요청을 보내면 과도하게 많은 요청과 깜박임이 발생하므로 200ms 디바운스함
let searchDebounceTimer: ReturnType<typeof setTimeout> | undefined
const handleSearchInput = () => {
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
  searchDebounceTimer = setTimeout(handleSearch, 200)
}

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
})
</script>
