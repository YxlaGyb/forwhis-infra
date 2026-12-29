const hydrated = new Set<string>()
const watched = new Set<string>()

export function useLocalState<T>(key: string, seed: () => T) {
	const state = useState<T>(`local:${key}`, seed)

	if (import.meta.client) {
		onMounted(() => {
			if (!hydrated.has(key)) {
				hydrated.add(key)
				try {
					const raw = localStorage.getItem(key)
					if (raw) state.value = JSON.parse(raw) as T
				} catch {
					// 忽略损坏的本地数据，继续使用种子
				}
			}

			if (!watched.has(key)) {
				watched.add(key)
				watch(
					state,
					(value) => {
						try {
							localStorage.setItem(key, JSON.stringify(value))
						} catch {
							// 存储空间不足时静默失败
						}
					},
					{ deep: true },
				)
			}
		})
	}

	return state
}
