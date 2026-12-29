import type {
	BanTarget,
	LogCategory,
	QuestionType,
	ReviewDecision,
	ReviewTargetType,
	RiskLevel,
	RiskStatus,
	TestStatus,
} from '~/types/admin'
import type { MaoBadgeTone } from '~/utils/mapping'

const RISK_META: Record<RiskLevel, { name: string; tone: MaoBadgeTone }> = {
	high: { name: '高危', tone: 'danger' },
	medium: { name: '中危', tone: 'accent' },
	low: { name: '低危', tone: 'blue' },
}

const DECISION_META: Record<ReviewDecision, { name: string; tone: MaoBadgeTone }> = {
	pass: { name: '正常放行', tone: 'sage' },
	delay: { name: '延迟放行', tone: 'accent' },
	fake: { name: '伪放行', tone: 'blue' },
	reject: { name: '拒绝', tone: 'danger' },
}

const TARGET_NAMES: Record<ReviewTargetType, string> = {
	article: '文章',
	comment: '评论',
	profile: '用户资料',
}

const BAN_TARGET_NAMES: Record<BanTarget, string> = {
	device: '设备',
	ip: 'IP',
	account: '账号',
}

const STATUS_META: Record<RiskStatus, { name: string; tone: MaoBadgeTone }> = {
	normal: { name: '正常', tone: 'sage' },
	disabled: { name: '已停用', tone: 'neutral' },
	banned: { name: '封禁中', tone: 'danger' },
}

const STAGE_NAMES = ['正常', '第一阶段 · 10 分钟', '第二阶段 · 3 天', '第三阶段 · 永久'] as const

const LOG_CATEGORY_META: Record<LogCategory, { name: string; tone: MaoBadgeTone }> = {
	site: { name: '网站更新', tone: 'blue' },
	article: { name: '文章', tone: 'sage' },
	review: { name: '审核', tone: 'accent' },
	ban: { name: '封禁', tone: 'danger' },
	question: { name: '题库', tone: 'neutral' },
}

const TEST_STATUS_META: Record<TestStatus, { name: string; tone: MaoBadgeTone }> = {
	published: { name: '已发布', tone: 'sage' },
	draft: { name: '草稿', tone: 'accent' },
	disabled: { name: '已停用', tone: 'neutral' },
}

const QUESTION_TYPE_NAMES: Record<QuestionType, string> = {
	single: '单选',
	multiple: '多选',
	scale: '量表评分',
}

export const riskName = (level: RiskLevel) => RISK_META[level].name

export const riskTone = (level: RiskLevel): MaoBadgeTone => RISK_META[level].tone

export const decisionName = (decision: ReviewDecision) => DECISION_META[decision].name

export const decisionTone = (decision: ReviewDecision): MaoBadgeTone => DECISION_META[decision].tone

export const targetName = (type: ReviewTargetType) => TARGET_NAMES[type]

export const banTargetName = (target: BanTarget) => BAN_TARGET_NAMES[target]

export const riskStatusName = (status: RiskStatus) => STATUS_META[status].name

export const riskStatusTone = (status: RiskStatus): MaoBadgeTone => STATUS_META[status].tone

export const stageName = (stage: number) => STAGE_NAMES[Math.min(3, Math.max(0, stage))] ?? STAGE_NAMES[0]

export const stageTone = (stage: number): MaoBadgeTone => {
	if (stage >= 3) return 'danger'
	if (stage > 0) return 'accent'
	return 'sage'
}

export const logCategoryName = (category: LogCategory) => LOG_CATEGORY_META[category].name

export const logCategoryTone = (category: LogCategory): MaoBadgeTone =>
	LOG_CATEGORY_META[category].tone

export const testStatusName = (status: TestStatus) => TEST_STATUS_META[status].name

export const testStatusTone = (status: TestStatus): MaoBadgeTone => TEST_STATUS_META[status].tone

export const questionTypeName = (type: QuestionType) => QUESTION_TYPE_NAMES[type]

export function maskDevice(deviceId: string): string {
	if (!deviceId) return '未采集'
	if (deviceId.length <= 8) return `${deviceId.slice(0, 2)}****`
	return `${deviceId.slice(0, 4)}••••••${deviceId.slice(-4)}`
}

export function maskIp(ip: string): string {
	if (!ip) return '未采集'
	const parts = ip.split('.')
	if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`
	return `${ip.slice(0, 3)}****`
}

export function maskEmail(email: string): string {
	const at = email.indexOf('@')
	if (at <= 0) return email
	const name = email.slice(0, at)
	const visible = name.slice(0, 1)
	return `${visible}${'*'.repeat(Math.max(2, Math.min(4, name.length - 1)))}${email.slice(at)}`
}

export function maskAccount(name: string): string {
	if (!name) return '匿名'
	return name.length <= 1 ? `${name}*` : `${name.slice(0, 1)}${'*'.repeat(Math.min(3, name.length - 1))}`
}
