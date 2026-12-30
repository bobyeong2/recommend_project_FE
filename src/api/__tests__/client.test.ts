import { describe, it, expect } from 'vitest'
import { shouldSkipRefresh, withFreshRefreshToken } from '../client'

describe('shouldSkipRefresh', () => {
  it('skips refresh handling for login', () => {
    expect(shouldSkipRefresh('/api/v1/auth/login')).toBe(true)
  })

  it('skips refresh handling for register', () => {
    expect(shouldSkipRefresh('/api/v1/auth/register')).toBe(true)
  })

  it('does not skip refresh handling for other endpoints', () => {
    expect(shouldSkipRefresh('/api/v1/recommendations')).toBe(false)
    expect(shouldSkipRefresh('/api/v1/auth/logout')).toBe(false)
    expect(shouldSkipRefresh('/api/v1/auth/refresh')).toBe(false)
  })

  it('handles an undefined url safely', () => {
    expect(shouldSkipRefresh(undefined)).toBe(false)
  })
})

describe('withFreshRefreshToken', () => {
  it('replaces refresh_token in a plain object body', () => {
    const result = withFreshRefreshToken({ refresh_token: 'old' }, 'new')
    expect(result).toEqual({ refresh_token: 'new' })
  })

  it('replaces refresh_token in a JSON-stringified body (axios serializes before error.config.data is read)', () => {
    const result = withFreshRefreshToken(JSON.stringify({ refresh_token: 'old' }), 'new')
    expect(result).toBe(JSON.stringify({ refresh_token: 'new' }))
  })

  it('leaves a body without refresh_token untouched', () => {
    const body = { some_other_field: 1 }
    expect(withFreshRefreshToken(body, 'new')).toEqual(body)
  })

  it('leaves non-JSON string bodies untouched instead of throwing', () => {
    expect(withFreshRefreshToken('not json', 'new')).toBe('not json')
  })

  it('leaves undefined bodies (GET requests) untouched', () => {
    expect(withFreshRefreshToken(undefined, 'new')).toBeUndefined()
  })

  it('preserves other fields alongside refresh_token', () => {
    const result = withFreshRefreshToken({ refresh_token: 'old', extra: 'keep-me' }, 'new')
    expect(result).toEqual({ refresh_token: 'new', extra: 'keep-me' })
  })
})
