import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getWatchlistIds, addToWatchlist, removeFromWatchlist } from '../api/watchlist'

// 찜한 영화의 movie_id만 보관하는 가벼운 전역 상태.
// 영화 카드마다 따로 찜 여부를 조회하지 않고, 한 번 불러온 Set으로 하트 표시를 결정함.
export const useWatchlistStore = defineStore('watchlist', () => {
  const ids = ref<Set<number>>(new Set())
  const isLoaded = ref(false)
  // 같은 movie_id에 대해 토글이 진행 중인 동안 중복 요청을 막기 위한 집합.
  // 컴포넌트별 로컬 ref만으로는 서로 다른 컴포넌트 인스턴스(예: 추천 목록 카드와
  // 전체 목록 카드에 같은 영화가 동시에 떠 있는 경우)가 같은 영화를 거의 동시에
  // 토글할 때 생기는 레이스를 못 막기 때문에, 스토어 레벨에서 관리함
  const pendingIds = ref<Set<number>>(new Set())

  // fetchIds()가 끝나기 전에 로그아웃/재로그인이 일어나면, 늦게 도착한 응답이
  // 최신 상태(또는 비어있어야 할 로그아웃 상태)를 덮어쓸 수 있음 -> 세대 번호로 방지
  let fetchGeneration = 0

  const fetchIds = async () => {
    const generation = ++fetchGeneration
    try {
      const list = await getWatchlistIds()
      if (generation !== fetchGeneration) return
      ids.value = new Set(list)
    } catch {
      // 비로그인 상태 등 - 그냥 비워둠 (하트가 전부 꺼진 상태로 보임)
      if (generation !== fetchGeneration) return
      ids.value = new Set()
    } finally {
      if (generation === fetchGeneration) isLoaded.value = true
    }
  }

  const has = (movieId: number) => ids.value.has(movieId)
  const isPending = (movieId: number) => pendingIds.value.has(movieId)

  // 낙관적 업데이트: 서버 응답을 기다리지 않고 바로 하트를 토글하고,
  // 요청이 실패하면 되돌림. 이미 같은 영화에 대한 토글이 진행 중이면 무시함
  const toggle = async (movieId: number) => {
    if (pendingIds.value.has(movieId)) return
    pendingIds.value.add(movieId)

    const wasIn = ids.value.has(movieId)
    if (wasIn) {
      ids.value.delete(movieId)
    } else {
      ids.value.add(movieId)
    }

    try {
      if (wasIn) {
        await removeFromWatchlist(movieId)
      } else {
        await addToWatchlist(movieId)
      }
    } catch (e) {
      if (wasIn) {
        ids.value.add(movieId)
      } else {
        ids.value.delete(movieId)
      }
      throw e
    } finally {
      pendingIds.value.delete(movieId)
    }
  }

  // 명시적 "제거". toggle()과 달리 현재 Set의 멤버십을 신뢰하지 않고 항상 DELETE를
  // 보냄. ProfileView처럼 별도의 GET /watchlist 응답으로 찜 목록을 그리는 화면에서는
  // 그 응답과 이 스토어의 Set이 아직 동기화되지 않았을 수 있는데, 그 상태에서
  // toggle()을 쓰면 "이미 찜함"을 잘못 판단해 반대로 POST(재등록)를 보낼 수 있었음
  const remove = async (movieId: number) => {
    if (pendingIds.value.has(movieId)) return
    pendingIds.value.add(movieId)

    const wasIn = ids.value.has(movieId)
    ids.value.delete(movieId)

    try {
      await removeFromWatchlist(movieId)
    } catch (e) {
      if (wasIn) ids.value.add(movieId)
      throw e
    } finally {
      pendingIds.value.delete(movieId)
    }
  }

  const clear = () => {
    fetchGeneration++ // 진행 중이던 fetchIds() 응답이 있다면 무효화함
    ids.value = new Set()
    pendingIds.value = new Set()
    isLoaded.value = false
  }

  return { ids, isLoaded, fetchIds, has, isPending, toggle, remove, clear }
})
