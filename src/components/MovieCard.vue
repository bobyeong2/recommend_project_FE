<template>
  <div class="group relative bg-surface-raised rounded-xl overflow-hidden cursor-pointer border border-border-subtle hover:border-accent-dim transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-accent/5">

    <!-- Poster -->
    <div class="aspect-[2/3] bg-surface-overlay overflow-hidden relative">
      <img
        v-if="movie.poster_path"
        :src="movie.poster_path"
        :alt="movie.title"
        class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
      />
      <div
        v-else
        class="w-full h-full flex items-center justify-center text-text-muted text-sm"
      >
        No Poster
      </div>

      <!-- 찜 토글 -->
      <button
        type="button"
        @click.stop="handleToggle"
        :disabled="watchlistStore.isPending(movie.id)"
        :aria-pressed="isWatchlisted"
        :aria-label="isWatchlisted ? '찜 해제' : '찜하기'"
        class="absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center bg-surface/80 backdrop-blur-sm text-lg disabled:opacity-50"
        :class="isWatchlisted ? 'text-danger' : 'text-text-muted hover:text-danger'"
      >
        {{ isWatchlisted ? '♥' : '♡' }}
      </button>
    </div>

    <!-- Info -->
    <div class="p-3.5">
      <h3 class="font-semibold text-text-primary text-sm truncate">
        {{ movie.title }}
      </h3>
      <p class="text-xs text-text-muted mt-1.5">
        {{ movie.release_date ? movie.release_date.slice(0, 4) : '-' }}
        <span v-if="movie.genres" class="ml-1.5">
          · {{ movie.genres.slice(0, 2).join(', ') }}
        </span>
      </p>
      <!-- Rating badge -->
      <div v-if="movie.mean_rating" class="mt-2.5 inline-flex items-center gap-1 bg-accent/10 text-accent text-xs font-semibold px-2 py-0.5 rounded-full">
        <span>★</span>
        <span>{{ movie.mean_rating.toFixed(1) }}</span>
      </div>
    </div>

  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Movie } from '../types'
import { useWatchlistStore } from '../stores/watchlist'
import { useAuthStore } from '../stores/auth'

const props = defineProps<{
  movie: Movie
}>()

const watchlistStore = useWatchlistStore()
const authStore = useAuthStore()

const isWatchlisted = computed(() => watchlistStore.has(props.movie.id))

// 토글 진행 중 여부는 스토어가 movie_id 기준으로 관리함(watchlistStore.isPending) -
// 같은 영화 카드가 추천 섹션과 전체 목록에 동시에 떠 있는 경우처럼, 서로 다른
// 컴포넌트 인스턴스가 같은 영화를 거의 동시에 토글해도 store.toggle()이
// 재진입을 막아주고, 두 인스턴스 모두 버튼이 비활성화된 것으로 보임
const handleToggle = async () => {
  if (!authStore.isLoggedIn) return
  try {
    await watchlistStore.toggle(props.movie.id)
  } catch (e) {
    console.error('찜 토글 실패:', e)
  }
}
</script>