import type { AxiosError } from 'axios'
import { accessToken as token, captureAuthSession, resetAuthSession } from '../api/client'
import { defineStore } from 'pinia'
import { useNotInterestedStore } from './notInterested'
import { ref, computed, watch } from 'vue'
import type { User } from '../types'
import { login as loginApi, register as registerApi, getMe, logout as logoutApi, refreshToken } from '../api/auth'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const isLoggedIn = computed(() => !!token.value)
  const restoreFailed = ref(false)
  let initialization: Promise<void> | undefined

  const fetchUser = async () => {
    const current = captureAuthSession()
    try {
      const profile = await getMe()
      if (!current()) return
      user.value = profile
      void useNotInterestedStore().fetchIds()
    } catch (error) {
      if (current()) throw error
    }
  }

  const restore = async () => {
    const current = captureAuthSession()
    try {
      await refreshToken()
      if (current()) await fetchUser()
    } catch (error) {
      if (!current()) return
      if ((error as AxiosError).response?.status === 401 && !token.value) return
      restoreFailed.value = true
    }
  }

  const bootstrap = () => initialization ??= restore()

  const login = async (email: string, password: string) => {
    const response = await loginApi({ email, password })
    resetAuthSession(response.access_token)
    restoreFailed.value = false
    user.value = null
    await fetchUser()
  }

  const register = async (email: string, username: string, password: string) => {
    await registerApi({ email, username, password })
    await login(email, password)
  }

  const logout = async () => {
    const current = captureAuthSession()
    try {
      await logoutApi()
    } catch {
      // Local sign-out still applies if the server is unavailable.
    }
    if (current()) resetAuthSession()
  }

  return { user, token, isLoggedIn, restoreFailed, bootstrap, login, register, logout, fetchUser }
})

// The client owns one token across Pinia instances. Resolve the stores at reset time.
const stopWatchingToken = watch(token, value => {
  if (value) return
  useAuthStore().user = null
  useNotInterestedStore().clear()
}, { flush: 'sync' })

if (import.meta.hot) import.meta.hot.dispose(stopWatchingToken)
