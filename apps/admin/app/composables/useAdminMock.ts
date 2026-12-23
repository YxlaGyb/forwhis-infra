import type {
	BanRecord,
	BanTarget,
	BlacklistTerm,
	HandledReview,
	HotUpdateSuggestion,
	LogCategory,
	RiskLevel,
	RiskPolicy,
	SiteLog,
	TestQuestion,
	TestSet,
	UserRiskProfile,
} from '~/types/admin'
import {
	deviceIdOf,
	seedBans,
	seedBlacklist,
	seedLogs,
	seedPolicy,
	seedRiskProfiles,
	seedSuggestions,
	seedTestSets,
} from '~/utils/mockSeed'

const RISK_WEIGHT: Record<RiskLevel, number> = { low: 1, medium: 2, high: 3 }

const STOP_WORDS = new Set([
	'这个',
	'那个',
	'我们',
	'你们',
	'他们',
	'可以',
	'但是',
	'因为',
	'所以',
	'如果',
	'就是',
	'什么',
	'没有',
	'自己',
	'一个',
	'不是',
	'这样',
	'已经',
	'还是',
	'真的',
	'然后',
	'感觉',
	'今天',
	'最近',
])

const now = () => Math.floor(Date.now() / 1000)

const newId = (prefix: string) =>
	`${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

export function useAdminMock() {
	const blacklist = useLocalState<BlacklistTerm[]>('lyxy:admin:blacklist', seedBlacklist)
	const suggestions = useLocalState<HotUpdateSuggestion[]>('lyxy:admin:suggestions', seedSuggestions)
	const profiles = useLocalState<UserRiskProfile[]>('lyxy:admin:profiles', seedRiskProfiles)
	const bans = useLocalState<BanRecord[]>('lyxy:admin:bans', seedBans)
	const logs = useLocalState<SiteLog[]>('lyxy:admin:logs', seedLogs)
	const testSets = useLocalState<TestSet[]>('lyxy:admin:test-sets', seedTestSets)
	const policy = useLocalState<RiskPolicy>('lyxy:admin:policy', seedPolicy)
	const handled = useLocalState<Record<string, HandledReview>>('lyxy:admin:handled', () => ({}))
	const recentRejects = useLocalState<HandledReview[]>('lyxy:admin:recent-rejects', () => [])

	function addLog(category: LogCategory, action: string, detail: string, operator = '管理员') {
		logs.value.unshift({
			id: newId('log'),
			category,
			action,
			detail,
			operator,
			createdAt: now(),
		})
		if (logs.value.length > 500) logs.value.length = 500
	}

	function clearLogs() {
		logs.value = []
	}

	function defaultProfile(uid: number, name: string): UserRiskProfile {
		return {
			uid,
			name: name || `用户 ${uid}`,
			deviceId: deviceIdOf(uid || 1),
			ip: `203.0.113.${((uid || 1) % 240) + 10}`,
			credit: 100,
			warnings: 0,
			stage: 0,
			status: 'normal',
			banUntil: undefined,
		}
	}

	function profileFor(uid: number, name: string): UserRiskProfile {
		return profiles.value.find((item) => item.uid === uid) ?? defaultProfile(uid, name)
	}

	function ensureProfile(uid: number, name: string): UserRiskProfile {
		const existing = profiles.value.find((item) => item.uid === uid)
		if (existing) return existing
		const created = defaultProfile(uid, name)
		profiles.value.push(created)
		return created
	}

	function ensureProfiles(users: { uid: number; name: string }[]) {
		users.forEach((user) => {
			if (!profiles.value.some((item) => item.uid === user.uid)) {
				profiles.value.push(defaultProfile(user.uid, user.name))
			}
		})
	}

	function highestRisk(terms: BlacklistTerm[]): RiskLevel | null {
		if (!terms.length) return null
		return terms.reduce<RiskLevel>((level, term) => {
			return RISK_WEIGHT[term.level] > RISK_WEIGHT[level] ? term.level : level
		}, 'low')
	}

	function assessText(text: string): { level: RiskLevel | null; matched: BlacklistTerm[] } {
		const content = (text || '').toLowerCase()
		if (!content) return { level: null, matched: [] }
		const matched = blacklist.value.filter(
			(term) => term.enabled && term.term.trim() && content.includes(term.term.toLowerCase()),
		)
		return { level: highestRisk(matched), matched }
	}

	function addBlacklistTerm(term: string, level: RiskLevel, source: BlacklistTerm['source'] = 'manual') {
		const value = term.trim()
		if (!value) return false
		if (blacklist.value.some((item) => item.term.toLowerCase() === value.toLowerCase())) return false
		blacklist.value.unshift({
			id: newId('bl'),
			term: value,
			level,
			source,
			hits: 0,
			enabled: true,
			createdAt: now(),
		})
		return true
	}

	function importBlacklistTerms(terms: string[], level: RiskLevel): number {
		let added = 0
		terms.forEach((term) => {
			if (addBlacklistTerm(term, level, 'upload')) added += 1
		})
		if (added > 0) addLog('review', '黑名单导入', `从文件导入 ${added} 个${level === 'high' ? '高' : level === 'medium' ? '中' : '低'}危词条`)
		return added
	}

	function removeBlacklistTerm(id: string) {
		blacklist.value = blacklist.value.filter((item) => item.id !== id)
	}

	function toggleBlacklistTerm(id: string) {
		const target = blacklist.value.find((item) => item.id === id)
		if (target) target.enabled = !target.enabled
	}

	function addSuggestions(terms: string[], level: RiskLevel, from: string) {
		terms.forEach((term) => {
			const value = term.trim()
			if (!value) return
			if (blacklist.value.some((item) => item.term.toLowerCase() === value.toLowerCase())) return
			if (suggestions.value.some((item) => item.term.toLowerCase() === value.toLowerCase())) return
			suggestions.value.unshift({
				id: newId('hs'),
				term: value,
				level,
				from,
				createdAt: now(),
			})
		})
	}

	function extractTerms(text: string): string[] {
		const matches = (text || '').toLowerCase().match(/[\u4e00-\u9fa5]{2,6}|[a-z0-9]{3,12}/g) ?? []
		const freq = new Map<string, number>()
		matches.forEach((term) => {
			if (STOP_WORDS.has(term) || /^\d+$/.test(term)) return
			freq.set(term, (freq.get(term) ?? 0) + 1)
		})
		return Array.from(freq.entries())
			.sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
			.slice(0, 3)
			.map(([term]) => term)
	}

	function adoptSuggestion(id: string) {
		const target = suggestions.value.find((item) => item.id === id)
		if (!target) return
		addBlacklistTerm(target.term, target.level, 'hot-update')
		suggestions.value = suggestions.value.filter((item) => item.id !== id)
		addLog('review', '词库热更新', `采纳候选词「${target.term}」并加入词库`)
	}

	function adoptAllSuggestions() {
		const list = [...suggestions.value]
		list.forEach((item) => addBlacklistTerm(item.term, item.level, 'hot-update'))
		suggestions.value = []
		if (list.length) addLog('review', '词库热更新', `批量采纳 ${list.length} 个候选词`)
	}

	function ignoreSuggestion(id: string) {
		suggestions.value = suggestions.value.filter((item) => item.id !== id)
	}

	function generateSuggestionsFromRejects(): number {
		const before = suggestions.value.length
		recentRejects.value.forEach((entry) => {
			const assessed = assessText(`${entry.item.title ?? ''} ${entry.item.content}`)
			const terms = assessed.matched.length
				? assessed.matched.map((item) => item.term)
				: extractTerms(entry.item.content)
			addSuggestions(terms, assessed.level ?? 'low', '审核拒绝自动提取')
		})
		addLog('review', '词库热更新', '扫描最近拒绝记录，生成候选词')
		return suggestions.value.length - before
	}

	function createBanRecord(
		target: BanTarget,
		value: string,
		reason: string,
		level: RiskLevel,
		stage: number,
		expiresAt: number | null,
	) {
		if (!value) return
		const duplicated = bans.value.some(
			(record) => record.active && record.target === target && record.value === value,
		)
		if (duplicated) return
		bans.value.unshift({
			id: newId('ban'),
			target,
			value,
			reason,
			level,
			stage,
			createdAt: now(),
			expiresAt,
			active: true,
			operator: '管理员',
		})
	}

	function warnProfile(uid: number, name: string, reason: string) {
		const profile = ensureProfile(uid, name)
		profile.warnings += 1
		profile.credit = Math.max(0, profile.credit - 10)

		let escalated = false
		if (profile.warnings % 3 === 0 && profile.stage < 3) {
			escalated = true
			profile.stage += 1
			profile.status = 'banned'
			if (profile.stage === 1) profile.banUntil = now() + 10 * 60
			else if (profile.stage === 2) profile.banUntil = now() + 3 * 24 * 3600
			else profile.banUntil = null

			const expiresAt = profile.banUntil ?? null
			const level: RiskLevel = profile.stage >= 3 ? 'high' : profile.stage === 2 ? 'high' : 'medium'
			createBanRecord('device', profile.deviceId, reason, level, profile.stage, expiresAt)
			createBanRecord('ip', profile.ip, reason, level, profile.stage, expiresAt)
			createBanRecord('account', profile.name, reason, level, profile.stage, expiresAt)
		}

		addLog(
			'ban',
			escalated ? '用户警告升级封禁' : '用户警告',
			`${name} 第 ${profile.warnings} 次警告：${reason}`,
		)
		return { profile, escalated }
	}

	function banProfile(
		uid: number,
		name: string,
		targets: BanTarget[],
		reason: string,
		level: RiskLevel = 'medium',
	) {
		const profile = ensureProfile(uid, name)
		profile.stage = Math.max(profile.stage, 1)
		profile.status = 'banned'
		profile.banUntil = profile.stage >= 3 ? null : now() + (profile.stage === 2 ? 3 * 24 * 3600 : 10 * 60)

		targets.forEach((target) => {
			const value =
				target === 'device' ? profile.deviceId : target === 'ip' ? profile.ip : profile.name
			createBanRecord(target, value, reason, level, profile.stage, profile.banUntil ?? null)
		})

		addLog('ban', '账号封禁', `${name} 因「${reason}」被封禁，阶段：${profile.stage}`)
	}

	function unbanProfile(uid: number, name: string) {
		const profile = ensureProfile(uid, name)
		profile.status = 'normal'
		profile.stage = 0
		profile.warnings = 0
		profile.banUntil = undefined
		bans.value.forEach((record) => {
			if (
				record.active &&
				(record.value === profile.deviceId || record.value === profile.ip || record.value === profile.name)
			) {
				record.active = false
			}
		})
		addLog('ban', '账号解封', `${name} 已解除封禁并进入观察期`)
	}

	function toggleDisabled(uid: number, name: string) {
		const profile = ensureProfile(uid, name)
		profile.status = profile.status === 'disabled' ? 'normal' : 'disabled'
		addLog('ban', profile.status === 'disabled' ? '账号停用' : '账号启用', `${name} 账号状态已更新`)
	}

	function releaseBan(id: string) {
		const record = bans.value.find((item) => item.id === id)
		if (!record) return
		record.active = false
		const profile = profiles.value.find(
			(item) =>
				item.deviceId === record.value || item.ip === record.value || item.name === record.value,
		)
		if (profile) {
			const stillBanned = bans.value.some(
				(item) =>
					item.active &&
					(item.value === profile.deviceId || item.value === profile.ip || item.value === profile.name),
			)
			if (!stillBanned) {
				profile.status = 'normal'
				profile.stage = 0
				profile.banUntil = undefined
			}
		}
		addLog('ban', '封禁解除', `解除${record.target === 'device' ? '设备' : record.target === 'ip' ? 'IP' : '账号'}封禁：${record.reason}`)
	}

	function createTestSet(data: Pick<TestSet, 'title' | 'description' | 'category' | 'status'>) {
		const created: TestSet = {
			id: newId('test'),
			title: data.title,
			description: data.description,
			category: data.category,
			status: data.status,
			questions: [],
			createdAt: now(),
			updatedAt: now(),
		}
		testSets.value.unshift(created)
		addLog('question', '题库新建', `创建测试「${created.title}」`)
		return created
	}

	function updateTestSet(id: string, data: Partial<Pick<TestSet, 'title' | 'description' | 'category' | 'status'>>) {
		const target = testSets.value.find((item) => item.id === id)
		if (!target) return
		Object.assign(target, data)
		target.updatedAt = now()
		addLog('question', '题库更新', `更新测试「${target.title}」`)
	}

	function toggleTestSet(id: string) {
		const target = testSets.value.find((item) => item.id === id)
		if (!target) return
		target.status = target.status === 'disabled' ? 'published' : 'disabled'
		target.updatedAt = now()
		addLog('question', target.status === 'published' ? '题库发布' : '题库停用', `「${target.title}」状态变更为 ${target.status === 'published' ? '已发布' : '已停用'}`)
	}

	function removeTestSet(id: string) {
		const target = testSets.value.find((item) => item.id === id)
		if (!target) return
		testSets.value = testSets.value.filter((item) => item.id !== id)
		addLog('question', '题库删除', `删除测试「${target.title}」`)
	}

	function saveQuestion(testId: string, question: Omit<TestQuestion, 'id'> & { id?: string }) {
		const target = testSets.value.find((item) => item.id === testId)
		if (!target) return
		if (question.id) {
			const existing = target.questions.find((item) => item.id === question.id)
			if (existing) Object.assign(existing, question)
			addLog('question', '题目更新', `「${target.title}」更新 1 道题目`)
		} else {
			target.questions.push({ ...question, id: newId('q') })
			addLog('question', '题目新增', `「${target.title}」新增 1 道题目`)
		}
		target.updatedAt = now()
	}

	function removeQuestion(testId: string, questionId: string) {
		const target = testSets.value.find((item) => item.id === testId)
		if (!target) return
		target.questions = target.questions.filter((item) => item.id !== questionId)
		target.updatedAt = now()
		addLog('question', '题目删除', `「${target.title}」删除 1 道题目`)
	}

	function recordRejection(entry: HandledReview) {
		recentRejects.value.unshift(entry)
		if (recentRejects.value.length > 50) recentRejects.value.length = 50

		if (!policy.value.autoHotUpdate) return
		const assessed = assessText(`${entry.item.title ?? ''} ${entry.item.content}`)
		const terms = assessed.matched.length
			? assessed.matched.map((item) => item.term)
			: extractTerms(entry.item.content)
		addSuggestions(terms, assessed.level ?? 'low', '审核拒绝自动提取')
	}

	return {
		blacklist,
		suggestions,
		profiles,
		bans,
		logs,
		testSets,
		policy,
		handled,
		recentRejects,
		addLog,
		clearLogs,
		assessText,
		profileFor,
		ensureProfile,
		ensureProfiles,
		addBlacklistTerm,
		importBlacklistTerms,
		removeBlacklistTerm,
		toggleBlacklistTerm,
		addSuggestions,
		adoptSuggestion,
		adoptAllSuggestions,
		ignoreSuggestion,
		generateSuggestionsFromRejects,
		warnProfile,
		banProfile,
		unbanProfile,
		toggleDisabled,
		releaseBan,
		createTestSet,
		updateTestSet,
		toggleTestSet,
		removeTestSet,
		saveQuestion,
		removeQuestion,
		recordRejection,
	}
}
