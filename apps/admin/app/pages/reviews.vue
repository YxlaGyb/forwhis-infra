<script setup lang="ts">
import { errorMessage } from '~/api/client'
import { adminReviewsApi, commentsApi, contentsApi, listItems, usersApi } from '~/api'
import type { ActionItem, AdminUser, Comment, Content, ResponsiveColumn } from '~/types/domain'
import type {
	AdminReviewRecord,
	BanRecord,
	BanTarget,
	BlacklistTerm,
	HandledReview,
	ReviewDecision,
	ReviewQueueItem,
	ReviewTargetType,
	RiskLevel,
	UserRiskProfile,
} from '~/types/admin'
import { formatTimestamp } from '~/utils/format'
import {
	banTargetName,
	decisionName,
	decisionTone,
	maskDevice,
	maskEmail,
	maskIp,
	riskName,
	riskStatusName,
	riskStatusTone,
	riskTone,
	stageName,
	stageTone,
	targetName,
} from '~/utils/risk'

definePageMeta({ layout: 'admin' })

const { message, modal } = useNotify()
const {
	blacklist,
	suggestions,
	bans,
	profiles,
	policy,
	handled,
	assessText,
	profileFor,
	ensureProfiles,
	addBlacklistTerm,
	importBlacklistTerms,
	removeBlacklistTerm,
	toggleBlacklistTerm,
	adoptSuggestion,
	adoptAllSuggestions,
	ignoreSuggestion,
	generateSuggestionsFromRejects,
	warnProfile,
	banProfile,
	unbanProfile,
	toggleDisabled,
	releaseBan,
	addLog,
	recordRejection,
} = useAdminMock()

type TabKey = 'queue' | 'blacklist' | 'credit' | 'bans' | 'policy'

const activeTab = ref<TabKey>('queue')

const TABS = [
	{ value: 'queue', label: '审核队列' },
	{ value: 'blacklist', label: '黑名单词库' },
	{ value: 'credit', label: '用户信用' },
	{ value: 'bans', label: '封禁记录' },
	{ value: 'policy', label: '风控策略' },
] as const

function detailValue(event: Event): string {
	return (event as CustomEvent<{ value?: string }>).detail?.value ?? ''
}

function checkedValue(event: Event): boolean {
	return Boolean((event as CustomEvent<{ checked?: boolean }>).detail?.checked)
}

function setTab(event: Event) {
	const value = detailValue(event)
	if (TABS.some((tab) => tab.value === value)) activeTab.value = value as TabKey
}

/* -------------------- 审核队列 -------------------- */

const queue = ref<ReviewQueueItem[]>([])
const queueLoading = ref(false)
const processingKey = ref<string | null>(null)
const typeFilter = ref<'all' | ReviewTargetType>('all')
const queueView = ref<'pending' | 'handled'>('pending')

const TYPE_FILTERS = [
	{ value: 'all', label: '全部' },
	{ value: 'article', label: '文章' },
	{ value: 'comment', label: '评论' },
	{ value: 'profile', label: '用户资料' },
] as const

function contentAuthor(item: Content): { name: string; uid?: number } {
	if (typeof item.author === 'string') return { name: item.author || '未知' }
	return { name: item.author?.name || '未知', uid: item.author?.uid ?? item.author_id }
}

const PROFILE_FIELDS: Record<string, string> = {
	name: '昵称',
	bio: '签名',
	gender: '性别',
	birthday: '生日',
}

function profileSummary(record: AdminReviewRecord): string {
	const pending = record.pending_data ?? {}
	const entries = Object.entries(pending)
	if (!entries.length) return '用户提交了资料更新，等待人工审核'
	return entries
		.map(([key, value]) => `${PROFILE_FIELDS[key] ?? key}：${value || '（空）'}`)
		.join('\n')
}

function initial(name: string): string {
	return (name || '?').trim().slice(0, 1).toUpperCase()
}

async function fetchQueue() {
	queueLoading.value = true
	const failures: string[] = []
	const [contentRes, commentRes, profileRes] = await Promise.allSettled([
		contentsApi.list({ status: 'pending', limit: 100 }),
		commentsApi.list({ status: 'pending', limit: 100 }),
		adminReviewsApi.list({ limit: 100 }),
	])

	const items: ReviewQueueItem[] = []

	if (contentRes.status === 'fulfilled') {
		listItems<Content>(contentRes.value).forEach((item) => {
			const author = contentAuthor(item)
			items.push({
				key: `article-${item.cid}`,
				targetType: 'article',
				targetId: item.cid,
				title: item.title,
				content: item.text || '',
				author: author.name,
				authorId: author.uid,
				created: item.created,
			})
		})
	} else {
		failures.push('文章')
	}

	if (commentRes.status === 'fulfilled') {
		listItems<Comment>(commentRes.value).forEach((item) => {
			items.push({
				key: `comment-${item.coid}`,
				targetType: 'comment',
				targetId: item.coid,
				content: item.text || '',
				author: item.author || '匿名用户',
				created: item.created,
				ip: item.ip,
			})
		})
	} else {
		failures.push('评论')
	}

	if (profileRes.status === 'fulfilled') {
		listItems<AdminReviewRecord>(profileRes.value).forEach((record) => {
			const pendingName = record.pending_data?.name
			items.push({
				key: `profile-${record.review_id}`,
				targetType: 'profile',
				targetId: record.review_id,
				title: '用户资料变更',
				content: profileSummary(record),
				author: pendingName || `用户 ${record.target_id}`,
				authorId: record.target_id,
				created: record.created,
			})
		})
	} else {
		failures.push('用户资料')
	}

	queue.value = items.sort((a, b) => b.created - a.created)
	if (failures.length === 3) message.warning('审核接口暂时不可用，请检查已部署接口地址')
	else if (failures.length) message.warning(`${failures.join('、')}的待审接口暂时不可用`)
	queueLoading.value = false
}

function riskOf(item: ReviewQueueItem) {
	return assessText(`${item.title ?? ''} ${item.content}`)
}

function deviceOf(item: ReviewQueueItem): string {
	const uid = item.authorId
	const deviceId = item.deviceId ?? (uid ? profileFor(uid, item.author).deviceId : '')
	return maskDevice(deviceId)
}

function ipOf(item: ReviewQueueItem): string {
	const uid = item.authorId
	const ip = item.ip ?? (uid ? profileFor(uid, item.author).ip : '')
	return maskIp(ip)
}

function typeCount(type: string): number {
	return queue.value.filter((item) => !handled.value[item.key] && item.targetType === type).length
}

const pendingRows = computed(() =>
	queue.value
		.filter((item) => !handled.value[item.key])
		.filter((item) => typeFilter.value === 'all' || item.targetType === typeFilter.value)
		.map((item) => ({ item, risk: riskOf(item) })),
)

const handledRows = computed(() =>
	Object.entries(handled.value)
		.map(([key, entry]) => ({ key, entry }))
		.filter(({ entry }) => typeFilter.value === 'all' || entry.item.targetType === typeFilter.value)
		.sort((a, b) => b.entry.at - a.entry.at),
)

async function runApprove(item: ReviewQueueItem) {
	if (item.targetType === 'article') {
		await contentsApi.update(item.targetId, { status: 'publish' })
	} else if (item.targetType === 'comment') {
		await commentsApi.approve(item.targetId)
	} else {
		await adminReviewsApi.approve(item.targetId)
	}
}

async function runReject(item: ReviewQueueItem, reason: string) {
	if (item.targetType === 'article') {
		await contentsApi.update(item.targetId, { status: 'private' })
	} else if (item.targetType === 'comment') {
		await commentsApi.update(item.targetId, { status: 'spam' })
	} else {
		await adminReviewsApi.reject(item.targetId, reason)
	}
}

async function decide(item: ReviewQueueItem, decision: ReviewDecision, reason = '') {
	processingKey.value = item.key
	try {
		if (decision === 'pass') await runApprove(item)
		if (decision === 'reject') await runReject(item, reason)

		const entry: HandledReview = { decision, reason: reason || undefined, at: Date.now(), item }
		handled.value[item.key] = entry

		const label = item.title ? `《${item.title}》` : item.content.slice(0, 24)
		addLog('review', decisionName(decision), `${targetName(item.targetType)}${label}：${reason || '人工审核'}`)

		if (decision === 'reject') {
			const risk = riskOf(item)
			risk.matched.forEach((term) => {
				term.hits += 1
			})
			recordRejection(entry)
			if (item.authorId) {
				if (risk.level === 'high' && policy.value.autoBan) {
					banProfile(item.authorId, item.author, ['device', 'ip', 'account'], reason, 'high')
					message.warning(`${item.author} 命中高危及人工拒绝，已直接封禁`)
				} else {
					const result = warnProfile(item.authorId, item.author, reason)
					if (result.escalated) {
						message.warning(`${item.author} 已进入${stageName(result.profile.stage)}封禁`)
					}
				}
			}
		} else if (decision === 'fake') {
			message.info('已伪放行：用户侧会看到成功提示，内容不会公开')
		} else if (decision === 'delay') {
			message.info('已延迟放行：内容暂存，等待进一步审核')
		} else {
			message.success('已正常放行')
		}

		if (decision === 'pass' || decision === 'reject') await fetchQueue()
	} catch (error) {
		message.error(errorMessage(error, '审核操作失败'))
	} finally {
		processingKey.value = null
	}
}

const rejectOpen = ref(false)
const rejectItem = ref<ReviewQueueItem | null>(null)
const rejectReason = ref('')

function openReject(item: ReviewQueueItem) {
	rejectItem.value = item
	rejectReason.value = '命中风险词库，人工审核拒绝'
	rejectOpen.value = true
}

async function confirmReject() {
	if (!rejectItem.value) return
	const reason = rejectReason.value.trim()
	if (!reason) {
		message.warning('请填写拒绝原因')
		return
	}
	const target = rejectItem.value
	rejectOpen.value = false
	await decide(target, 'reject', reason)
	rejectItem.value = null
}

const detailOpen = ref(false)
const detailItem = ref<ReviewQueueItem | null>(null)

function openDetail(item: ReviewQueueItem) {
	detailItem.value = item
	detailOpen.value = true
}

/* -------------------- 黑名单词库 -------------------- */

const termSearch = ref('')
const termLevel = ref<'all' | RiskLevel>('all')
const termEnabled = ref<'all' | 'enabled' | 'disabled'>('all')

const filteredTerms = computed(() => {
	const query = termSearch.value.trim().toLowerCase()
	return blacklist.value.filter((term) => {
		if (termLevel.value !== 'all' && term.level !== termLevel.value) return false
		if (termEnabled.value === 'enabled' && !term.enabled) return false
		if (termEnabled.value === 'disabled' && term.enabled) return false
		return !query || term.term.toLowerCase().includes(query)
	})
})

const termStats = computed(() => ({
	high: blacklist.value.filter((item) => item.level === 'high').length,
	medium: blacklist.value.filter((item) => item.level === 'medium').length,
	low: blacklist.value.filter((item) => item.level === 'low').length,
}))

const levelOptions = JSON.stringify([
	{ value: 'high', label: '高危 · 直接封禁' },
	{ value: 'medium', label: '中危 · 人工审核伪放行' },
	{ value: 'low', label: '低危 · 警告记录' },
])

const termColumns: ResponsiveColumn[] = [
	{ key: 'term', title: '词条', dataIndex: 'term', priority: 'low' },
	{ key: 'level', title: '级别', priority: 'high' },
	{ key: 'source', title: '来源', priority: 'medium' },
	{ key: 'hits', title: '命中次数', dataIndex: 'hits', priority: 'medium' },
	{ key: 'enabled', title: '状态', priority: 'high' },
	{ key: 'createdAt', title: '添加时间', dataIndex: 'createdAt', priority: 'low' },
]

const SOURCE_NAMES: Record<BlacklistTerm['source'], string> = {
	manual: '手动添加',
	upload: '文件导入',
	'hot-update': '热更新',
}

function termActions(record: BlacklistTerm): ActionItem[] {
	return [
		{
			key: 'toggle',
			text: record.enabled ? '停用' : '启用',
			icon: record.enabled ? 'pause' : 'play',
			onClick: () => {
				toggleBlacklistTerm(record.id)
				message.success(record.enabled ? '词条已停用' : '词条已启用')
			},
		},
		{
			key: 'delete',
			text: '删除',
			icon: 'trash-2',
			danger: true,
			onClick: () => {
				void modal.confirm({
					title: '删除词条？',
					content: `「${record.term}」删除后不再参与审核匹配`,
					okText: '删除',
					cancelText: '取消',
					okType: 'danger',
					onOk: () => {
						removeBlacklistTerm(record.id)
						message.success('词条已删除')
					},
				})
			},
		},
	]
}

const termDialogOpen = ref(false)
const newTerm = ref('')
const newTermLevel = ref<RiskLevel>('medium')

function openTermDialog() {
	newTerm.value = ''
	newTermLevel.value = 'medium'
	termDialogOpen.value = true
}

function saveTerm() {
	const value = newTerm.value.trim()
	if (!value) {
		message.warning('请输入词条')
		return
	}
	if (!addBlacklistTerm(value, newTermLevel.value)) {
		message.warning('词条已存在')
		return
	}
	addLog('review', '黑名单新增', `新增${riskName(newTermLevel.value)}词条「${value}」`)
	message.success('词条已添加')
	termDialogOpen.value = false
}

const fileInput = ref<HTMLInputElement | null>(null)
const importOpen = ref(false)
const importTerms = ref<string[]>([])
const importLevel = ref<RiskLevel>('medium')

function parseTermFile(text: string): string[] {
	const terms = text
		.split(/\r?\n|[,，;；、]+/)
		.map((line) =>
			line
				.replace(/^#+\s*/, '')
				.replace(/[*_`>~]/g, '')
				.trim(),
		)
		.filter((term) => term.length > 0 && term.length <= 30)
	return Array.from(new Set(terms)).slice(0, 500)
}

function triggerImport() {
	fileInput.value?.click()
}

async function onFileChange(event: Event) {
	const input = event.target as HTMLInputElement
	const file = input.files?.[0]
	if (!file) return
	const text = await file.text()
	input.value = ''
	const terms = parseTermFile(text)
	if (!terms.length) {
		message.warning('没有从文件中解析到有效词条')
		return
	}
	importTerms.value = terms
	importOpen.value = true
}

function confirmImport() {
	const count = importBlacklistTerms(importTerms.value, importLevel.value)
	message.success(`已导入 ${count} 个词条`)
	importOpen.value = false
	importTerms.value = []
}

function generateSuggestions() {
	const count = generateSuggestionsFromRejects()
	message.success(count > 0 ? `新增 ${count} 个候选词` : '没有新的候选词')
}

/* -------------------- 用户信用 -------------------- */

const creditUsers = ref<AdminUser[]>([])
const creditLoading = ref(false)
const creditLoaded = ref(false)
const creditFilter = ref<'all' | 'abnormal'>('all')

async function loadCreditUsers(force = false) {
	if (creditLoaded.value && !force) return
	creditLoading.value = true
	try {
		creditUsers.value = (await usersApi.list()) || []
		ensureProfiles(creditUsers.value.map((user) => ({ uid: user.uid, name: user.name })))
	} catch {
		creditUsers.value = profiles.value.map((item) => ({
			uid: item.uid,
			name: item.name,
			email: `user${item.uid}@linying.local`,
			roles: ['user'],
			createdAt: 0,
		}))
		message.warning('用户接口不可用，已使用本地模拟用户')
	} finally {
		creditLoaded.value = true
		creditLoading.value = false
	}
}

function hasBanHistory(risk: UserRiskProfile): boolean {
	return bans.value.some(
		(record) => record.value === risk.deviceId || record.value === risk.ip || record.value === risk.name,
	)
}

const creditRows = computed(() =>
	creditUsers.value
		.map((user) => ({ user, risk: profileFor(user.uid, user.name) }))
		.filter(
			({ risk }) =>
				creditFilter.value === 'all' ||
				risk.status !== 'normal' ||
				risk.warnings > 0 ||
				hasBanHistory(risk),
		),
)

const creditColumns: ResponsiveColumn[] = [
	{ key: 'name', title: '用户', dataIndex: 'name', priority: 'low' },
	{ key: 'device', title: '设备指纹', priority: 'high' },
	{ key: 'credit', title: '信用分', priority: 'high' },
	{ key: 'warnings', title: '警告', priority: 'medium' },
	{ key: 'stage', title: '当前阶段', priority: 'high' },
	{ key: 'status', title: '状态', priority: 'high' },
]

function warnUser(risk: UserRiskProfile) {
	void modal.confirm({
		title: `向「${risk.name}」发送警告？`,
		content: `当前已累计 ${risk.warnings} 次警告。每累计 3 次警告将自动升级封禁阶段。`,
		okText: '发送警告',
		cancelText: '取消',
		okType: 'danger',
		onOk: () => {
			const result = warnProfile(risk.uid, risk.name, '人工判定违规')
			if (result.escalated) {
				message.warning(`已进入${stageName(result.profile.stage)}封禁`)
			} else {
				message.success(`警告已发送（第 ${result.profile.warnings} 次）`)
			}
		},
	})
}

const banOpen = ref(false)
const banTargetUser = ref<UserRiskProfile | null>(null)
const banTargets = ref<BanTarget[]>(['device', 'ip', 'account'])
const banReason = ref('')
const banLevel = ref<RiskLevel>('medium')

function openBan(risk: UserRiskProfile) {
	banTargetUser.value = risk
	banTargets.value = ['device', 'ip', 'account']
	banReason.value = '人工判定违规'
	banLevel.value = 'medium'
	banOpen.value = true
}

function toggleBanTarget(target: BanTarget, event: Event) {
	if (checkedValue(event)) {
		if (!banTargets.value.includes(target)) banTargets.value.push(target)
	} else {
		banTargets.value = banTargets.value.filter((item) => item !== target)
	}
}

function confirmBan() {
	if (!banTargetUser.value) return
	if (!banTargets.value.length) {
		message.warning('至少选择一种封禁对象')
		return
	}
	const reason = banReason.value.trim()
	if (!reason) {
		message.warning('请填写封禁原因')
		return
	}
	banProfile(banTargetUser.value.uid, banTargetUser.value.name, banTargets.value, reason, banLevel.value)
	message.success('封禁已生效')
	banOpen.value = false
}

function confirmUnban(risk: UserRiskProfile) {
	void modal.confirm({
		title: `解除「${risk.name}」的封禁？`,
		content: '解封后账号恢复发言权限，并重新进入观察期。',
		okText: '解封',
		cancelText: '取消',
		onOk: () => {
			unbanProfile(risk.uid, risk.name)
			message.success('已解除封禁')
		},
	})
}

function creditActions(row: { user: AdminUser; risk: UserRiskProfile }): ActionItem[] {
	const risk = row.risk
	return [
		{ key: 'warn', text: '警告', icon: 'badge-alert', onClick: () => warnUser(risk) },
		risk.status === 'banned'
			? { key: 'unban', text: '解封', icon: 'unlock', onClick: () => confirmUnban(risk) }
			: { key: 'ban', text: '封禁', icon: 'ban', danger: true, onClick: () => openBan(risk) },
		{
			key: 'disabled',
			text: risk.status === 'disabled' ? '启用' : '停用',
			icon: 'power',
			onClick: () => {
				toggleDisabled(risk.uid, risk.name)
				message.success('账号状态已更新')
			},
		},
	]
}

/* -------------------- 封禁记录 -------------------- */

const banFilter = ref<'all' | 'active' | 'inactive'>('active')

const filteredBans = computed(() =>
	bans.value.filter((record) => {
		if (banFilter.value === 'active') return record.active
		if (banFilter.value === 'inactive') return !record.active
		return true
	}),
)

const banColumns: ResponsiveColumn[] = [
	{ key: 'target', title: '对象', priority: 'high' },
	{ key: 'value', title: '目标值', priority: 'high' },
	{ key: 'reason', title: '原因', priority: 'low' },
	{ key: 'level', title: '级别', priority: 'medium' },
	{ key: 'stage', title: '阶段', priority: 'medium' },
	{ key: 'createdAt', title: '开始时间', dataIndex: 'createdAt', priority: 'low' },
	{ key: 'expiresAt', title: '到期时间', priority: 'medium' },
	{ key: 'active', title: '状态', priority: 'high' },
]

function banActions(record: BanRecord): ActionItem[] {
	return [
		{
			key: 'release',
			text: '解除',
			icon: 'unlock',
			hidden: !record.active,
			onClick: () => {
				void modal.confirm({
					title: '解除这条封禁？',
					content: record.reason,
					okText: '解除',
					cancelText: '取消',
					onOk: () => {
						releaseBan(record.id)
						message.success('封禁已解除')
					},
				})
			},
		},
	]
}

/* -------------------- 风控策略 -------------------- */

function setPolicy(key: keyof typeof policy.value, event: Event) {
	policy.value[key] = checkedValue(event)
	addLog('site', '风控策略更新', `切换「${key}」策略开关`)
}

watch(activeTab, (tab) => {
	if (tab === 'credit') void loadCreditUsers()
})

onMounted(fetchQueue)
</script>

<template>
	<div class="page">
		<header class="page-head">
			<div>
				<h1 class="page-title">审核系统</h1>
				<p class="page-desc">
					L1 身份控制、L2 设备识别、L3 行为检测联动，覆盖文章、评论与用户资料的全方面审核
				</p>
			</div>
			<mao-button v-if="activeTab === 'queue'" variant="bordered" :loading="queueLoading || undefined" @click="fetchQueue">
				<mao-icon name="refresh-cw" :size="15" />
				刷新队列
			</mao-button>
		</header>

		<mao-segmented :value="activeTab" label="审核模块" @mt-change="setTab">
			<mao-segment v-for="tab in TABS" :key="tab.value" :value="tab.value">
				{{ tab.label }}
			</mao-segment>
		</mao-segmented>

		<section v-if="activeTab === 'queue'" class="stack">
			<div class="toolbar">
				<mao-segmented :value="typeFilter" label="审核类型" @mt-change="typeFilter = (detailValue($event) as 'all' | ReviewTargetType) || 'all'">
					<mao-segment v-for="item in TYPE_FILTERS" :key="item.value" :value="item.value">
						{{ item.label }}
						<span v-if="item.value !== 'all'" class="count">{{ typeCount(item.value) }}</span>
					</mao-segment>
				</mao-segmented>
				<mao-segmented :value="queueView" label="队列视图" @mt-change="queueView = (detailValue($event) as 'pending' | 'handled') || 'pending'">
					<mao-segment value="pending">待处理</mao-segment>
					<mao-segment value="handled">已处理</mao-segment>
				</mao-segmented>
			</div>

			<div v-if="queueLoading" class="loading-state">
				<mao-spinner size="md" label="正在汇总待审内容" />
			</div>

			<template v-else-if="queueView === 'pending'">
				<mao-card v-if="!pendingRows.length" padding="lg">
					<div class="mt-card-body">
						<mao-empty icon="inbox" title="暂无待审核内容" description="当前队列已经清空，去喝杯茶吧" />
					</div>
				</mao-card>

				<div v-else class="review-list">
					<mao-card v-for="row in pendingRows" :key="row.item.key" padding="md" bordered>
						<div class="mt-card-body review-row">
							<div class="review-icon" :class="`is-${row.item.targetType}`">
								<mao-icon
									:name="row.item.targetType === 'article' ? 'file-text' : row.item.targetType === 'comment' ? 'message-square' : 'user-round'"
									:size="22"
								/>
							</div>

							<div class="review-main">
								<div class="row wrap">
									<mao-badge tone="blue">{{ targetName(row.item.targetType) }}</mao-badge>
									<mao-badge v-if="row.risk.level" :tone="riskTone(row.risk.level)">
										{{ riskName(row.risk.level) }}
									</mao-badge>
									<mao-badge v-else tone="neutral">未见异常</mao-badge>
									<span class="tiny faint">{{ formatTimestamp(row.item.created) }}</span>
								</div>

								<div v-if="row.item.title" class="review-title">{{ row.item.title }}</div>
								<p class="review-content clamp-2">{{ row.item.content }}</p>

								<div v-if="row.risk.matched.length" class="row wrap">
									<mao-icon name="shield-alert" :size="14" class="danger-icon" />
									<mao-chip v-for="term in row.risk.matched" :key="term.id">
										{{ term.term }} · {{ riskName(term.level) }}
									</mao-chip>
								</div>

								<div class="review-meta">
									<span class="row">
										<mao-avatar :label="initial(row.item.author)" size="sm" />
										<span class="tiny muted">{{ row.item.author }}</span>
									</span>
									<span class="tiny faint row">
										<mao-icon name="fingerprint" :size="13" />
										{{ deviceOf(row.item) }}
									</span>
									<span class="tiny faint row">
										<mao-icon name="globe-lock" :size="13" />
										{{ ipOf(row.item) }}
									</span>
								</div>
							</div>

							<div class="review-actions">
								<mao-button color="success" size="sm" :loading="processingKey === row.item.key || undefined" @click="decide(row.item, 'pass')">
									<mao-icon name="check" :size="15" />
									放行
								</mao-button>
								<mao-button color="danger" variant="bordered" size="sm" @click="openReject(row.item)">
									<mao-icon name="x" :size="15" />
									拒绝
								</mao-button>
								<mao-dropdown placement="bottom-end">
									<mao-button slot="trigger" size="sm" variant="flat" aria-label="更多审核操作">
										<mao-icon name="ellipsis" :size="16" />
									</mao-button>
									<mao-menu-item icon="eye" @click.stop="openDetail(row.item)">查看详情</mao-menu-item>
								</mao-dropdown>
							</div>
						</div>
					</mao-card>
				</div>
			</template>

			<template v-else>
				<mao-card v-if="!handledRows.length" padding="lg">
					<div class="mt-card-body">
						<mao-empty icon="history" title="暂无处理记录" description="本次会话内放行或拒绝的审核会显示在这里" />
					</div>
				</mao-card>

				<div v-else class="review-list">
					<mao-card v-for="row in handledRows" :key="row.key" padding="md" bordered>
						<div class="mt-card-body review-row">
							<div class="review-icon" :class="`is-${row.entry.item.targetType}`">
								<mao-icon name="file-clock" :size="22" />
							</div>
							<div class="review-main">
								<div class="row wrap">
									<mao-badge :tone="decisionTone(row.entry.decision)">
										{{ decisionName(row.entry.decision) }}
									</mao-badge>
									<mao-badge tone="neutral">{{ targetName(row.entry.item.targetType) }}</mao-badge>
									<span class="tiny faint">{{ formatTimestamp(Math.floor(row.entry.at / 1000)) }}</span>
								</div>
								<div v-if="row.entry.item.title" class="review-title">{{ row.entry.item.title }}</div>
								<p class="review-content clamp-2">{{ row.entry.item.content }}</p>
								<p v-if="row.entry.reason" class="tiny muted">原因：{{ row.entry.reason }}</p>
							</div>
						</div>
					</mao-card>
				</div>
			</template>
		</section>

		<section v-else-if="activeTab === 'blacklist'" class="stack">
			<div class="grid-auto is-thirds">
				<mao-card padding="md">
					<div class="mt-card-body stat-row">
						<span class="stat-dot is-danger" />
						<mao-metric label="高危词条" :value="String(termStats.high)" />
					</div>
				</mao-card>
				<mao-card padding="md">
					<div class="mt-card-body stat-row">
						<span class="stat-dot is-accent" />
						<mao-metric label="中危词条" :value="String(termStats.medium)" />
					</div>
				</mao-card>
				<mao-card padding="md">
					<div class="mt-card-body stat-row">
						<span class="stat-dot is-blue" />
						<mao-metric label="低危词条" :value="String(termStats.low)" />
					</div>
				</mao-card>
			</div>

			<mao-card padding="md">
				<div class="mt-card-body stack">
					<div class="row-between">
						<div>
							<div class="section-title">热更新候选词</div>
							<p class="section-desc">审核拒绝后自动提取，采纳后立即参与新的审核匹配</p>
						</div>
						<div class="row">
							<mao-button size="sm" variant="bordered" @click="generateSuggestions">
								<mao-icon name="scan-search" :size="14" />
								扫描拒绝记录
							</mao-button>
							<mao-button size="sm" color="primary" :disabled="!suggestions.length || undefined" @click="adoptAllSuggestions">
								全部采纳
							</mao-button>
						</div>
					</div>

					<mao-empty v-if="!suggestions.length" icon="badge-check" title="暂无候选词" description="拒绝内容后会自动出现在这里" />
					<div v-else class="suggestion-list">
						<div v-for="item in suggestions" :key="item.id" class="suggestion-item">
							<div class="row">
								<mao-badge :tone="riskTone(item.level)">{{ riskName(item.level) }}</mao-badge>
								<span class="strong">{{ item.term }}</span>
								<span class="tiny faint">{{ item.from }}</span>
							</div>
							<div class="row">
								<mao-button size="sm" variant="flat" color="danger" @click="ignoreSuggestion(item.id)">忽略</mao-button>
								<mao-button size="sm" variant="bordered" @click="adoptSuggestion(item.id)">采纳</mao-button>
							</div>
						</div>
					</div>
				</div>
			</mao-card>

			<mao-card padding="md">
				<div class="mt-card-body">
					<div class="toolbar filters">
						<mao-text-field
							:value="termSearch"
							icon="search"
							clearable
							placeholder="搜索词条"
							aria-label="搜索词条"
							@mt-input="termSearch = detailValue($event)"
						/>
						<mao-segmented :value="termLevel" label="词条级别" @mt-change="termLevel = (detailValue($event) as 'all' | RiskLevel) || 'all'">
							<mao-segment value="all">全部</mao-segment>
							<mao-segment value="high">高危</mao-segment>
							<mao-segment value="medium">中危</mao-segment>
							<mao-segment value="low">低危</mao-segment>
						</mao-segmented>
						<mao-select
							class="enable-filter"
							:options="JSON.stringify([{ value: 'all', label: '全部状态' }, { value: 'enabled', label: '启用中' }, { value: 'disabled', label: '已停用' }])"
							:value="termEnabled"
							@mt-change="termEnabled = detailValue($event) as 'all' | 'enabled' | 'disabled'"
						/>
						<div class="toolbar-end row">
							<input ref="fileInput" type="file" accept=".md,.txt,text/plain,text/markdown" class="file-input" @change="onFileChange">
							<mao-button variant="bordered" @click="triggerImport">
								<mao-icon name="file-up" :size="15" />
								导入 md / txt
							</mao-button>
							<mao-button color="primary" @click="openTermDialog">
								<mao-icon name="plus" :size="15" />
								新增词条
							</mao-button>
						</div>
					</div>

					<ResponsiveTable
						:columns="termColumns"
						:data-source="filteredTerms"
						row-key="id"
						:actions="termActions"
						:card-title="(record: BlacklistTerm) => record.term"
						:card-subtitle="(record: BlacklistTerm) => `${riskName(record.level)} · ${SOURCE_NAMES[record.source]}`"
						empty-text="暂无词条"
						:pagination="{ showSizeChanger: true, showTotal: (total: number) => `共 ${total} 个词条` }"
					>
						<template #cell-term="{ record }">
							<span class="strong">{{ (record as BlacklistTerm).term }}</span>
						</template>
						<template #cell-level="{ record }">
							<mao-badge :tone="riskTone((record as BlacklistTerm).level)">
								{{ riskName((record as BlacklistTerm).level) }}
							</mao-badge>
						</template>
						<template #cell-source="{ record }">{{ SOURCE_NAMES[(record as BlacklistTerm).source] }}</template>
						<template #cell-enabled="{ record }">
							<mao-badge :tone="(record as BlacklistTerm).enabled ? 'sage' : 'neutral'">
								{{ (record as BlacklistTerm).enabled ? '启用中' : '已停用' }}
							</mao-badge>
						</template>
						<template #cell-createdAt="{ record }">{{ formatTimestamp((record as BlacklistTerm).createdAt) }}</template>
					</ResponsiveTable>
				</div>
			</mao-card>
		</section>

		<section v-else-if="activeTab === 'credit'" class="stack">
			<mao-notice tone="accent" title="用户信用与三级警告">
				每次违规发送一次警告；累计 3 次警告升级为第一阶段封禁 10 分钟，再次 3 次进入第二阶段 3 天，第三阶段永久封禁发言权。
			</mao-notice>

			<div class="toolbar">
				<mao-segmented :value="creditFilter" label="用户范围" @mt-change="creditFilter = (detailValue($event) as 'all' | 'abnormal') || 'all'">
					<mao-segment value="all">全部用户</mao-segment>
					<mao-segment value="abnormal">异常用户</mao-segment>
				</mao-segmented>
				<mao-button variant="bordered" :loading="creditLoading || undefined" @click="loadCreditUsers(true)">
					<mao-icon name="refresh-cw" :size="15" />
					刷新用户
				</mao-button>
			</div>

			<mao-card padding="md">
				<div class="mt-card-body">
					<div v-if="creditLoading" class="loading-state">
						<mao-spinner size="md" label="正在加载用户" />
					</div>

					<ResponsiveTable
						v-else
						:columns="creditColumns"
						:data-source="creditRows"
						:row-key="(row) => row.user.uid"
						:actions="creditActions"
						:card-title="(row: { user: AdminUser; risk: UserRiskProfile }) => row.user.name"
						:card-subtitle="(row: { user: AdminUser; risk: UserRiskProfile }) => maskEmail(row.user.email)"
						empty-text="暂无用户"
						:pagination="{ showSizeChanger: true, showTotal: (total: number) => `共 ${total} 位用户` }"
					>
						<template #cell-name="{ record }">
							<span class="row">
								<mao-avatar :label="initial(record.user.name)" size="sm" />
								<span>
									<span class="strong">{{ record.user.name }}</span>
									<span class="tiny faint block">{{ maskEmail(record.user.email) }}</span>
								</span>
							</span>
						</template>
						<template #cell-device="{ record }">
							<span class="mono tiny">{{ maskDevice(record.risk.deviceId) }}</span>
						</template>
						<template #cell-credit="{ record }">
							<div class="credit-cell">
								<mao-progress
									:value="record.risk.credit"
									:max="100"
									:label="`${record.risk.credit} 分`"
									show-value
									:tone="record.risk.credit >= 80 ? 'sage' : record.risk.credit >= 40 ? 'accent' : undefined"
								/>
							</div>
						</template>
						<template #cell-warnings="{ record }">
							<mao-badge :tone="record.risk.warnings ? 'accent' : 'neutral'">{{ record.risk.warnings }} / 3</mao-badge>
						</template>
						<template #cell-stage="{ record }">
							<mao-badge :tone="stageTone(record.risk.stage)">{{ stageName(record.risk.stage) }}</mao-badge>
						</template>
						<template #cell-status="{ record }">
							<mao-badge :tone="riskStatusTone(record.risk.status)">{{ riskStatusName(record.risk.status) }}</mao-badge>
						</template>
					</ResponsiveTable>
				</div>
			</mao-card>
		</section>

		<section v-else-if="activeTab === 'bans'" class="stack">
			<div class="toolbar">
				<mao-segmented :value="banFilter" label="封禁状态" @mt-change="banFilter = (detailValue($event) as 'all' | 'active' | 'inactive') || 'active'">
					<mao-segment value="active">生效中</mao-segment>
					<mao-segment value="inactive">已解除</mao-segment>
					<mao-segment value="all">全部</mao-segment>
				</mao-segmented>
			</div>

			<mao-card padding="md">
				<div class="mt-card-body">
					<ResponsiveTable
						:columns="banColumns"
						:data-source="filteredBans"
						row-key="id"
						:actions="banActions"
						:card-title="(record: BanRecord) => `${banTargetName(record.target)}：${record.value}`"
						:card-subtitle="(record: BanRecord) => record.reason"
						empty-text="暂无封禁记录"
						:pagination="{ showSizeChanger: true, showTotal: (total: number) => `共 ${total} 条记录` }"
					>
						<template #cell-target="{ record }">
							<mao-badge tone="neutral">{{ banTargetName((record as BanRecord).target) }}</mao-badge>
						</template>
						<template #cell-value="{ record }">
							<span class="mono tiny">
								{{ (record as BanRecord).target === 'device' ? maskDevice((record as BanRecord).value) : (record as BanRecord).target === 'ip' ? maskIp((record as BanRecord).value) : (record as BanRecord).value }}
							</span>
						</template>
						<template #cell-reason="{ record }">{{ (record as BanRecord).reason }}</template>
						<template #cell-level="{ record }">
							<mao-badge :tone="riskTone((record as BanRecord).level)">{{ riskName((record as BanRecord).level) }}</mao-badge>
						</template>
						<template #cell-stage="{ record }">
							<mao-badge :tone="stageTone((record as BanRecord).stage)">{{ stageName((record as BanRecord).stage) }}</mao-badge>
						</template>
						<template #cell-createdAt="{ record }">{{ formatTimestamp((record as BanRecord).createdAt) }}</template>
						<template #cell-expiresAt="{ record }">
							{{ (record as BanRecord).expiresAt === null ? '永久' : (record as BanRecord).expiresAt ? formatTimestamp((record as BanRecord).expiresAt as number) : '-' }}
						</template>
						<template #cell-active="{ record }">
							<mao-badge :tone="(record as BanRecord).active ? 'danger' : 'neutral'">
								{{ (record as BanRecord).active ? '生效中' : '已解除' }}
							</mao-badge>
						</template>
					</ResponsiveTable>
				</div>
			</mao-card>
		</section>

		<section v-else class="stack">
			<div class="risk-layers">
				<mao-card padding="md">
					<div class="mt-card-body stack">
						<div class="row-between">
							<div class="row">
								<span class="layer-index">L1</span>
								<div>
									<div class="section-title">确认性身份控制</div>
									<p class="section-desc">判断身份是否有效、是否拥有匿名发言资格</p>
								</div>
							</div>
							<mao-switch :checked="policy.identity || undefined" aria-label="身份控制" @mt-change="setPolicy('identity', $event)" />
						</div>
						<p class="policy-text">
							服务端签发、验证和吊销匿名凭证，客户端不能自行决定权限。无法获得服务端授权时，主站强制登录。
						</p>
					</div>
				</mao-card>

				<mao-card padding="md">
					<div class="mt-card-body stack">
						<div class="row-between">
							<div class="row">
								<span class="layer-index">L2</span>
								<div>
									<div class="section-title">概率性设备识别</div>
									<p class="section-desc">是否关联已知风险设备，以及关联置信度</p>
								</div>
							</div>
							<mao-switch :checked="policy.device || undefined" aria-label="设备识别" @mt-change="setPolicy('device', $event)" />
						</div>
						<p class="policy-text">
							结合浏览器指纹、设备令牌与历史关联，允许误差，不把相似性当作事实。清 Cookie 后新凭证仍会继承设备限制。
						</p>
					</div>
				</mao-card>

				<mao-card padding="md">
					<div class="mt-card-body stack">
						<div class="row-between">
							<div class="row">
								<span class="layer-index">L3</span>
								<div>
									<div class="section-title">行为异常检测</div>
									<p class="section-desc">当前行为风险及异常类型</p>
								</div>
							</div>
							<mao-switch :checked="policy.behavior || undefined" aria-label="行为检测" @mt-change="setPolicy('behavior', $event)" />
						</div>
						<p class="policy-text">
							识别批量发言、刷屏、自动化访问和内容滥用。行为证据与设备识别结果一起进入风险决策引擎。
						</p>
					</div>
				</mao-card>
			</div>

			<mao-card padding="md">
				<div class="mt-card-body stack">
					<div class="section-title">放行方式</div>
					<div class="decision-grid">
						<div class="decision-card">
							<mao-badge tone="sage">正常放行</mao-badge>
							<p>内容公开展示，用户收到成功反馈。</p>
						</div>
						<div class="decision-card">
							<mao-badge tone="accent">延迟放行</mao-badge>
							<p>内容暂存，等待人工进一步审核。</p>
						</div>
						<div class="decision-card">
							<mao-badge tone="blue">伪放行</mao-badge>
							<p>用户收到成功反馈，但内容实际上没有公开。</p>
						</div>
						<div class="decision-card">
							<mao-badge tone="danger">拒绝</mao-badge>
							<p>明确拒绝发布，并记录违规证据。</p>
						</div>
					</div>
				</div>
			</mao-card>

			<mao-card padding="md">
				<div class="mt-card-body stack">
					<div class="section-title">警告与封禁阶段</div>
					<div class="stage-grid">
						<div class="stage-card">
							<mao-badge tone="blue">一审</mao-badge>
							<p>触发机器词库低危，伪放行并记录。</p>
						</div>
						<div class="stage-card">
							<mao-badge tone="accent">二审</mao-badge>
							<p>触发机器词库中危，伪放行并附加设备警告。</p>
						</div>
						<div class="stage-card">
							<mao-badge tone="danger">三审</mao-badge>
							<p>触发高危并被人工拒绝，进入概率性设备识别与封禁。</p>
						</div>
					</div>
					<mao-descriptions>
						<mao-descriptions-item label="第一阶段">累计 3 次警告，封禁 10 分钟</mao-descriptions-item>
						<mao-descriptions-item label="第二阶段">再次 3 次警告，封禁 3 天</mao-descriptions-item>
						<mao-descriptions-item label="第三阶段">再次 3 次警告，永久封禁发言权</mao-descriptions-item>
						<mao-descriptions-item label="封禁对象">设备指纹、IP，登录用户追加账号 ID</mao-descriptions-item>
					</mao-descriptions>
				</div>
			</mao-card>

			<mao-card padding="md">
				<div class="mt-card-body stack">
					<div class="section-title">自动化策略</div>
					<div class="switch-list">
						<div class="switch-row">
							<div>
								<div class="strong">审核拒绝自动更新词库</div>
								<p class="section-desc">从拒绝内容中提取候选词，降低人工维护成本</p>
							</div>
							<mao-switch :checked="policy.autoHotUpdate || undefined" aria-label="自动热更新" @mt-change="setPolicy('autoHotUpdate', $event)" />
						</div>
						<div class="switch-row">
							<div>
								<div class="strong">高危自动封禁</div>
								<p class="section-desc">高危命中且人工拒绝后，直接封禁设备、IP 与账号</p>
							</div>
							<mao-switch :checked="policy.autoBan || undefined" aria-label="自动封禁" @mt-change="setPolicy('autoBan', $event)" />
						</div>
					</div>
				</div>
			</mao-card>
		</section>

		<mao-dialog :open="rejectOpen || undefined" heading="拒绝审核" size="sm" closable @mt-close="rejectOpen = false">
			<div class="stack">
				<mao-notice v-if="rejectItem && riskOf(rejectItem).level === 'high'" tone="danger" title="高危命中">
					该内容命中高危词库，拒绝后将直接封禁作者的设备、IP 与账号。
				</mao-notice>
				<mao-text-area
					label="拒绝原因"
					:value="rejectReason"
					:rows="4"
					placeholder="填写拒绝原因，原因会进入词库热更新与审核日志"
					@mt-input="rejectReason = detailValue($event)"
				/>
			</div>
			<mao-button slot="actions" variant="flat" @click="rejectOpen = false">取消</mao-button>
			<mao-button slot="actions" color="danger" @click="confirmReject">确认拒绝</mao-button>
		</mao-dialog>

		<mao-dialog
			:open="detailOpen || undefined"
			:heading="detailItem?.title || '审核详情'"
			size="md"
			closable
			@mt-close="detailOpen = false"
		>
			<div v-if="detailItem" class="stack">
				<div class="row wrap">
					<mao-badge tone="blue">{{ targetName(detailItem.targetType) }}</mao-badge>
					<mao-badge v-if="riskOf(detailItem).level" :tone="riskTone(riskOf(detailItem).level!)">
						{{ riskName(riskOf(detailItem).level!) }}
					</mao-badge>
				</div>
				<div class="detail-content">{{ detailItem.content }}</div>
				<mao-descriptions>
					<mao-descriptions-item label="作者">{{ detailItem.author }}</mao-descriptions-item>
					<mao-descriptions-item label="设备">{{ deviceOf(detailItem) }}</mao-descriptions-item>
					<mao-descriptions-item label="IP">{{ ipOf(detailItem) }}</mao-descriptions-item>
					<mao-descriptions-item label="提交时间">{{ formatTimestamp(detailItem.created) }}</mao-descriptions-item>
				</mao-descriptions>
			</div>
			<mao-button slot="actions" variant="flat" @click="detailOpen = false">关闭</mao-button>
			<mao-button v-if="detailItem" slot="actions" color="success" @click="decide(detailItem, 'pass'); detailOpen = false">放行</mao-button>
			<mao-button v-if="detailItem" slot="actions" color="danger" variant="bordered" @click="openReject(detailItem); detailOpen = false">拒绝</mao-button>
		</mao-dialog>

		<mao-dialog :open="termDialogOpen || undefined" heading="新增黑名单词条" size="sm" closable @mt-close="termDialogOpen = false">
			<div class="stack">
				<mao-text-field
					label="词条"
					required
					:value="newTerm"
					placeholder="例如：加微信"
					@mt-input="newTerm = detailValue($event)"
				/>
				<mao-select
					label="风险级别"
					:options="levelOptions"
					:value="newTermLevel"
					@mt-change="newTermLevel = (detailValue($event) as RiskLevel) || 'medium'"
				/>
			</div>
			<mao-button slot="actions" variant="flat" @click="termDialogOpen = false">取消</mao-button>
			<mao-button slot="actions" color="primary" @click="saveTerm">添加</mao-button>
		</mao-dialog>

		<mao-dialog :open="importOpen || undefined" heading="导入黑名单词条" size="sm" closable @mt-close="importOpen = false">
			<div class="stack">
				<mao-notice tone="blue" title="已解析词条">
					共 {{ importTerms.length }} 个，导入后会立即参与审核匹配。
				</mao-notice>
				<div class="term-preview">
					<mao-chip v-for="term in importTerms.slice(0, 20)" :key="term">{{ term }}</mao-chip>
					<span v-if="importTerms.length > 20" class="tiny faint">等 {{ importTerms.length }} 个词条</span>
				</div>
				<mao-select
					label="统一风险级别"
					:options="levelOptions"
					:value="importLevel"
					@mt-change="importLevel = (detailValue($event) as RiskLevel) || 'medium'"
				/>
			</div>
			<mao-button slot="actions" variant="flat" @click="importOpen = false">取消</mao-button>
			<mao-button slot="actions" color="primary" @click="confirmImport">导入 {{ importTerms.length }} 个词条</mao-button>
		</mao-dialog>

		<mao-dialog :open="banOpen || undefined" heading="封禁用户" size="sm" closable @mt-close="banOpen = false">
			<div v-if="banTargetUser" class="stack">
				<mao-notice tone="danger" title="封禁对象">
					{{ banTargetUser.name }} · {{ maskDevice(banTargetUser.deviceId) }} · {{ maskIp(banTargetUser.ip) }}
				</mao-notice>
				<div class="stack">
					<span class="form-label">选择封禁对象</span>
					<div class="row wrap">
						<mao-checkbox :checked="banTargets.includes('device') || undefined" @mt-change="toggleBanTarget('device', $event)">设备指纹</mao-checkbox>
						<mao-checkbox :checked="banTargets.includes('ip') || undefined" @mt-change="toggleBanTarget('ip', $event)">IP</mao-checkbox>
						<mao-checkbox :checked="banTargets.includes('account') || undefined" @mt-change="toggleBanTarget('account', $event)">账号</mao-checkbox>
					</div>
				</div>
				<mao-select
					label="风险级别"
					:options="levelOptions"
					:value="banLevel"
					@mt-change="banLevel = (detailValue($event) as RiskLevel) || 'medium'"
				/>
				<mao-text-area
					label="封禁原因"
					:value="banReason"
					:rows="3"
					placeholder="填写封禁原因"
					@mt-input="banReason = detailValue($event)"
				/>
			</div>
			<mao-button slot="actions" variant="flat" @click="banOpen = false">取消</mao-button>
			<mao-button slot="actions" color="danger" @click="confirmBan">确认封禁</mao-button>
		</mao-dialog>
	</div>
</template>

<style scoped>
.count {
	margin-left: 6px;
	color: var(--mt-faint);
	font-size: var(--mt-fs-xs);
}

.loading-state {
	display: flex;
	justify-content: center;
	padding: 64px 0;
}

.review-list {
	display: flex;
	flex-direction: column;
	gap: var(--mt-space-3);
}

.review-row {
	display: flex;
	gap: var(--mt-space-4);
	align-items: flex-start;
}

.review-icon {
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
	width: 46px;
	height: 46px;
	border-radius: var(--mt-radius-lg);
	background: var(--mt-surface-2);
	color: var(--mt-muted);
}

.review-icon.is-article {
	background: var(--mt-blue-soft);
	color: var(--mt-blue);
}

.review-icon.is-comment {
	background: var(--mt-sage-soft);
	color: var(--mt-sage);
}

.review-icon.is-profile {
	background: var(--mt-accent-soft);
	color: var(--mt-accent);
}

.review-main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: var(--mt-space-2);
}

.review-title {
	font-size: var(--mt-fs-md);
	font-weight: 600;
	line-height: var(--mt-lh-tight);
}

.review-content {
	margin: 0;
	color: var(--mt-muted);
	font-size: var(--mt-fs-sm);
	white-space: pre-line;
}

.review-meta {
	display: flex;
	align-items: center;
	gap: var(--mt-space-4);
	flex-wrap: wrap;
}

.review-actions {
	display: flex;
	align-items: flex-start;
	gap: var(--mt-space-2);
	flex: none;
}

.danger-icon {
	color: var(--mt-danger);
}

.stat-row {
	display: flex;
	align-items: center;
	gap: var(--mt-space-3);
}

.stat-dot {
	width: 10px;
	height: 10px;
	border-radius: 50%;
	flex: none;
}

.stat-dot.is-danger {
	background: var(--mt-danger);
}

.stat-dot.is-accent {
	background: var(--mt-accent);
}

.stat-dot.is-blue {
	background: var(--mt-blue);
}

.grid-auto.is-thirds {
	grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
}

.suggestion-list {
	display: flex;
	flex-direction: column;
	gap: var(--mt-space-2);
}

.suggestion-item {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--mt-space-3);
	padding: 10px 12px;
	border: 1px solid var(--mt-border);
	border-radius: var(--mt-radius);
	background: var(--mt-surface-2);
}

.filters {
	margin-bottom: var(--mt-space-3);
}

.filters :deep(mao-text-field) {
	width: 240px;
	max-width: 100%;
}

.filters :deep(.enable-filter) {
	width: 140px;
}

.file-input {
	display: none;
}

.credit-cell {
	min-width: 130px;
}

.block {
	display: block;
}

.mono {
	font-family: var(--mt-mono);
}

.risk-layers {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
	gap: var(--mt-space-3);
}

.layer-index {
	display: inline-grid;
	place-items: center;
	width: 34px;
	height: 34px;
	border-radius: var(--mt-radius);
	background: var(--mt-accent-soft);
	color: var(--mt-accent);
	font-weight: 600;
	font-size: var(--mt-fs-sm);
}

.policy-text {
	margin: 0;
	color: var(--mt-muted);
	font-size: var(--mt-fs-sm);
	line-height: 1.6;
}

.decision-grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
	gap: var(--mt-space-3);
}

.decision-card,
.stage-card {
	display: flex;
	flex-direction: column;
	gap: 8px;
	padding: var(--mt-space-3);
	border: 1px solid var(--mt-border);
	border-radius: var(--mt-radius);
	background: var(--mt-surface-2);
}

.decision-card p,
.stage-card p {
	margin: 0;
	color: var(--mt-muted);
	font-size: var(--mt-fs-sm);
}

.stage-grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
	gap: var(--mt-space-3);
}

.switch-list {
	display: flex;
	flex-direction: column;
	border: 1px solid var(--mt-border);
	border-radius: var(--mt-radius);
	overflow: hidden;
}

.switch-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--mt-space-4);
	padding: 12px 14px;
}

.switch-row + .switch-row {
	border-top: 1px solid var(--mt-border);
}

.detail-content {
	max-height: 320px;
	overflow: auto;
	padding: var(--mt-space-3);
	border-radius: var(--mt-radius);
	background: var(--mt-surface-2);
	white-space: pre-wrap;
	font-size: var(--mt-fs-sm);
	color: var(--mt-text);
}

.term-preview {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	max-height: 160px;
	overflow: auto;
	padding: var(--mt-space-2);
	border-radius: var(--mt-radius);
	background: var(--mt-surface-2);
}

.form-label {
	font-size: var(--mt-fs-xs);
	color: var(--mt-muted);
}

.wrap {
	flex-wrap: wrap;
}

@media (max-width: 768px) {
	.page :deep(mao-segmented) {
		max-width: 100%;
		overflow-x: auto;
		scrollbar-width: none;
	}

	.page :deep(mao-segment) {
		flex: none;
		white-space: nowrap;
	}

	.review-row {
		flex-direction: column;
	}

	.review-actions {
		width: 100%;
		flex-direction: row;
		flex-wrap: wrap;
	}

	.filters :deep(mao-text-field),
	.filters :deep(.enable-filter) {
		width: 100%;
	}

	.suggestion-item {
		align-items: flex-start;
		flex-direction: column;
	}
}
</style>
