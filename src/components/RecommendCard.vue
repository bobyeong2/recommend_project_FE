<template>
  <div class="min-w-[180px] max-w-[180px] flex-shrink-0 bg-surface-raised rounded-xl overflow-hidden cursor-pointer border border-border-subtle hover:border-accent-dim transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-accent/5">

    <!-- Score header -->
    <div class="relative bg-gradient-to-r from-accent/20 to-accent/5 px-3.5 py-3 border-b border-border-subtle">
      <button
        type="button"
        class="absolute top-2 right-2 size-8 rounded-full text-text-muted hover:text-danger disabled:opacity-50"
        title="관심없음"
        :aria-label="item.title + ' 관심없음'"
        :disabled="notInterested.isPending(item.movie_id)"
        @click.stop="emit('dismissed', item.movie_id)"
      >✕</button>
      <div class="flex items-baseline gap-1.5">
        <span class="text-accent text-xl font-bold">{{ item.predicted_rating.toFixed(1) }}</span>
        <span class="text-text-muted text-xs">/10</span>
      </div>
      <p class="text-xs text-text-muted mt-0.5">예측 평점</p>
    </div>

    <!-- Movie info -->
    <div class="p-3.5">
      <h3 class="font-semibold text-text-primary text-sm line-clamp-2 h-10 leading-5">
        {{ item.title }}
      </h3>

      <p v-if="item.genres" class="text-xs text-text-muted mt-2 truncate">
        {{ item.genres }}
      </p>

      <!-- Reason tag -->
      <div class="mt-3">
        <span class="inline-block text-xs font-medium px-2 py-0.5 rounded-full bg-accent/10 text-accent">
          {{ reasonText }}
        </span>
      </div>
    </div>

  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useNotInterestedStore } from '../stores/notInterested'
import type { RecommendationItem } from '../types'

const emit = defineEmits<{ dismissed: [movieId: number] }>()
const notInterested = useNotInterestedStore()

const props = defineProps<{
  item: RecommendationItem
}>()

// 배지에는 백엔드가 실제로 내려주는 strategy 식별자(popular/content_based/hybrid)로
// 매칭함. reason은 한국어 설명 문장이라 switch 비교 대상이 될 수 없었음(과거 버그).
const reasonText = computed(() => {
  switch (props.item.strategy) {
    case 'popular':
      return '인기 영화'
    case 'content_based':
      return '장르 유사'
    case 'hybrid':
      return 'AI 하이브리드'
    default:
      return props.item.reason ?? '맞춤 추천'
  }
})
</script>
