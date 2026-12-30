import axios, { type AxiosResponse } from 'axios'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import client, { captureAuthSession, resetAuthSession } from '../api/client'
import { useAuthStore } from './auth'

const interests = vi.hoisted(() => ({ fetchIds: vi.fn(), clear: vi.fn() }))
vi.mock('./notInterested', () => ({ useNotInterestedStore: () => interests }))

const originalAdapter = client.defaults.adapter
const tokens = { access_token: 'A', refresh_token: 'rA' }
const profile = { id: 2, username: 'current' }
const dispatches: { url?: string, authorization: unknown, body: unknown }[] = []
const redirect = vi.fn()
let mode: 'normal' | 'hold' | 'rotate' | 'offline'
let finishMe: (success: boolean) => void

beforeEach(() => {
  vi.clearAllMocks()
  resetAuthSession()
  setActivePinia(createPinia())
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: storage.set.bind(storage),
    removeItem: storage.delete.bind(storage),
  })
  vi.stubGlobal('window', { location: { set href(url: string) { redirect(url) } } })
  mode = 'normal'
  dispatches.length = 0
  vi.spyOn(axios, 'post').mockResolvedValue({ data: { access_token: 'B', refresh_token: 'rB' } })
  client.defaults.adapter = async config => {
    const url = config.url
    dispatches.push({ url, authorization: config.headers.Authorization, body: config.data })
    const response = { config, status: 200, headers: {}, statusText: 'OK' }
    if (url === '/api/v1/auth/login') return { ...response, data: tokens }
    if (mode === 'hold' && url === '/api/v1/auth/me') {
      mode = 'normal'
      return new Promise<AxiosResponse>((resolve, reject) => {
        finishMe = success => {
          if (success) resolve({ ...response, data: { id: 1, username: 'old' } })
          else reject(new Error('old profile failed'))
        }
      })
    }
    if (mode === 'rotate') {
      mode = 'normal'
      throw Object.assign(new Error('401'), { config, response: { ...response, status: 401 } })
    }
    if (mode === 'offline') throw new Error('offline')
    return { ...response, data: url === '/api/v1/auth/me' ? profile : null }
  }
})

afterEach(() => {
  client.defaults.adapter = originalAdapter
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function login() {
  const store = useAuthStore()
  await store.login('current@example.com', 'password')
  return store
}

it.each(['success', 'failure'])('ignores old /me %s after login with identical tokens', async outcome => {
  const store = await login()
  mode = 'hold'
  const old = store.fetchUser()
  await login()
  expect(interests.fetchIds).toHaveBeenCalledTimes(2)
  finishMe(outcome === 'success')
  await old
  expect(store.user).toEqual(profile)
  expect(store.token).toBe('A')
  expect(store.isLoggedIn).toBe(true)
  expect(localStorage.getItem('access_token')).toBe('A')
  expect(localStorage.getItem('refresh_token')).toBe('rA')
  expect(interests.fetchIds).toHaveBeenCalledTimes(2)
  expect(interests.clear).not.toHaveBeenCalled()
  expect(dispatches).toHaveLength(5)
  expect(axios.post).not.toHaveBeenCalled()
  expect(redirect).not.toHaveBeenCalled()
})

it('populates the profile when login /me rotates the pair', async () => {
  mode = 'rotate'
  const store = await login()
  expect(axios.post).toHaveBeenCalledTimes(1)
  expect(dispatches[2]).toMatchObject({ url: '/api/v1/auth/me', authorization: 'bearer B' })
  expect(store.user).toEqual(profile)
  expect(interests.fetchIds).toHaveBeenCalledTimes(1)
  expect(localStorage.getItem('access_token')).toBe('B')
  expect(localStorage.getItem('refresh_token')).toBe('rB')
})

it.each(['rotate', 'offline'] as const)('clears local state on logout (%s)', async scenario => {
  const store = await login()
  expect(store.user).toEqual(profile)
  mode = scenario
  await store.logout()
  expect(dispatches[2]?.url).toBe('/api/v1/auth/logout')
  expect(axios.post).toHaveBeenCalledTimes(scenario === 'rotate' ? 1 : 0)
  if (scenario === 'rotate') {
    expect(dispatches[3]).toMatchObject({ url: '/api/v1/auth/logout', authorization: 'bearer B' })
  }
  expect(store.user).toBeNull()
  expect(store.token).toBeNull()
  expect(store.isLoggedIn).toBe(false)
  expect(localStorage.getItem('access_token')).toBeNull()
  expect(localStorage.getItem('refresh_token')).toBeNull()
  expect(interests.clear).toHaveBeenCalledTimes(1)
})

it('invalidates the pre-logout session even if identical tokens return', async () => {
  const store = await login()
  const valid = captureAuthSession()
  expect(valid()).toBe(true)
  await store.logout()
  for (const [key, value] of Object.entries(tokens)) localStorage.setItem(key, value)
  expect(valid()).toBe(false)
})
