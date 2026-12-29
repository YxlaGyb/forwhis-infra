<script setup lang="ts">
import type { ResponsiveColumn } from '~/types/domain'
import type { LogCategory } from '~/types/admin'
import { formatTimestamp } from '~/utils/format'
import { logCategoryName, logCategoryTone } from '~/utils/risk'

definePageMeta({ layout: 'admin' })

const { message, modal } = useNotify()
const { logs, addLog, clearLogs } = useAdminMock()

const category = ref<'all' | LogCategory>('all')
const { searchText, filtered } = useSearchFilter(logs, ['action', 'detail', 'operator'])

const categoryOptions = [
	{ value: 'all', label: '全部' },
	{ value: 'site', label: '网站更新' },
	{ value: 'article', label: '文章' },
	{ value: 'review', label: '审核' },
	{ value: 'ban', label: '封禁' },
	{ value: 'question', label: '题库' },
] as const

const rows = computed(() =>
	filtered.value.filter((item) => category.value === 'all' || item.category === category.value),
)

const columns: ResponsiveColumn[] = [
	{ key: 'createdAt', title: '时间', dataIndex: 'createdAt', priority: 'medium' },
	{ key: 'category', title: '分类', priority: 'high' },
	{ key: 'action', title: '动作', dataIndex: 'action', priority: 'high' },
	{ key: 'detail', title: '详情', dataIndex: 'detail', priority: 'low' },
	{ key: 'operator', title: '操作人', dataIndex: 'operator', priority: 'medium' },
]

const updateOpen = ref(false)
const updateForm = ref({ version: '', detail: '' })

function detailValue(event: Event): string {
	return (event as CustomEvent<{ value?: string }>).detail?.value ?? ''
}

function openUpdate() {
	updateForm.value = { version: 'v1.5.0', detail: '' }
	updateOpen.value = true
}

function saveUpdate() {
	const version = updateForm.value.version.trim()
	const detail = updateForm.value.detail.trim()
	if (!version || !detail) {
		message.warning('请填写版本号与更新内容')
		return
	}
	addLog('site', '网站更新', `${version}：${detail}`)
	message.success('网站更新已记录')
	updateOpen.value = false
}

function confirmClear() {
	void modal.confirm({
		title: '清空网站日志？',
		content: '所有日志记录将被删除，且无法恢复。',
		okText: '清空',
		cancelText: '取消',
		okType: 'danger',
		onOk: () => {
			clearLogs()
			message.success('日志已清空')
		},
	})
}
</script>

<template>
	<div class="page">
		<header class="page-head">
			<div>
				<h1 class="page-title">网站日志</h1>
				<p class="page-desc">网站更新、文章发布、审核与封禁、题库变更都会记录在这里</p>
			</div>
			<div class="toolbar">
				<mao-button variant="bordered" color="danger" @click="confirmClear">
					<mao-icon name="trash-2" :size="15" />
					清空日志
				</mao-button>
				<mao-button color="primary" @click="openUpdate">
					<mao-icon name="file-plus" :size="15" />
					记录网站更新
				</mao-button>
			</div>
		</header>

		<mao-card padding="md">
			<div class="mt-card-body">
				<div class="toolbar filters">
					<mao-text-field
						:value="searchText"
						icon="search"
						clearable
						placeholder="搜索动作、详情或操作人"
						aria-label="搜索日志"
						@mt-input="searchText = detailValue($event)"
					/>
					<mao-segmented :value="category" label="日志分类" @mt-change="category = (detailValue($event) as 'all' | LogCategory) || 'all'">
						<mao-segment v-for="item in categoryOptions" :key="item.value" :value="item.value">
							{{ item.label }}
						</mao-segment>
					</mao-segmented>
				</div>

				<ResponsiveTable
					:columns="columns"
					:data-source="rows"
					row-key="id"
					:card-title="(record) => record.action"
					:card-subtitle="(record) => logCategoryName(record.category)"
					empty-text="暂无日志"
					:pagination="{ showSizeChanger: true, showTotal: (total) => `共 ${total} 条日志` }"
				>
					<template #cell-createdAt="{ record }">{{ formatTimestamp(record.createdAt) }}</template>
					<template #cell-category="{ record }">
						<mao-badge :tone="logCategoryTone(record.category)">{{ logCategoryName(record.category) }}</mao-badge>
					</template>
					<template #cell-action="{ record }">
						<span class="strong">{{ record.action }}</span>
					</template>
					<template #cell-detail="{ record }">
						<span class="detail-text">{{ record.detail }}</span>
					</template>
					<template #cell-operator="{ record }">
						<mao-chip>{{ record.operator }}</mao-chip>
					</template>
				</ResponsiveTable>
			</div>
		</mao-card>

		<mao-dialog :open="updateOpen || undefined" heading="记录网站更新" size="sm" closable @mt-close="updateOpen = false">
			<div class="stack">
				<mao-text-field
					label="版本号"
					required
					:value="updateForm.version"
					placeholder="例如：v1.5.0"
					@mt-input="updateForm.version = detailValue($event)"
				/>
				<mao-text-area
					label="更新内容"
					:value="updateForm.detail"
					:rows="4"
					placeholder="本次更新包含哪些变化"
					@mt-input="updateForm.detail = detailValue($event)"
				/>
			</div>
			<mao-button slot="actions" variant="flat" @click="updateOpen = false">取消</mao-button>
			<mao-button slot="actions" color="primary" @click="saveUpdate">保存记录</mao-button>
		</mao-dialog>
	</div>
</template>

<style scoped>
.filters {
	margin-bottom: var(--mt-space-3);
}

.filters :deep(mao-text-field) {
	width: 280px;
	max-width: 100%;
}

.detail-text {
	display: inline-block;
	max-width: 420px;
	color: var(--mt-muted);
}

@media (max-width: 768px) {
	.filters :deep(mao-text-field) {
		width: 100%;
	}

	.detail-text {
		max-width: 100%;
	}

	.page-head .toolbar {
		width: 100%;
	}
}
</style>
