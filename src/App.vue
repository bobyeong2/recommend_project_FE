<template>
  <div class="min-h-screen bg-surface">
    <NavBar v-if="authStore.isLoggedIn" />
    <main class="max-w-7xl mx-auto px-6 py-8">
      <p v-if="authStore.restoreFailed" role="alert">로그인 상태를 확인하지 못했습니다. <button class="underline" @click="reload">다시 시도</button></p>
      <RouterView />
    </main>
  </div>
</template>

<script setup lang="ts">
import { RouterView } from 'vue-router'
import { useAuthStore } from './stores/auth'
import NavBar from './components/NavBar.vue'

const reload = () => window.location.reload()
const authStore = useAuthStore()
</script>