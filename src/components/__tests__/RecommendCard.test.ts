import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import RecommendCard from '../RecommendCard.vue'
import type { RecommendationItem } from '../../types'

const baseItem: RecommendationItem = {
  movie_id: 1,
  title: '테스트 영화',
  predicted_rating: 8.5,
  genres: '액션',
  reason: '당신의 평점 패턴 기반 개인화 추천',
  strategy: 'hybrid',
}

describe('RecommendCard badge text', () => {
  // 과거 버그: reason은 백엔드가 내려주는 한국어 문장인데, 배지가 영문 식별자와
  // reason을 직접 비교해서 항상 default 문구로만 떨어졌음. strategy 필드로 매칭해야 함.
  it('matches on strategy, not on the Korean reason sentence', () => {
    const wrapper = mount(RecommendCard, { props: { item: baseItem } })
    expect(wrapper.text()).toContain('AI 하이브리드')
    expect(wrapper.text()).not.toContain(baseItem.reason)
  })

  it('shows the popular-strategy label', () => {
    const wrapper = mount(RecommendCard, { props: { item: { ...baseItem, strategy: 'popular' } } })
    expect(wrapper.text()).toContain('인기 영화')
  })

  it('shows the content_based-strategy label', () => {
    const wrapper = mount(RecommendCard, { props: { item: { ...baseItem, strategy: 'content_based' } } })
    expect(wrapper.text()).toContain('장르 유사')
  })

  it('falls back to the raw reason sentence when strategy is missing', () => {
    const wrapper = mount(RecommendCard, { props: { item: { ...baseItem, strategy: null } } })
    expect(wrapper.text()).toContain(baseItem.reason)
  })

  it('falls back to a generic label when both strategy and reason are missing', () => {
    const wrapper = mount(RecommendCard, { props: { item: { ...baseItem, strategy: null, reason: null } } })
    expect(wrapper.text()).toContain('맞춤 추천')
  })

  it('renders the predicted rating with one decimal place', () => {
    const wrapper = mount(RecommendCard, { props: { item: { ...baseItem, predicted_rating: 7 } } })
    expect(wrapper.text()).toContain('7.0')
  })
})
