<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { errorMessage } from '~/api/client'
import { settingsApi } from '~/api'
import type {
	AllSettings,
	FeatureSettings,
	SeoSettings,
	SettingsSection,
	SiteSettings,
} from '~/types/domain'

definePageMeta({ layout: 'admin' })

const { message, modal } = useNotify()

const sections = [
	{ key: 'site', icon: 'globe', title: '站点信息', description: '网站名称、Logo、描述等基本信息' },
	{ key: 'feature', icon: 'sliders-horizontal', title: '功能开关', description: '注册、评论、验证码等功能控制' },
	{ key: 'seo', icon: 'search', title: 'SEO 设置', description: '关键词、作者、站点地图' },
] as const

const featureItems: { key: keyof FeatureSettings; title: string; description: string }[] = [
	{
		key: 'enableRegistration',
		title: '允许用户注册',
		description: '关闭后新用户将无法注册，仅允许现有用户登录',
	},
	{ key: 'enableComments', title: '允许评论', description: '关闭后全站将禁用评论功能' },
	{ key: 'enableEmailVerify', title: '邮箱验证', description: '开启后新用户注册需要验证邮箱' },
	{ key: 'enableCaptcha', title: '验证码', description: '开启后在登录和注册时需要输入验证码' },
]

const siteFields: {
	key: keyof SiteSettings
	title: string
	hint?: string
	placeholder: string
	maxlength?: number
	count?: boolean
	required?: boolean
}[] = [
	{
		key: 'siteName',
		title: '网站名称',
		hint: '显示在浏览器标签页和网站头部',
		placeholder: '例如：林影心语',
		maxlength: 50,
		count: true,
		required: true,
	},
	{
		key: 'siteLogo',
		title: '网站 Logo',
		hint: '建议尺寸 200×60 像素',
		placeholder: 'https://example.com/logo.png',
	},
	{
		key: 'siteDescription',
		title: '网站描述',
		hint: '用于搜索引擎优化',
		placeholder: '简要描述你的网站，不超过 200 字',
		maxlength: 200,
		count: true,
	},
	{
		key: 'favicon',
		title: '网站图标 Favicon',
		hint: '建议尺寸 32×32 或 64×64 像素',
		placeholder: 'https://example.com/favicon.ico',
	},
	{
		key: 'icp',
		title: 'ICP 备案号',
		hint: '中国大陆网站必填',
		placeholder: '例如：京 ICP 备 12345678 号',
	},
]

const defaultSettings: AllSettings = {
	site: { siteName: '', siteDescription: '', siteLogo: '', favicon: '', icp: '' },
	feature: {
		enableRegistration: true,
		enableComments: true,
		enableEmailVerify: false,
		enableCaptcha: true,
	},
	seo: { siteKeywords: '', siteAuthor: '', robotsTxt: '', enableSitemap: true },
}

const activeSection = ref<SettingsSection>('site')
const loading = ref(false)
const saving = ref(false)
const hasChanges = ref(false)
const siteNameInvalid = ref(false)
const originalValues = ref<AllSettings>(cloneSettings(defaultSettings))
const formModel = ref<AllSettings>(cloneSettings(defaultSettings))
let applying = false

watch(
	formModel,
	() => {
		if (!applying) hasChanges.value = true
	},
	{ deep: true },
)

const currentSection = computed(
	() => sections.find((item) => item.key === activeSection.value) ?? sections[0]!,
)

function cloneSettings(value: AllSettings): AllSettings {
	return JSON.parse(JSON.stringify(value)) as AllSettings
}

function toBoolean(value: unknown, fallback: boolean): boolean {
	if (typeof value === 'boolean') return value
	if (value === '1' || value === 'true') return true
	if (value === '0' || value === 'false') return false
	return fallback
}

function mergeSettings(data?: Partial<AllSettings>): AllSettings {
	const feature = { ...defaultSettings.feature, ...(data?.feature || {}) }
	return {
		site: { ...defaultSettings.site, ...(data?.site || {}) },
		feature: {
			enableRegistration: toBoolean(feature.enableRegistration, true),
			enableComments: toBoolean(feature.enableComments, true),
			enableEmailVerify: toBoolean(feature.enableEmailVerify, false),
			enableCaptcha: toBoolean(feature.enableCaptcha, true),
		},
		seo: {
			...defaultSettings.seo,
			...(data?.seo || {}),
			enableSitemap: toBoolean(data?.seo?.enableSitemap, true),
		},
	}
}

function applySettings(value: AllSettings) {
	const next = cloneSettings(value)
	applying = true
	formModel.value.site = next.site
	formModel.value.feature = next.feature
	formModel.value.seo = next.seo
	nextTick(() => {
		applying = false
	})
}

function detailValue(event: Event): string {
	return (event as CustomEvent<{ value?: string }>).detail?.value ?? ''
}

function setSite(key: keyof SiteSettings, event: Event) {
	formModel.value.site[key] = detailValue(event)
	if (key === 'siteName') siteNameInvalid.value = false
}

function setSeo(key: Exclude<keyof SeoSettings, 'enableSitemap'>, event: Event) {
	formModel.value.seo[key] = detailValue(event)
}

function setFeature(key: keyof FeatureSettings, event: Event) {
	const detail = (event as CustomEvent<{ checked?: boolean }>).detail
	formModel.value.feature[key] = Boolean(detail?.checked)
}

function setSitemap(event: Event) {
	const detail = (event as CustomEvent<{ checked?: boolean }>).detail
	formModel.value.seo.enableSitemap = Boolean(detail?.checked)
}

async function fetchSettings() {
	loading.value = true
	try {
		const data = await settingsApi.get()
		const merged = mergeSettings(data)
		originalValues.value = cloneSettings(merged)
		applySettings(merged)
		hasChanges.value = false
	} catch {
		message.warning('无法连接到服务器，使用本地默认配置')
		originalValues.value = cloneSettings(defaultSettings)
		applySettings(defaultSettings)
		hasChanges.value = false
	} finally {
		loading.value = false
	}
}

function handleSectionChange(event: Event) {
	const key = detailValue(event)
	if (!key) return
	activeSection.value = key as SettingsSection
}

function handleReset() {
	applySettings(originalValues.value)
	hasChanges.value = false
	message.info('已重置为上次保存的设置')
}

function handleResetToDefault() {
	modal.confirm({
		title: '重置为默认设置',
		content: '所有设置将恢复为系统默认值，保存后生效。确定继续吗？',
		okText: '重置',
		cancelText: '取消',
		onOk: () => {
			applySettings(defaultSettings)
			hasChanges.value = true
			message.info('已重置为默认设置')
		},
	})
}

async function handleSave() {
	if (!formModel.value.site.siteName.trim()) {
		siteNameInvalid.value = true
		activeSection.value = 'site'
		message.error('请输入网站名称')
		return
	}

	const values = cloneSettings(formModel.value)

	saving.value = true
	try {
		await settingsApi.update(values)
		message.success('设置保存成功')
		originalValues.value = cloneSettings(values)
		hasChanges.value = false
	} catch (error) {
		message.error(errorMessage(error, '设置保存失败'))
	} finally {
		saving.value = false
	}
}

onMounted(fetchSettings)
</script>

<template>
	<div class="page">
		<header class="page-head">
			<div>
				<h1 class="page-title">系统设置</h1>
				<p class="page-desc">站点信息、功能开关与 SEO 配置</p>
			</div>
			<div class="toolbar">
				<mao-badge v-if="hasChanges" tone="accent">未保存</mao-badge>
				<mao-button
					variant="bordered"
					:disabled="(!hasChanges || saving) || undefined"
					@click="handleReset"
				>
					<mao-icon name="rotate-ccw" :size="15" />
					重置
				</mao-button>
				<mao-button
					color="primary"
					:loading="saving || undefined"
					:disabled="(!hasChanges || saving) || undefined"
					@click="handleSave"
				>
					<mao-icon name="save" :size="15" />
					保存
				</mao-button>
			</div>
		</header>

		<mao-card padding="md">
			<div class="mt-card-body">
				<div class="toolbar settings-toolbar">
					<mao-segmented
						:value="activeSection"
						label="设置分组"
						@mt-change="handleSectionChange"
					>
						<mao-segment
							v-for="section in sections"
							:key="section.key"
							:value="section.key"
						>
							<mao-icon class="segment-icon" :name="section.icon" :size="15" />
							{{ section.title }}
						</mao-segment>
					</mao-segmented>
					<span class="tiny muted section-note">{{ currentSection.description }}</span>
				</div>

				<mao-skeleton v-if="loading" lines="6" animated />

				<template v-else>
					<table v-show="activeSection === 'site'" class="data-table settings-table">
						<thead>
							<tr>
								<th class="col-label">设置项</th>
								<th>内容</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="field in siteFields" :key="field.key">
								<th scope="row" class="row-label">
									<span class="label-text">{{ field.title }}</span>
									<span v-if="field.required" class="req" aria-hidden="true">*</span>
								</th>
								<td>
									<mao-text-field
										:aria-label="field.title"
										:value="formModel.site[field.key]"
										:placeholder="field.placeholder"
										:hint="field.hint"
										:maxlength="field.maxlength"
										:show-count="field.count || undefined"
										:required="field.required || undefined"
										:invalid="
											(field.key === 'siteName' && siteNameInvalid) || undefined
										"
										@mt-input="setSite(field.key, $event)"
									/>
								</td>
							</tr>
						</tbody>
					</table>

					<table
						v-show="activeSection === 'feature'"
						class="data-table settings-table is-switch"
					>
						<thead>
							<tr>
								<th class="col-label">功能</th>
								<th>说明</th>
								<th class="col-switch">状态</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="item in featureItems" :key="item.key">
								<th scope="row" class="row-label">
									<span class="label-text">{{ item.title }}</span>
								</th>
								<td class="row-desc">{{ item.description }}</td>
								<td class="col-switch">
									<mao-switch
										:checked="formModel.feature[item.key] || undefined"
										:aria-label="item.title"
										@mt-change="setFeature(item.key, $event)"
									/>
								</td>
							</tr>
						</tbody>
					</table>

					<table v-show="activeSection === 'seo'" class="data-table settings-table">
						<thead>
							<tr>
								<th class="col-label">设置项</th>
								<th>内容</th>
							</tr>
						</thead>
						<tbody>
							<tr>
								<th scope="row" class="row-label">
									<span class="label-text">网站关键词</span>
								</th>
								<td>
									<mao-text-field
										aria-label="网站关键词"
										:value="formModel.seo.siteKeywords"
										hint="多个关键词用逗号分隔"
										placeholder="博客, 内容管理, 写作"
										@mt-input="setSeo('siteKeywords', $event)"
									/>
								</td>
							</tr>
							<tr>
								<th scope="row" class="row-label">
									<span class="label-text">网站作者</span>
								</th>
								<td>
									<mao-text-field
										aria-label="网站作者"
										:value="formModel.seo.siteAuthor"
										placeholder="网站所有者或组织名称"
										@mt-input="setSeo('siteAuthor', $event)"
									/>
								</td>
							</tr>
							<tr>
								<th scope="row" class="row-label">
									<span class="label-text">Robots.txt</span>
								</th>
								<td>
									<mao-text-area
										class="mono"
										aria-label="Robots.txt"
										:value="formModel.seo.robotsTxt"
										hint="控制搜索引擎爬虫的访问规则"
										rows="6"
										placeholder="User-agent: *&#10;Allow: /&#10;Disallow: /admin/&#10;Sitemap: https://example.com/sitemap.xml"
										@mt-input="setSeo('robotsTxt', $event)"
									/>
								</td>
							</tr>
							<tr>
								<th scope="row" class="row-label">
									<span class="label-text">启用站点地图</span>
								</th>
								<td>
									<div class="switch-inline">
										<mao-switch
											:checked="formModel.seo.enableSitemap || undefined"
											aria-label="启用站点地图"
											@mt-change="setSitemap($event)"
										/>
										<span class="tiny muted">自动生成 sitemap.xml 供搜索引擎抓取</span>
									</div>
								</td>
							</tr>
						</tbody>
					</table>
				</template>
			</div>
		</mao-card>

		<mao-card id="danger-card" padding="md">
			<div class="mt-card-body row-between">
				<div class="row">
					<mao-icon name="triangle-alert" :size="17" class="danger-icon" />
					<div>
						<div class="strong">危险操作</div>
						<div class="tiny muted">将所有设置恢复为系统默认值</div>
					</div>
				</div>
				<mao-button color="danger" variant="bordered" size="sm" @click="handleResetToDefault">
					重置为默认
				</mao-button>
			</div>
		</mao-card>
	</div>
</template>

<style scoped>
.settings-toolbar {
	justify-content: space-between;
	margin-bottom: var(--mt-space-3);
}

.segment-icon {
	margin-right: 6px;
	vertical-align: -3px;
}

.section-note {
	min-width: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.settings-table .col-label {
	width: 176px;
}

.settings-table .row-label {
	padding: 21px 12px 12px;
	vertical-align: top;
	font-size: var(--mt-fs-sm);
	font-weight: 500;
	color: var(--mt-text);
	white-space: normal;
}

.settings-table tbody tr:last-child th {
	border-bottom: 0;
}

.settings-table tbody tr:hover th {
	background: var(--mt-surface-2);
}

.settings-table.is-switch .row-label {
	padding-top: 15px;
}

.label-text {
	display: inline-block;
	line-height: var(--mt-lh-tight);
}

.req {
	margin-left: 4px;
	color: var(--mt-danger);
}

.settings-table td {
	vertical-align: top;
	padding: 12px;
}

.settings-table td > mao-text-field,
.settings-table td > mao-text-area {
	max-width: 680px;
}

.settings-table .row-desc {
	vertical-align: middle;
	color: var(--mt-muted);
}

.col-switch {
	width: 1%;
	text-align: right;
	white-space: nowrap;
	vertical-align: middle;
}

.switch-inline {
	display: flex;
	align-items: center;
	gap: var(--mt-space-3);
	min-height: 42px;
}

.mono {
	font-family: var(--mt-mono);
}

.mono::part(textarea) {
	font-family: var(--mt-mono);
	font-size: var(--mt-fs-sm);
}

.danger-icon {
	color: var(--mt-danger);
}

#danger-card {
	border-color: color-mix(in srgb, var(--mt-danger) 30%, var(--mt-border));
	background: color-mix(in srgb, var(--mt-danger) 5%, var(--mt-surface));
}

@media (max-width: 768px) {
	.settings-toolbar {
		flex-direction: column;
		align-items: stretch;
	}

	.section-note {
		white-space: normal;
	}

	.settings-table,
	.settings-table tbody,
	.settings-table tr,
	.settings-table th,
	.settings-table td {
		display: block;
		width: auto;
	}

	.settings-table thead {
		display: none;
	}

	.settings-table tr {
		padding: var(--mt-space-4) 0;
	}

	.settings-table tr + tr {
		border-top: 1px solid var(--mt-border);
	}

	.settings-table th,
	.settings-table td {
		border: 0;
		padding: 0;
	}

	.settings-table .row-label {
		padding: 0 0 var(--mt-space-1);
	}

	.settings-table .row-desc {
		padding-bottom: var(--mt-space-2);
	}

	.settings-table .col-switch {
		text-align: left;
	}

	.settings-table td > mao-text-field,
	.settings-table td > mao-text-area {
		max-width: none;
	}

	.settings-table tbody tr:last-child td {
		border-bottom: 0;
	}
}
</style>
