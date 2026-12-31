// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import RecommendCard from './RecommendCard.vue'

vi.mock('../stores/notInterested', () => ({
  useNotInterestedStore: () => ({ isPending: () => false }),
}))
enableAutoUnmount(afterEach)

it.each([
  ['popular', '평균 평점 8.8/10'],
  ['content_based', '선호 장르 기반'],
  ['hybrid', '맞춤 추천'],
  ['unknown', null],
] as const)('shows the appropriate label for %s without duplicating the reason', (strategy, label) => {
  const item = {
    movie_id: 1, title: 'Arrival', predicted_rating: 8.76, genres: null,
    strategy, reason: label ?? 'New release',
  }
  const card = mount(RecommendCard, { props: { item } })
  const text = card.text()
  if (label) {
    expect(text).toContain(label)
    expect(text.indexOf(label)).toBeLessThan(text.indexOf(item.title))
    expect(text.split(label)).toHaveLength(2)
  } else {
    expect(text).toContain('New release')
    expect(text).not.toMatch(/평균 평점|선호 장르 기반|맞춤 추천/)
  }
  if (strategy !== 'popular') expect(text).not.toMatch(/\d/)
})

it.each(['click', 'keydown.enter', 'keydown.space'])('opens detail once on %s and isolates dismissal', async (event) => {
  const onClick = vi.fn()
  const item = {
    movie_id: 1, title: 'Arrival', predicted_rating: 8.76, genres: null,
    strategy: 'popular', reason: 'New release',
  }
  const card = mount(RecommendCard, { props: { item }, attrs: { onClick } })
  expect(card.attributes('role')).toBe('button')
  expect(card.attributes('tabindex')).toBe('0')
  await card.trigger(event)
  expect(onClick).toHaveBeenCalledTimes(1)

  const dismiss = card.get('button')
  await dismiss.trigger('keydown.enter')
  await dismiss.trigger('keydown.space')
  await dismiss.trigger('click')
  expect(card.emitted('dismissed')).toEqual([[item.movie_id]])
  expect(onClick).toHaveBeenCalledTimes(1)
})
