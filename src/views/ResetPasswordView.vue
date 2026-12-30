<template>
  <div class="min-h-screen flex items-center justify-center -mt-8">
    <div class="w-full max-w-sm">

      <div class="text-center mb-8">
        <span class="text-4xl">🎬</span>
        <h1 class="text-2xl font-bold text-accent mt-3 tracking-wide">BOB MOVIE</h1>
      </div>

      <div class="bg-surface-raised border border-border-subtle rounded-2xl p-7">
        <h2 class="text-lg font-semibold text-text-primary mb-5">새 비밀번호 설정</h2>

        <div v-if="!token" class="bg-danger/10 border border-danger/20 text-danger p-3 rounded-lg text-sm">
          유효하지 않은 링크입니다. 재설정을 다시 요청해주세요.
        </div>

        <template v-else-if="succeeded">
          <div class="bg-success/10 border border-success/20 text-success p-3 rounded-lg mb-5 text-sm">
            비밀번호가 변경되었습니다. 새 비밀번호로 로그인해주세요.
          </div>
          <RouterLink
            to="/login"
            class="block w-full text-center bg-accent text-surface font-semibold py-2.5 rounded-lg hover:bg-accent-hover text-sm"
          >
            로그인하러 가기
          </RouterLink>
        </template>

        <form v-else @submit.prevent="handleSubmit">
          <div v-if="error" class="bg-danger/10 border border-danger/20 text-danger p-3 rounded-lg mb-5 text-sm">
            {{ error }}
          </div>

          <div class="mb-6">
            <label class="block text-xs font-medium text-text-secondary mb-1.5">새 비밀번호</label>
            <input
              v-model="newPassword"
              type="password"
              placeholder="8자 이상, 영문+숫자+특수문자"
              class="w-full bg-surface-overlay border border-border-subtle rounded-lg px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
            />
          </div>

          <button
            type="submit"
            :disabled="isLoading || !newPassword"
            class="w-full bg-accent text-surface font-semibold py-2.5 rounded-lg hover:bg-accent-hover disabled:opacity-50 text-sm"
          >
            {{ isLoading ? '변경 중...' : '비밀번호 변경' }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { confirmPasswordReset } from '../api/auth'
import { useAuthStore } from '../stores/auth'

const route = useRoute()
const authStore = useAuthStore()

// computed로 둬서, 같은 컴포넌트 인스턴스가 재사용되는 쿼리만 바뀌는 네비게이션
// (예: 이미 열려있는 탭에서 다른 재설정 메일 링크를 또 염)에도 토큰이 최신
// 쿼리값을 따라가게 함 - setup 시점에 한 번만 읽는 plain const였다면 그런
// 경우 이전 토큰이 그대로 남아있었음
const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))

const newPassword = ref('')
const isLoading = ref(false)
const succeeded = ref(false)
const error = ref('')

// 쿼리가 바뀌면(새 링크) 이전 입력/결과 상태를 들고 있지 않게 초기화함
watch(token, () => {
  newPassword.value = ''
  succeeded.value = false
  error.value = ''
})

// FastAPI는 pydantic 검증 실패(422) 시 detail을 {msg, loc, ...} 객체 배열로,
// 그 외(400 등)에는 문자열로 내려줌 - 배열을 그대로 화면에 찍으면 JSON이 그대로
// 보이는데, 그 안의 input 필드에 방금 입력한 비밀번호 원문이 들어있어서 본인
// 화면에 자기 비밀번호가 그대로 노출되는 문제가 있었음. msg만 뽑아서 보여줌
const extractErrorMessage = (e: any, fallback: string): string => {
  const detail = e?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const messages = detail.map((d: any) => d?.msg).filter(Boolean)
    if (messages.length) return messages.join(', ')
  }
  return fallback
}

const handleSubmit = async () => {
  if (!newPassword.value) return
  isLoading.value = true
  error.value = ''
  try {
    await confirmPasswordReset(token.value, newPassword.value)
    succeeded.value = true
    // 이 브라우저에 로그인 상태가 남아있었다면(예: 본인이 로그인된 채로 재설정도
    // 같이 한 경우), 로컬 세션을 비워서 "로그인하러 가기"가 /login의 게스트 전용
    // 가드에 막혀 /movies로 튕기지 않고 실제로 로그인 폼을 보여주게 함 - 어차피
    // 서버에서는 재설정으로 token_version이 올라서 기존 토큰이 곧 무효가 됨
    if (authStore.isLoggedIn) {
      await authStore.logout().catch(() => {})
    }
  } catch (e: any) {
    error.value = extractErrorMessage(e, '비밀번호 변경에 실패했습니다')
  } finally {
    isLoading.value = false
  }
}
</script>
