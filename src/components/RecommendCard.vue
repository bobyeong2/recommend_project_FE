<template>
  <div
    role="button"
    tabindex="0"
    @keydown.enter.self="activateCard($event)"
    @keydown.space.self="activateCard($event)"
    class="relative min-w-[180px] max-w-[180px] flex-shrink-0 bg-surface-raised rounded-xl overflow-hidden cursor-pointer border border-border-subtle hover:border-accent-dim transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-accent/5"
  >

    <button
      type="button"
      class="absolute top-2 right-2 size-8 rounded-full text-text-muted hover:text-danger disabled:opacity-50"
      title="관심없음"
      :aria-label="item.title + ' 관심없음'"
      :disabled="notInterested.isPending(item.movie_id)"
      @click.stop="emit('dismissed', item.movie_id)"
    >✕</button>

    <div v-if="header" class="bg-gradient-to-r from-accent/20 to-accent/5 pl-3.5 pr-10 py-3 border-b border-border-subtle text-accent text-sm font-bold">
      {{ header }}
    </div>

    <!-- Movie info -->
    <div class="p-3.5">
      <h3 :class="{ 'pr-7': !header }" class="font-semibold text-text-primary text-sm line-clamp-2 h-10 leading-5">
        {{ item.title }}
      </h3>

      <p v-if="item.genres" class="text-xs text-text-muted mt-2 truncate">
        {{ item.genres }}
      </p>

      <!-- Reason tag -->
      <div v-if="item.reason && item.reason !== header" class="mt-3">
        <span class="inline-block text-xs font-medium px-2 py-0.5 rounded-full bg-accent/10 text-accent">
          {{ item.reason }}
        </span>
      </div>
    </div>

  </div>
</template>

<script setup lang="ts">
import { activateCard } from './activateCard'
import { computed } from 'vue'
import { useNotInterestedStore } from '../stores/notInterested'
import type { RecommendationItem } from '../types'

const emit = defineEmits<{ dismissed: [movieId: number] }>()
const notInterested = useNotInterestedStore()

const props = defineProps<{
  item: RecommendationItem
}>()

const header = computed(() => {
  switch (props.item.strategy) {
    case 'popular':
      return '평균 평점 ' + props.item.predicted_rating.toFixed(1) + '/10'
    case 'content_based':
      return '선호 장르 기반'
    case 'hybrid':
      return '맞춤 추천'
    default:
      return null
  }
})
</script>
