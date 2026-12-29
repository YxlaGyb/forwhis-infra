export type RiskLevel = 'high' | 'medium' | 'low'

export type ReviewTargetType = 'article' | 'comment' | 'profile'

export type ReviewDecision = 'pass' | 'delay' | 'fake' | 'reject'

export type RiskStatus = 'normal' | 'disabled' | 'banned'

export type BanTarget = 'device' | 'ip' | 'account'

export type LogCategory = 'site' | 'article' | 'review' | 'ban' | 'question'

export type TestStatus = 'published' | 'draft' | 'disabled'

export type QuestionType = 'single' | 'multiple' | 'scale'

export interface BlacklistTerm {
	id: string
	term: string
	level: RiskLevel
	source: 'manual' | 'upload' | 'hot-update'
	hits: number
	enabled: boolean
	createdAt: number
}

export interface HotUpdateSuggestion {
	id: string
	term: string
	level: RiskLevel
	from: string
	createdAt: number
}

export interface ReviewQueueItem {
	key: string
	targetType: ReviewTargetType
	targetId: number
	title?: string
	content: string
	author: string
	authorId?: number
	created: number
	deviceId?: string
	ip?: string
}

export interface HandledReview {
	decision: ReviewDecision
	reason?: string
	at: number
	item: ReviewQueueItem
}

export interface UserRiskProfile {
	uid: number
	name: string
	deviceId: string
	ip: string
	credit: number
	warnings: number
	stage: number
	status: RiskStatus
	banUntil?: number | null
	note?: string
}

export interface BanRecord {
	id: string
	target: BanTarget
	value: string
	reason: string
	level: RiskLevel
	stage: number
	createdAt: number
	expiresAt?: number | null
	active: boolean
	operator: string
}

export interface SiteLog {
	id: string
	category: LogCategory
	action: string
	detail: string
	operator: string
	createdAt: number
}

export interface TestQuestion {
	id: string
	text: string
	type: QuestionType
	options: { label: string; score: number }[]
}

export interface TestSet {
	id: string
	title: string
	description: string
	category: string
	status: TestStatus
	questions: TestQuestion[]
	createdAt: number
	updatedAt: number
}

export interface RiskPolicy {
	identity: boolean
	device: boolean
	behavior: boolean
	autoHotUpdate: boolean
	autoBan: boolean
}

export interface AdminReviewRecord {
	review_id: number
	target_type: string
	target_id: number
	status: number
	reason: string
	created: number
	pending_data?: Record<string, string>
}
