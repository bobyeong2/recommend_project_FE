<template>
  <div class="min-h-screen flex items-center justify-center -mt-8">
    <div class="w-full max-w-sm">

      <div class="text-center mb-8">
        <span class="text-4xl">🎬</span>
        <h1 class="text-2xl font-bold text-accent mt-3 tracking-wide">BOB MOVIE</h1>
      </div>

      <div class="bg-surface-raised border border-border-subtle rounded-2xl p-7 text-center">
        <h2 class="text-lg font-semibold text-text-primary mb-5">이메일 인증</h2>

        <p v-if="status === 'loading'" class="text-text-muted text-sm">인증 처리 중...</p>

        <div v-else-if="status === 'success'" class="bg-success/10 border border-success/20 text-success p-3 rounded-lg text-sm">
          이메일이 인증되었습니다
        </div>

        <div v-else class="bg-danger/10 border border-danger/20 text-danger p-3 rounded-lg text-sm">
          유효하지 않거나 만료된 링크입니다
        </div>

        <RouterLink
          to="/movies"
          class="inline-block mt-5 text-accent hover:text-accent-hover font-medium text-sm"
        >
          영화 보러 가기
        </RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { confirmEmailVerification } from '../api/auth'
import { useAuthStore } from '../stores/auth'

const route = useRoute()
const authStore = useAuthStore()
const status = ref<'loading' | 'success' | 'error'>('loading')

onMounted(async () => {
  const token = typeof route.query.token === 'string' ? route.query.token : ''
  if (!token) {
    status.value = 'error'
    return
  }
  try {
    await confirmEmailVerification(token)
    status.value = 'success'
    // 지금 로그인된 사용자가 인증한 계정과 같다면, 로컬 user 상태(is_verified)도
    // 갱신함 - 안 그러면 인증 직후 프로필 페이지로 가도 여전히 "미인증"으로 보임
    if (authStore.isLoggedIn) {
      await authStore.fetchUser()
    }
  } catch {
    status.value = 'error'
  }
})
</script>
