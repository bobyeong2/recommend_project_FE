import axios, { type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import client, { captureAuthSession, resetAuthSession } from './client'

const originalAdapter = client.defaults.adapter
const redirect = vi.fn()
const pair = (access_token: string) => ({ access_token, refresh_token: 'r' + access_token })
function save(token: string) {
  for (const [key, value] of Object.entries(pair(token))) localStorage.setItem(key, value)
}
function checkStorage(token: string) {
  expect(localStorage.getItem('access_token')).toBe(token)
  expect(localStorage.getItem('refresh_token')).toBe('r' + token)
}

function defer<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

function dispatch(config: InternalAxiosRequestConfig) {
  const pending = defer<AxiosResponse>()
  const response = { config, headers: {}, statusText: '', data: {}, status: 200 }
  return {
    url: config.url,
    headers: config.headers.toJSON(),
    body: config.data as string,
    promise: pending.promise,
    ok: () => pending.resolve(response),
    unauthorized: () => pending.reject(Object.assign(new Error('401'), {
      config, response: { ...response, status: 401 },
    })),
  }
}

const requests: ReturnType<typeof dispatch>[] = []
const rotations: ReturnType<typeof defer<{ data: ReturnType<typeof pair> }>>[] = []
// Let all Axios promise chains run before examining the next dispatch.
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

beforeEach(() => {
  setActivePinia(createPinia())
  resetAuthSession()
  requests.length = rotations.length = 0
  redirect.mockClear()
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: storage.set.bind(storage),
    removeItem: storage.delete.bind(storage),
  })
  vi.stubGlobal('window', { location: { set href(url: string) { redirect(url) } } })
  save('A')
  client.defaults.adapter = config => {
    const request = dispatch(config)
    requests.push(request)
    return request.promise
  }
  vi.spyOn(axios, 'post').mockImplementation(() => {
    const rotation = defer<{ data: ReturnType<typeof pair> }>()
    rotations.push(rotation)
    return rotation.promise
  })
})

afterEach(() => {
  client.defaults.adapter = originalAdapter
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function rejectLate(result: Promise<unknown>, index: number) {
  const count = requests.length
  const refreshes = rotations.length
  const rejected = expect(result).rejects.toThrow('401')
  requests[index]!.unauthorized()
  await rejected
  expect(requests).toHaveLength(count)
  expect(axios.post).toHaveBeenCalledTimes(refreshes)
  expect(redirect).not.toHaveBeenCalled()
}

async function rotate(token: string) {
  const result = client.get('/rotate')
  requests[requests.length - 1]!.unauthorized()
  await flush()
  rotations[rotations.length - 1]!.resolve({ data: pair(token) })
  await flush()
  requests[requests.length - 1]!.ok()
  await result
  checkStorage(token)
}

it('rejects a late 401 across a reset with identical credentials', async () => {
  const old = client.get('/old')
  resetAuthSession()
  await rejectLate(old, 0)
})

it.each(['success', 'failure'])('ignores stale refresh %s without losing the newer refresh', async outcome => {
  const old = expect(client.get('/old')).rejects.toThrow('401')
  requests[0]!.unauthorized()
  await flush()
  resetAuthSession()
  const current = client.get('/current')
  requests[1]!.unauthorized()
  await flush()
  expect(rotations).toHaveLength(2)
  if (outcome === 'success') rotations[0]!.resolve({ data: pair('stale') })
  else rotations[0]!.reject(new Error('expired'))
  await old
  checkStorage('A')
  expect(requests).toHaveLength(2)
  expect(redirect).not.toHaveBeenCalled()

  const joining = client.get('/joining')
  requests[2]!.unauthorized()
  await flush()
  expect(rotations).toHaveLength(2)
  rotations[1]!.resolve({ data: pair('B') })
  await flush()
  expect(requests.slice(3).map(r => r.url).sort()).toEqual(['/current', '/joining'])
  for (const replay of requests.slice(3)) replay.ok()
  await Promise.all([current, joining])
  checkStorage('B')
})

it('rejects an unexplained storage swap', async () => {
  const old = client.get('/old')
  save('X')
  await rejectLate(old, 0)
})

it('rejects A after A to B to C', async () => {
  const old = client.get('/old')
  await rotate('B')
  await rotate('C')
  await rejectLate(old, 0)
})

it('rejects when only the refresh half of the recorded output changed', async () => {
  const old = client.get('/old')
  await rotate('B')
  localStorage.setItem('refresh_token', 'other')
  await rejectLate(old, 0)
})

it('shares refresh, rewrites both replay paths and rejects the held request after account switch', async () => {
  const body = { refresh_token: 'rA', id: 7, options: { all: false } }
  const first = client.post('/first', body)
  const second = client.post('/second', body)
  const held = client.post('/held', body)
  const late = client.post('/late', body)
  requests[0]!.unauthorized()
  requests[1]!.unauthorized()
  await flush()
  expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/refresh$/), { refresh_token: 'rA' })
  expect(axios.post).toHaveBeenCalledTimes(1)
  rotations[0]!.resolve({ data: pair('B') })
  await flush()
  requests[3]!.unauthorized()
  await flush()
  expect(requests.slice(4).map(r => r.url).sort()).toEqual(['/first', '/late', '/second'])
  for (const [index, request] of requests.entries()) {
    const token = index < 4 ? 'A' : 'B'
    expect(request.headers.Authorization).toBe('bearer ' + token)
    expect(JSON.parse(request.body)).toEqual({ ...body, refresh_token: 'r' + token })
  }
  resetAuthSession()
  save('X')
  await rejectLate(held, 2)
  for (const replay of requests.slice(4)) replay.ok()
  await Promise.all([first, second, late])
  expect(axios.post).toHaveBeenCalledTimes(1)
  checkStorage('X')
})

it('stops after a replay also returns 401', async () => {
  const result = client.get('/protected')
  requests[0]!.unauthorized()
  await flush()
  rotations[0]!.resolve({ data: pair('B') })
  await flush()
  await rejectLate(result, 1)
  expect(rotations).toHaveLength(1)
})

it.each(['/auth/login', '/auth/register'])('skips refresh for %s', async path => {
  await rejectLate(client.post(path), 0)
  checkStorage('A')
})

it('invalidates the session, clears both tokens and redirects once on refresh failure', async () => {
  const valid = captureAuthSession()
  const rejected = expect(client.get('/protected')).rejects.toThrow('401')
  requests[0]!.unauthorized()
  await flush()
  rotations[0]!.reject(new Error('expired'))
  await rejected
  expect(requests).toHaveLength(1)
  expect(rotations).toHaveLength(1)
  expect(localStorage.getItem('access_token')).toBeNull()
  expect(localStorage.getItem('refresh_token')).toBeNull()
  expect(redirect.mock.calls).toEqual([['/login']])
  save('A')
  expect(valid()).toBe(false)
})
