import axios, { type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import client, { accessToken, captureAuthSession, resetAuthSession } from './client'

const originalAdapter = client.defaults.adapter
const redirect = vi.fn()
const responseToken = (access_token: string) => ({ access_token, token_type: 'bearer' })
const save = resetAuthSession
const checkToken = (token: string) => expect(accessToken.value).toBe(token)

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
const rotations: ReturnType<typeof defer<{ data: ReturnType<typeof responseToken> }>>[] = []
// Let all Axios promise chains run before examining the next dispatch.
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

beforeEach(() => {
  setActivePinia(createPinia())
  requests.length = rotations.length = 0
  redirect.mockClear()
  vi.stubGlobal('localStorage', { setItem: vi.fn() })
  vi.stubGlobal('window', { location: { set href(url: string) { redirect(url) } } })
  save('A')
  client.defaults.adapter = config => {
    const request = dispatch(config)
    requests.push(request)
    return request.promise
  }
  vi.spyOn(axios, 'post').mockImplementation(() => {
    const rotation = defer<{ data: ReturnType<typeof responseToken> }>()
    rotations.push(rotation)
    return rotation.promise
  })
})

afterEach(() => {
  expect(localStorage.setItem).not.toHaveBeenCalled()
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
  rotations[rotations.length - 1]!.resolve({ data: responseToken(token) })
  await flush()
  requests[requests.length - 1]!.ok()
  await result
  checkToken(token)
}

it('rejects a late 401 across a reset with identical credentials', async () => {
  const old = client.get('/old')
  resetAuthSession('A')
  await rejectLate(old, 0)
})

it.each(['success', 'failure'])('ignores stale refresh %s without losing the newer refresh', async outcome => {
  const old = expect(client.get('/old')).rejects.toThrow('401')
  requests[0]!.unauthorized()
  await flush()
  resetAuthSession('A')
  const current = client.get('/current')
  requests[1]!.unauthorized()
  await flush()
  expect(rotations).toHaveLength(2)
  if (outcome === 'success') rotations[0]!.resolve({ data: responseToken('stale') })
  else rotations[0]!.reject(Object.assign(new Error('expired'), { response: { status: 401 } }))
  await old
  checkToken('A')
  expect(requests).toHaveLength(2)
  expect(redirect).not.toHaveBeenCalled()

  const joining = client.get('/joining')
  requests[2]!.unauthorized()
  await flush()
  expect(rotations).toHaveLength(2)
  rotations[1]!.resolve({ data: responseToken('B') })
  await flush()
  expect(requests.slice(3).map(r => r.url).sort()).toEqual(['/current', '/joining'])
  for (const replay of requests.slice(3)) replay.ok()
  await Promise.all([current, joining])
  checkToken('B')
})

it('rejects an account switch', async () => {
  const old = client.get('/old')
  save('X')
  await rejectLate(old, 0)
})

it('replays a late 401 with the latest token across multiple same-session rotations', async () => {
  const old = client.get('/old')
  await rotate('B')
  await rotate('C')
  requests[0]!.unauthorized()
  await flush()
  expect(requests[5]!.headers.Authorization).toBe('bearer C')
  requests[5]!.ok()
  await old
  expect(rotations).toHaveLength(2)
})

it('rejects a held request after rotation and session replacement', async () => {
  const old = client.get('/old')
  await rotate('B')
  resetAuthSession('B')
  await rejectLate(old, 0)
})

it('shares refresh, preserves bodies on both replay paths and rejects the held request after account switch', async () => {
  const body = { id: 7, options: { all: false } }
  const first = client.post('/first', body)
  const second = client.post('/second', body)
  const held = client.post('/held', body)
  const late = client.post('/late', body)
  requests[0]!.unauthorized()
  requests[1]!.unauthorized()
  await flush()
  expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/refresh$/), undefined, { withCredentials: true, headers: { 'X-CSRF-Guard': '1' } })
  expect(axios.post).toHaveBeenCalledTimes(1)
  rotations[0]!.resolve({ data: responseToken('B') })
  await flush()
  requests[3]!.unauthorized()
  await flush()
  expect(requests.slice(4).map(r => r.url).sort()).toEqual(['/first', '/late', '/second'])
  for (const [index, request] of requests.entries()) {
    const token = index < 4 ? 'A' : 'B'
    expect(request.headers.Authorization).toBe('bearer ' + token)
    expect(JSON.parse(request.body)).toEqual(body)
  }
  resetAuthSession('A')
  save('X')
  await rejectLate(held, 2)
  for (const replay of requests.slice(4)) replay.ok()
  await Promise.all([first, second, late])
  expect(axios.post).toHaveBeenCalledTimes(1)
  checkToken('X')
})

it('stops after a replay also returns 401', async () => {
  const result = client.get('/protected')
  requests[0]!.unauthorized()
  await flush()
  rotations[0]!.resolve({ data: responseToken('B') })
  await flush()
  await rejectLate(result, 1)
  expect(rotations).toHaveLength(1)
})

it.each(['/auth/login', '/auth/register'])('skips refresh for %s', async path => {
  await rejectLate(client.post(path), 0)
  checkToken('A')
})

it('invalidates the session, clears access and redirects once on refresh failure', async () => {
  const valid = captureAuthSession()
  const rejected = expect(client.get('/protected')).rejects.toThrow('401')
  requests[0]!.unauthorized()
  await flush()
  rotations[0]!.reject(Object.assign(new Error('expired'), { response: { status: 401 } }))
  await rejected
  expect(requests).toHaveLength(1)
  expect(rotations).toHaveLength(1)
  expect(accessToken.value).toBeNull()
  expect(redirect.mock.calls).toEqual([['/login']])
  save('A')
  expect(valid()).toBe(false)
})

it('propagates a transient refresh failure without ending the session', async () => {
  const result = expect(client.get('/protected')).rejects.toThrow('offline')
  requests[0]!.unauthorized()
  await flush()
  rotations[0]!.reject(new Error('offline'))
  await result
  checkToken('A')
  expect(redirect).not.toHaveBeenCalled()
})
