import type {
	BanRecord,
	BlacklistTerm,
	HotUpdateSuggestion,
	RiskPolicy,
	SiteLog,
	TestSet,
	UserRiskProfile,
} from '~/types/admin'

export const MOCK_BASE_TIME = 1796515200

export const TEST_CATEGORIES = ['情绪状态', '压力管理', '人际关系', '睡眠', '自我认知'] as const

export function deviceIdOf(uid: number): string {
	const hex = Math.abs(Math.imul(uid + 17, 2654435761)).toString(16).padStart(8, '0').slice(0, 8)
	return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(0, 2)}${hex.slice(2, 4)}`
}

const hoursAgo = (hours: number) => MOCK_BASE_TIME + 20 * 3600 - hours * 3600

export function seedBlacklist(): BlacklistTerm[] {
	return [
		{ id: 'bl-1', term: '赌博', level: 'high', source: 'manual', hits: 46, enabled: true, createdAt: hoursAgo(720) },
		{ id: 'bl-2', term: '毒品', level: 'high', source: 'manual', hits: 12, enabled: true, createdAt: hoursAgo(720) },
		{ id: 'bl-3', term: '代开发票', level: 'high', source: 'upload', hits: 31, enabled: true, createdAt: hoursAgo(360) },
		{ id: 'bl-4', term: '加微信', level: 'medium', source: 'upload', hits: 128, enabled: true, createdAt: hoursAgo(360) },
		{ id: 'bl-5', term: '联系方式', level: 'medium', source: 'manual', hits: 87, enabled: true, createdAt: hoursAgo(480) },
		{ id: 'bl-6', term: '刷单', level: 'medium', source: 'upload', hits: 64, enabled: true, createdAt: hoursAgo(360) },
		{ id: 'bl-7', term: '贷款', level: 'medium', source: 'manual', hits: 39, enabled: true, createdAt: hoursAgo(600) },
		{ id: 'bl-8', term: '傻瓜', level: 'low', source: 'hot-update', hits: 18, enabled: true, createdAt: hoursAgo(48) },
		{ id: 'bl-9', term: '废物', level: 'low', source: 'manual', hits: 25, enabled: true, createdAt: hoursAgo(240) },
		{ id: 'bl-10', term: '滚', level: 'low', source: 'hot-update', hits: 9, enabled: false, createdAt: hoursAgo(72) },
	]
}

export function seedSuggestions(): HotUpdateSuggestion[] {
	return [
		{ id: 'hs-1', term: '博彩', level: 'high', from: '审核拒绝自动提取', createdAt: hoursAgo(6) },
		{ id: 'hs-2', term: '私聊返利', level: 'medium', from: '审核拒绝自动提取', createdAt: hoursAgo(9) },
	]
}

export function seedRiskProfiles(): UserRiskProfile[] {
	return [
		{ uid: 1, name: '林深', deviceId: deviceIdOf(1), ip: '203.0.113.11', credit: 100, warnings: 0, stage: 0, status: 'normal' },
		{ uid: 2, name: '晚风', deviceId: deviceIdOf(2), ip: '203.0.113.24', credit: 78, warnings: 2, stage: 0, status: 'normal' },
		{ uid: 3, name: '阿澜', deviceId: deviceIdOf(3), ip: '203.0.113.37', credit: 46, warnings: 3, stage: 1, status: 'banned', banUntil: MOCK_BASE_TIME + 20 * 3600 + 600 },
		{ uid: 4, name: '沐白', deviceId: deviceIdOf(4), ip: '203.0.113.48', credit: 88, warnings: 0, stage: 0, status: 'disabled' },
		{ uid: 5, name: '屿川', deviceId: deviceIdOf(5), ip: '203.0.113.59', credit: 12, warnings: 6, stage: 2, status: 'banned', banUntil: MOCK_BASE_TIME + 20 * 3600 + 3 * 24 * 3600 },
		{ uid: 6, name: '折枝', deviceId: deviceIdOf(6), ip: '203.0.113.66', credit: 0, warnings: 9, stage: 3, status: 'banned', banUntil: null },
	]
}

export function seedBans(): BanRecord[] {
	return [
		{ id: 'ban-1', target: 'device', value: deviceIdOf(3), reason: '短时间内批量重复发言', level: 'medium', stage: 1, createdAt: hoursAgo(2), expiresAt: MOCK_BASE_TIME + 20 * 3600 + 600, active: true, operator: '管理员' },
		{ id: 'ban-2', target: 'device', value: deviceIdOf(5), reason: '多次发布广告与联系方式', level: 'high', stage: 2, createdAt: hoursAgo(30), expiresAt: MOCK_BASE_TIME + 20 * 3600 + 3 * 24 * 3600, active: true, operator: '管理员' },
		{ id: 'ban-3', target: 'account', value: '屿川', reason: '登录后继续导流', level: 'high', stage: 2, createdAt: hoursAgo(29), expiresAt: MOCK_BASE_TIME + 20 * 3600 + 3 * 24 * 3600, active: true, operator: '管理员' },
		{ id: 'ban-4', target: 'device', value: deviceIdOf(6), reason: '人工审核拒绝后仍持续违规', level: 'high', stage: 3, createdAt: hoursAgo(120), expiresAt: null, active: true, operator: '管理员' },
		{ id: 'ban-5', target: 'ip', value: '203.0.113.90', reason: '关联已知风险设备', level: 'high', stage: 3, createdAt: hoursAgo(200), expiresAt: null, active: true, operator: '系统' },
		{ id: 'ban-6', target: 'device', value: deviceIdOf(9), reason: '观察期满已自动解除', level: 'low', stage: 1, createdAt: hoursAgo(400), expiresAt: hoursAgo(390), active: false, operator: '系统' },
	]
}

export function seedLogs(): SiteLog[] {
	return [
		{ id: 'log-1', category: 'site', action: '站点配置更新', detail: '更新站点描述与 SEO 关键词', operator: '管理员', createdAt: hoursAgo(1) },
		{ id: 'log-2', category: 'review', action: '伪放行', detail: '评论「加微信了解详情」命中中危词库，对用户展示成功但不公开', operator: '管理员', createdAt: hoursAgo(2) },
		{ id: 'log-3', category: 'article', action: '文章发布', detail: '《如何与焦虑共处》已发布到心理文章栏目', operator: '编辑', createdAt: hoursAgo(4) },
		{ id: 'log-4', category: 'ban', action: '设备封禁', detail: '设备指纹存在高危关联，进入第二阶段封禁', operator: '系统', createdAt: hoursAgo(6) },
		{ id: 'log-5', category: 'question', action: '题库更新', detail: '焦虑自评量表新增 1 道量表题', operator: '编辑', createdAt: hoursAgo(9) },
		{ id: 'log-6', category: 'review', action: '审核拒绝', detail: '文章《兼职日结》命中高危词库，直接拒绝并封禁', operator: '管理员', createdAt: hoursAgo(12) },
		{ id: 'log-7', category: 'site', action: '网站更新', detail: '前台发布 1.4.0，新增星愿墙回响', operator: '管理员', createdAt: hoursAgo(26) },
		{ id: 'log-8', category: 'article', action: '草稿保存', detail: '《写给失眠的你》保存为草稿', operator: '编辑', createdAt: hoursAgo(30) },
		{ id: 'log-9', category: 'ban', action: '账号解封', detail: '观察期满，解除账号发言限制', operator: '系统', createdAt: hoursAgo(48) },
		{ id: 'log-10', category: 'question', action: '题库发布', detail: '压力水平测试发布上线', operator: '编辑', createdAt: hoursAgo(60) },
	]
}

export function seedTestSets(): TestSet[] {
	return [
		{
			id: 'test-1',
			title: '焦虑自评量表（简版）',
			description: '用于初步了解近期焦虑情绪的频率与强度，结果仅作自我觉察参考。',
			category: '情绪状态',
			status: 'published',
			createdAt: hoursAgo(200),
			updatedAt: hoursAgo(9),
			questions: [
				{
					id: 'q-1-1',
					text: '最近两周，我常感到紧张、不安或心里发慌。',
					type: 'scale',
					options: [
						{ label: '从不', score: 0 },
						{ label: '偶尔', score: 1 },
						{ label: '经常', score: 2 },
						{ label: '总是', score: 3 },
					],
				},
				{
					id: 'q-1-2',
					text: '我很难停止或控制自己的担忧。',
					type: 'scale',
					options: [
						{ label: '从不', score: 0 },
						{ label: '偶尔', score: 1 },
						{ label: '经常', score: 2 },
						{ label: '总是', score: 3 },
					],
				},
				{
					id: 'q-1-3',
					text: '当焦虑出现时，你最常出现的身体反应是？',
					type: 'single',
					options: [
						{ label: '心跳加快', score: 1 },
						{ label: '呼吸变浅', score: 1 },
						{ label: '肩颈紧绷', score: 1 },
						{ label: '没有明显反应', score: 0 },
					],
				},
			],
		},
		{
			id: 'test-2',
			title: '睡眠质量自测',
			description: '从入睡、夜醒与醒后状态三个角度，看看最近的睡眠质量。',
			category: '睡眠',
			status: 'draft',
			createdAt: hoursAgo(90),
			updatedAt: hoursAgo(30),
			questions: [
				{
					id: 'q-2-1',
					text: '躺下后通常需要多久才能入睡？',
					type: 'single',
					options: [
						{ label: '15 分钟内', score: 0 },
						{ label: '15 到 30 分钟', score: 1 },
						{ label: '30 到 60 分钟', score: 2 },
						{ label: '超过 1 小时', score: 3 },
					],
				},
				{
					id: 'q-2-2',
					text: '夜里醒来的次数大约是？',
					type: 'single',
					options: [
						{ label: '不醒', score: 0 },
						{ label: '1 次', score: 1 },
						{ label: '2 到 3 次', score: 2 },
						{ label: '3 次以上', score: 3 },
					],
				},
				{
					id: 'q-2-3',
					text: '早上醒来后，你通常感觉恢复得怎么样？',
					type: 'scale',
					options: [
						{ label: '完全恢复', score: 0 },
						{ label: '基本恢复', score: 1 },
						{ label: '有些疲惫', score: 2 },
						{ label: '非常疲惫', score: 3 },
					],
				},
			],
		},
		{
			id: 'test-3',
			title: '压力水平测试',
			description: '识别近期压力来源与身体信号，帮助你找到更适合的放松方式。',
			category: '压力管理',
			status: 'published',
			createdAt: hoursAgo(500),
			updatedAt: hoursAgo(60),
			questions: [
				{
					id: 'q-3-1',
					text: '最近一周，压力对你的影响主要体现在？',
					type: 'multiple',
					options: [
						{ label: '情绪波动', score: 1 },
						{ label: '注意力下降', score: 1 },
						{ label: '睡眠变化', score: 1 },
						{ label: '身体不适', score: 1 },
					],
				},
				{
					id: 'q-3-2',
					text: '当压力来临时，你通常能及时觉察并调整吗？',
					type: 'scale',
					options: [
						{ label: '总能', score: 0 },
						{ label: '大多数时候可以', score: 1 },
						{ label: '偶尔可以', score: 2 },
						{ label: '很难', score: 3 },
					],
				},
			],
		},
	]
}

export function seedPolicy(): RiskPolicy {
	return {
		identity: true,
		device: true,
		behavior: true,
		autoHotUpdate: true,
		autoBan: true,
	}
}
