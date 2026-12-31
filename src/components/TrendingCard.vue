<template>
  <div
    :role="item.movie_id ? 'button' : undefined"
    :tabindex="item.movie_id ? 0 : undefined"
    @keydown.enter.self="item.movie_id && activateCard($event)"
    @keydown.space.self="item.movie_id && activateCard($event)"
    class="relative bg-surface-raised rounded-xl overflow-hidden border border-border-subtle transition-all duration-300 w-40 flex-shrink-0"
    :class="{ 'group cursor-pointer hover:border-accent-dim hover:-translate-y-1 hover:shadow-lg hover:shadow-accent/5': item.movie_id }"
  >
    <!-- Poster -->
    <div class="aspect-[2/3] bg-surface-overlay overflow-hidden">
      <img
        v-if="item.poster_path && failedPoster !== item.poster_path"
        :key="item.poster_path"
        loading="lazy"
        @error="failedPoster = item.poster_path"
        :src="`https://image.tmdb.org/t/p/w342${item.poster_path}`"
        :alt="item.title"
        class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
      />
      <div v-else class="w-full h-full flex items-center justify-center text-text-muted text-sm">
        포스터 없음
      </div>

      <!-- DB에 없는(미매칭) 영화는 TMDB 전용임을 표시 -->
      <span
        v-if="!item.movie_id"
        class="absolute top-2 right-2 bg-black/70 text-white text-[10px] px-2 py-0.5 rounded-full"
      >
        TMDB
      </span>
    </div>

    <!-- Info -->
    <div class="p-3">
      <h3 class="font-semibold text-text-primary text-sm truncate">{{ item.title }}</h3>
      <p class="text-xs text-text-muted mt-1">
        {{ item.release_date ? item.release_date.slice(0, 4) : '-' }}
      </p>
      <div
        v-if="item.vote_average"
        class="mt-2 inline-flex items-center gap-1 bg-accent/10 text-accent text-xs font-semibold px-2 py-0.5 rounded-full"
      >
        <span>★</span>
        <span>{{ item.vote_average.toFixed(1) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { activateCard } from './activateCard'
import { ref } from 'vue'
import type { TrendingItem } from '../types'

const failedPoster = ref<string | null>(null)

defineProps<{
  item: TrendingItem
}>()
</script>
