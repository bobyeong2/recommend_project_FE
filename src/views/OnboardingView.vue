<template>
  <div class="max-w-4xl mx-auto">

    <!-- 헤더 -->
    <div class="flex items-start justify-between mb-2">
      <div>
        <h1 class="text-2xl font-bold text-text-primary">취향을 알려주세요</h1>
        <p class="text-text-secondary text-sm mt-1.5">
          마음에 드는 영화를 몇 편 평가해주시면, 더 정확한 맞춤 추천을 받을 수 있어요
          ({{ ratedCount }}/{{ movies.length }}개 평가함)
        </p>
      </div>
      <button
        type="button"
        @click="skip"
        class="text-text-muted hover:text-text-primary text-sm flex-shrink-0 ml-4 mt-1"
        aria-label="나중에 하기"
      >
        나중에 할게요 ✕
      </button>
    </div>

    <p v-if="isLoading" class="text-text-muted text-sm mt-8">불러오는 중...</p>
    <p v-else-if="error" class="text-danger text-sm mt-8">{{ error }}</p>

    <p v-if="ratingsError && !isLoading && !error" class="text-danger text-sm mt-4" role="alert">
      {{ ratingsError }}
      <button type="button" class="ml-2 underline" @click="retryRatings">다시 시도</button>
    </p>
    <p v-if="saveError" class="text-danger text-sm mt-4" role="alert">{{ saveError }}</p>

    <div v-if="!isLoading && !error" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5 mt-6">
      <div
        v-for="movie in movies"
        :key="movie.id"
        class="bg-surface-raised border border-border-subtle rounded-xl overflow-hidden"
      >
        <div class="aspect-[2/3] bg-surface-overlay">
          <img
            v-if="movie.poster_path"
            :src="movie.poster_path"
            :alt="movie.title"
            class="w-full h-full object-cover"
          />
          <div v-else class="w-full h-full flex items-center justify-center text-text-muted text-xs">
            No Poster
          </div>
        </div>
        <div class="p-3">
          <h3 class="text-sm font-semibold text-text-primary truncate mb-2">{{ movie.title }}</h3>

          <!-- 별점 (1~5개, 내부적으로는 2~10점으로 환산) -->
          <div class="flex gap-0.5">
            <button
              v-for="star in 5"
              :key="star"
              type="button"
              @click="rate(movie.id, star)"
              :disabled="!isReady || isFinishing || pendingSaves.has(movie.id)"
              :aria-label="`${movie.title} ${star * 2}점 주기`"
              class="text-xl leading-none disabled:opacity-50"
              :class="(myRatings[movie.id] ?? 0) >= star * 2 ? 'text-accent' : 'text-text-muted hover:text-accent'"
            >
              {{ (myRatings[movie.id] ?? 0) >= star * 2 ? '★' : '☆' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="flex justify-center mt-10 mb-4">
      <button
        type="button"
        @click="finish"
        :disabled="isFinishing"
        class="bg-accent text-surface font-semibold px-8 py-3 rounded-lg text-sm hover:bg-accent-hover disabled:opacity-50"
      >
        {{ pendingSaves.size ? '평점 저장 중...' : '완료하고 영화 보러 가기' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AxiosError } from 'axios'
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import type { Movie } from '../types'
import { getOnboardingMovies } from '../api/movies'
import { createRating, updateRating, getMyRatings } from '../api/ratings'
import { useRecommendStore } from '../stores/recommendation'

const router = useRouter()
const recommendStore = useRecommendStore()

const movies = ref<Movie[]>([])
const isLoading = ref(false)
const error = ref('')
const failedIds = ref(new Set<number>())
const saveError = computed(() => failedIds.value.size ? '평점 저장에 실패했습니다. 다시 시도해주세요' : '')

// movie_id -> 등록된 평점(1~10). 별점을 몇 개 채워서 보여줄지 계산하는 데 씀
const myRatings = ref<Record<number, number>>({})
// movie_id -> 그 영화의 실제 평점 레코드 id (수정 시 필요)
const myRatingIds = ref<Record<number, number>>({})
const pendingSaves = ref(new Map<number, Promise<void>>())
const isFinishing = ref(false)

// 영화 목록과 기존 평점(재방문 시 미리 채우기)이 둘 다 준비되기 전에는 별점 버튼을
// 막아둠 - 그렇지 않으면 "이미 평가한 영화"를 다시 누를 때, 아직 myRatingIds가
// 채워지기 전이라 수정(PUT) 대신 등록(POST)을 시도해서 "이미 평점을 등록한
// 영화입니다" 실패가 나고, 기존 평점이 잠깐 안 보이게 될 수 있었음 (과거 버그)
const isReady = ref(false)

const ratedCount = computed(() => Object.keys(myRatings.value).length)

const ratingsError = ref('')

const fetchRatings = async () => {
  ratingsError.value = ''
  try {
    return await getMyRatings(0, 100)
  } catch (e) {
    if ((e as AxiosError)?.response?.status === 401) return []
    ratingsError.value = '기존 평점을 불러오지 못했습니다'
    return null
  }
}

const applyRatings = (ratings: Awaited<ReturnType<typeof fetchRatings>>) => {
  if (!ratings) return
  const onboardingIds = new Set(movies.value.map((m) => m.id))
  for (const r of ratings) {
    if (onboardingIds.has(r.movie_id)) {
      myRatings.value[r.movie_id] = r.rating
      myRatingIds.value[r.movie_id] = r.id
    }
  }
  isReady.value = true
}

const retryRatings = async () => {
  applyRatings(await fetchRatings())
}

const fetchMovies = async () => {
  isLoading.value = true
  error.value = ''
  try {
    const [movieList, ratings] = await Promise.all([getOnboardingMovies(), fetchRatings()])
    movies.value = movieList
    applyRatings(ratings)
  } catch (e) {
    console.error('온보딩 영화 로드 실패:', e)
    error.value = '영화를 불러오지 못했습니다'
  } finally {
    isLoading.value = false
  }
}

// 별 개수(1~5)를 1~10 평점으로 환산 (2점 단위)
const starsToRating = (stars: number) => stars * 2

const rate = (movieId: number, stars: number) => {
  if (!isReady.value || isFinishing.value || pendingSaves.value.has(movieId)) return
  const save = saveRating(movieId, stars).finally(() => {
    pendingSaves.value.delete(movieId)
  })
  pendingSaves.value.set(movieId, save)
  return save
}

const saveRating = async (movieId: number, stars: number) => {
  const rating = starsToRating(stars)
  const previousRating = myRatings.value[movieId]
  myRatings.value = { ...myRatings.value, [movieId]: rating } // 낙관적 업데이트

  try {
    const existingId = myRatingIds.value[movieId]
    if (existingId) {
      await updateRating(existingId, rating)
    } else {
      const created = await createRating({ movie_id: movieId, rating })
      myRatingIds.value = { ...myRatingIds.value, [movieId]: created.id }
    }
    recommendStore.markNeedsRefresh()
    failedIds.value.delete(movieId)
  } catch (e) {
    console.error('평점 등록 실패:', e)
    failedIds.value.add(movieId)
    // 되돌림
    const rolledBack = { ...myRatings.value }
    if (previousRating === undefined) {
      delete rolledBack[movieId]
    } else {
      rolledBack[movieId] = previousRating
    }
    myRatings.value = rolledBack
  }
}

const skip = () => {
  router.push('/movies')
}

const finish = async () => {
  if (isFinishing.value) return
  isFinishing.value = true
  try {
    await Promise.all(pendingSaves.value.values())
    if (!saveError.value) await router.push('/movies')
  } finally {
    isFinishing.value = false
  }
}

onMounted(() => {
  fetchMovies()
})
</script>
