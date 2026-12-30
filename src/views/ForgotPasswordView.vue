<template>
  <div class="min-h-screen flex items-center justify-center -mt-8">
    <div class="w-full max-w-sm">

      <div class="text-center mb-8">
        <span class="text-4xl">🎬</span>
        <h1 class="text-2xl font-bold text-accent mt-3 tracking-wide">BOB MOVIE</h1>
      </div>

      <div class="bg-surface-raised border border-border-subtle rounded-2xl p-7">
        <h2 class="text-lg font-semibold text-text-primary mb-2">비밀번호 재설정</h2>
        <p class="text-text-muted text-xs mb-5">
          가입하신 이메일 주소를 입력하시면 재설정 링크를 보내드립니다
        </p>

        <div v-if="submitted" class="bg-success/10 border border-success/20 text-success p-3 rounded-lg mb-5 text-sm">
          {{ resultMessage }}
        </div>

        <form v-else @submit.prevent="handleSubmit">
          <div class="mb-6">
            <label class="block text-xs font-medium text-text-secondary mb-1.5">이메일</label>
            <input
              v-model="email"
              type="email"
              placeholder="example@email.com"
              class="w-full bg-surface-overlay border border-border-subtle rounded-lg px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
            />
          </div>

          <button
            type="submit"
            :disabled="isLoading || !email"
            class="w-full bg-accent text-surface font-semibold py-2.5 rounded-lg hover:bg-accent-hover disabled:opacity-50 text-sm"
          >
            {{ isLoading ? '전송 중...' : '재설정 링크 보내기' }}
          </button>
        </form>

        <p class="mt-5 text-center text-xs text-text-muted">
          <RouterLink to="/login" class="text-accent hover:text-accent-hover font-medium">
            로그인으로 돌아가기
          </RouterLink>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { requestPasswordReset } from '../api/auth'

const email = ref('')
const isLoading = ref(false)
const submitted = ref(false)
const resultMessage = ref('')

const handleSubmit = async () => {
  if (!email.value) return
  isLoading.value = true
  try {
    const result = await requestPasswordReset(email.value)
    resultMessage.value = result.message
  } catch {
    // 이 요청은 실패해도(네트워크 등) 이메일 존재 여부를 드러내지 않기 위해
    // 동일한 안내 문구를 보여줌
    resultMessage.value = '해당 이메일로 가입된 계정이 있다면 재설정 링크를 보냈습니다'
  } finally {
    isLoading.value = false
    submitted.value = true
  }
}
</script>
