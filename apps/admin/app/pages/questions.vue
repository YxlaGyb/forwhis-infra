<script setup lang="ts">
import type { ActionItem, ResponsiveColumn } from '~/types/domain'
import type { QuestionType, TestQuestion, TestSet, TestStatus } from '~/types/admin'
import { TEST_CATEGORIES } from '~/utils/mockSeed'
import { formatTimestamp } from '~/utils/format'
import { questionTypeName, testStatusName, testStatusTone } from '~/utils/risk'

definePageMeta({ layout: 'admin' })

const { message, modal } = useNotify()
const { testSets, createTestSet, updateTestSet, toggleTestSet, removeTestSet, saveQuestion, removeQuestion } =
	useAdminMock()

const { searchText, filtered } = useSearchFilter<TestSet>(testSets, ['title', 'description', 'category'])

const statusFilter = ref<'all' | TestStatus>('all')

const filteredTests = computed(() =>
	filtered.value.filter((item) => statusFilter.value === 'all' || item.status === statusFilter.value),
)

const columns: ResponsiveColumn[] = [
	{ key: 'title', title: '测试名称', dataIndex: 'title', priority: 'low' },
	{ key: 'category', title: '分类', dataIndex: 'category', priority: 'high' },
	{ key: 'questionCount', title: '题目数', priority: 'high' },
	{ key: 'status', title: '状态', priority: 'high' },
	{ key: 'updatedAt', title: '更新时间', dataIndex: 'updatedAt', priority: 'medium' },
]

const statusOptions = [
	{ value: 'all', label: '全部' },
	{ value: 'published', label: '已发布' },
	{ value: 'draft', label: '草稿' },
	{ value: 'disabled', label: '已停用' },
]

const categoryOptions = JSON.stringify(TEST_CATEGORIES.map((item) => ({ value: item, label: item })))
const testStatusOptions = JSON.stringify([
	{ value: 'published', label: '已发布' },
	{ value: 'draft', label: '草稿' },
	{ value: 'disabled', label: '已停用' },
])
const typeOptions = JSON.stringify([
	{ value: 'single', label: '单选' },
	{ value: 'multiple', label: '多选' },
	{ value: 'scale', label: '量表评分' },
])

const testDialogOpen = ref(false)
const editingTestId = ref<string | null>(null)
const testForm = ref<{ title: string; category: string; description: string; status: TestStatus }>({
	title: '',
	category: TEST_CATEGORIES[0],
	description: '',
	status: 'draft',
})

const questionsOpen = ref(false)
const activeTestId = ref<string | null>(null)
const activeTest = computed(() => testSets.value.find((item) => item.id === activeTestId.value) ?? null)

const questionDialogOpen = ref(false)
const editingQuestionId = ref<string | null>(null)
const questionForm = ref<{ text: string; type: QuestionType; options: { label: string; score: number }[] }>({
	text: '',
	type: 'single',
	options: [
		{ label: '', score: 0 },
		{ label: '', score: 0 },
	],
})

const testDialogHeading = computed(() => (editingTestId.value ? '编辑测试' : '新建测试'))

function detailValue(event: Event): string {
	return (event as CustomEvent<{ value?: string }>).detail?.value ?? ''
}

function openCreateTest() {
	editingTestId.value = null
	testForm.value = { title: '', category: TEST_CATEGORIES[0], description: '', status: 'draft' }
	testDialogOpen.value = true
}

function openEditTest(record: TestSet) {
	editingTestId.value = record.id
	testForm.value = {
		title: record.title,
		category: record.category,
		description: record.description,
		status: record.status,
	}
	testDialogOpen.value = true
}

function saveTest() {
	const title = testForm.value.title.trim()
	if (!title) {
		message.warning('请输入测试名称')
		return
	}
	if (editingTestId.value) {
		updateTestSet(editingTestId.value, { ...testForm.value, title })
		message.success('测试已更新')
	} else {
		createTestSet({ ...testForm.value, title })
		message.success('测试已创建')
	}
	testDialogOpen.value = false
}

function confirmDeleteTest(record: TestSet) {
	void modal.confirm({
		title: '确定删除这个测试吗？',
		content: `「${record.title}」及其 ${record.questions.length} 道题目将一并删除`,
		okText: '删除',
		cancelText: '取消',
		okType: 'danger',
		onOk: () => {
			removeTestSet(record.id)
			message.success('测试已删除')
		},
	})
}

function openQuestions(record: TestSet) {
	activeTestId.value = record.id
	questionsOpen.value = true
}

function openCreateQuestion() {
	editingQuestionId.value = null
	questionForm.value = {
		text: '',
		type: 'single',
		options: [
			{ label: '', score: 0 },
			{ label: '', score: 0 },
		],
	}
	questionDialogOpen.value = true
}

function openEditQuestion(question: TestQuestion) {
	editingQuestionId.value = question.id
	questionForm.value = {
		text: question.text,
		type: question.type,
		options: question.options.map((item) => ({ ...item })),
	}
	questionDialogOpen.value = true
}

function addOption() {
	questionForm.value.options.push({ label: '', score: 0 })
}

function removeOption(index: number) {
	if (questionForm.value.options.length <= 2) {
		message.warning('至少保留两个选项')
		return
	}
	questionForm.value.options.splice(index, 1)
}

function saveQuestionForm() {
	if (!activeTest.value) return
	const text = questionForm.value.text.trim()
	if (!text) {
		message.warning('请输入题干')
		return
	}
	const options = questionForm.value.options
		.map((item) => ({ label: item.label.trim(), score: Number(item.score) || 0 }))
		.filter((item) => item.label)
	if (options.length < 2) {
		message.warning('至少填写两个选项')
		return
	}
	saveQuestion(activeTest.value.id, {
		id: editingQuestionId.value ?? undefined,
		text,
		type: questionForm.value.type,
		options,
	})
	message.success(editingQuestionId.value ? '题目已更新' : '题目已添加')
	questionDialogOpen.value = false
}

function confirmDeleteQuestion(question: TestQuestion) {
	if (!activeTest.value) return
	void modal.confirm({
		title: '删除这道题目？',
		content: question.text,
		okText: '删除',
		cancelText: '取消',
		okType: 'danger',
		onOk: () => {
			if (!activeTest.value) return
			removeQuestion(activeTest.value.id, question.id)
			message.success('题目已删除')
		},
	})
}

function setQuestionType(event: Event) {
	const value = detailValue(event)
	if (value === 'single' || value === 'multiple' || value === 'scale') {
		questionForm.value.type = value
	}
}

function getActions(record: TestSet): ActionItem[] {
	return [
		{ key: 'questions', text: '题目', icon: 'list-checks', onClick: () => openQuestions(record) },
		{ key: 'edit', text: '编辑', icon: 'pencil', onClick: () => openEditTest(record) },
		{
			key: 'toggle',
			text: record.status === 'disabled' ? '启用' : '停用',
			icon: record.status === 'disabled' ? 'play' : 'pause',
			onClick: () => {
				toggleTestSet(record.id)
				message.success(record.status === 'disabled' ? '已启用' : '已停用')
			},
		},
		{
			key: 'delete',
			text: '删除',
			icon: 'trash-2',
			danger: true,
			onClick: () => confirmDeleteTest(record),
		},
	]
}
</script>

<template>
	<div class="page">
		<header class="page-head">
			<div>
				<h1 class="page-title">测试题库</h1>
				<p class="page-desc">添加、编辑心理测试题，支持查看并维护每一道题目</p>
			</div>
			<mao-button color="primary" @click="openCreateTest">
				<mao-icon name="plus" :size="15" />
				新建测试
			</mao-button>
		</header>

		<mao-card padding="md">
			<div class="mt-card-body">
				<div class="toolbar filters">
					<mao-text-field
						:value="searchText"
						icon="search"
						clearable
						placeholder="搜索测试名称或分类"
						aria-label="搜索测试"
						@mt-input="searchText = detailValue($event)"
					/>
					<mao-segmented
						:value="statusFilter"
						label="题库状态"
						@mt-change="statusFilter = (detailValue($event) as 'all' | TestStatus) || 'all'"
					>
						<mao-segment v-for="option in statusOptions" :key="option.value" :value="option.value">
							{{ option.label }}
						</mao-segment>
					</mao-segmented>
				</div>

				<ResponsiveTable
					:columns="columns"
					:data-source="filteredTests"
					row-key="id"
					:actions="getActions"
					:card-title="(record: TestSet) => record.title"
					:card-subtitle="(record: TestSet) => record.category"
					empty-text="暂无测试"
					:pagination="{ showSizeChanger: true, showTotal: (total: number) => `共 ${total} 个测试` }"
				>
					<template #cell-title="{ record }">
						<span class="strong">{{ (record as TestSet).title }}</span>
					</template>
					<template #cell-questionCount="{ record }">
						<mao-badge tone="blue">{{ (record as TestSet).questions.length }} 题</mao-badge>
					</template>
					<template #cell-status="{ record }">
						<mao-badge :tone="testStatusTone((record as TestSet).status)">
							{{ testStatusName((record as TestSet).status) }}
						</mao-badge>
					</template>
					<template #cell-updatedAt="{ record }">
						{{ formatTimestamp((record as TestSet).updatedAt) }}
					</template>
				</ResponsiveTable>
			</div>
		</mao-card>

		<mao-dialog
			:open="testDialogOpen || undefined"
			:heading="testDialogHeading"
			size="md"
			closable
			@mt-close="testDialogOpen = false"
		>
			<div class="stack">
				<mao-text-field
					label="测试名称"
					required
					:value="testForm.title"
					placeholder="例如：焦虑自评量表（简版）"
					maxlength="40"
					show-count
					@mt-input="testForm.title = detailValue($event)"
				/>
				<mao-select
					label="分类"
					:options="categoryOptions"
					:value="testForm.category"
					@mt-change="testForm.category = detailValue($event)"
				/>
				<mao-select
					label="状态"
					:options="testStatusOptions"
					:value="testForm.status"
					@mt-change="testForm.status = detailValue($event) as TestStatus"
				/>
				<mao-text-area
					label="测试说明"
					:value="testForm.description"
					:rows="4"
					maxlength="200"
					show-count
					placeholder="这段说明会展示在测试开始前"
					@mt-input="testForm.description = detailValue($event)"
				/>
			</div>

			<mao-button slot="actions" variant="flat" @click="testDialogOpen = false">取消</mao-button>
			<mao-button slot="actions" color="primary" @click="saveTest">保存</mao-button>
		</mao-dialog>

		<mao-dialog
			:open="questionsOpen || undefined"
			:heading="activeTest ? `题目管理 · ${activeTest.title}` : '题目管理'"
			size="lg"
			closable
			@mt-close="questionsOpen = false"
		>
			<div v-if="activeTest" class="stack">
				<div class="row-between">
					<p class="page-desc">{{ activeTest.description || '暂无测试说明' }}</p>
					<mao-button size="sm" color="primary" @click="openCreateQuestion">
						<mao-icon name="plus" :size="14" />
						添加题目
					</mao-button>
				</div>

				<mao-empty
					v-if="!activeTest.questions.length"
					icon="list-checks"
					title="还没有题目"
					description="添加第一道题目后即可组成测试"
				/>

				<div v-else class="question-list">
					<div v-for="(question, index) in activeTest.questions" :key="question.id" class="question-item">
						<div class="question-head">
							<span class="question-index">{{ index + 1 }}</span>
							<mao-badge tone="blue">{{ questionTypeName(question.type) }}</mao-badge>
							<span class="question-actions">
								<mao-button size="sm" variant="flat" aria-label="编辑题目" @click="openEditQuestion(question)">
									<mao-icon name="pencil" :size="14" />
								</mao-button>
								<mao-button
									size="sm"
									variant="flat"
									color="danger"
									aria-label="删除题目"
									@click="confirmDeleteQuestion(question)"
								>
									<mao-icon name="trash-2" :size="14" />
								</mao-button>
							</span>
						</div>
						<p class="question-text">{{ question.text }}</p>
						<div class="option-list">
							<span v-for="option in question.options" :key="option.label" class="option-chip">
								{{ option.label }}
								<span class="option-score">{{ option.score }} 分</span>
							</span>
						</div>
					</div>
				</div>
			</div>

			<mao-button slot="actions" variant="flat" @click="questionsOpen = false">关闭</mao-button>
		</mao-dialog>

		<mao-dialog
			:open="questionDialogOpen || undefined"
			:heading="editingQuestionId ? '编辑题目' : '添加题目'"
			size="md"
			closable
			@mt-close="questionDialogOpen = false"
		>
			<div class="stack">
				<mao-text-area
					label="题干"
					required
					:value="questionForm.text"
					:rows="3"
					placeholder="请输入题目内容"
					@mt-input="questionForm.text = detailValue($event)"
				/>
				<mao-select
					label="题型"
					:options="typeOptions"
					:value="questionForm.type"
					@mt-change="setQuestionType"
				/>

				<div class="option-editor">
					<span class="option-editor-label">选项与分值</span>
					<div
						v-for="(option, index) in questionForm.options"
						:key="index"
						class="option-editor-row"
					>
						<mao-text-field
							:value="option.label"
							placeholder="选项文字"
							@mt-input="option.label = detailValue($event)"
						/>
						<mao-text-field
							class="score-field"
							type="number"
							:value="String(option.score)"
							placeholder="分值"
							@mt-input="option.score = Number(detailValue($event)) || 0"
						/>
						<mao-button size="sm" variant="flat" color="danger" aria-label="删除选项" @click="removeOption(index)">
							<mao-icon name="x" :size="14" />
						</mao-button>
					</div>
					<mao-button size="sm" variant="bordered" @click="addOption">
						<mao-icon name="plus" :size="14" />
						添加选项
					</mao-button>
				</div>
			</div>

			<mao-button slot="actions" variant="flat" @click="questionDialogOpen = false">取消</mao-button>
			<mao-button slot="actions" color="primary" @click="saveQuestionForm">保存</mao-button>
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

.question-list {
	display: flex;
	flex-direction: column;
	gap: var(--mt-space-3);
	max-height: 52vh;
	overflow: auto;
	padding-right: 4px;
}

.question-item {
	display: flex;
	flex-direction: column;
	gap: var(--mt-space-2);
	padding: var(--mt-space-3);
	border: 1px solid var(--mt-border);
	border-radius: var(--mt-radius);
	background: var(--mt-surface-2);
}

.question-head {
	display: flex;
	align-items: center;
	gap: var(--mt-space-2);
}

.question-index {
	display: inline-grid;
	place-items: center;
	width: 22px;
	height: 22px;
	border-radius: 50%;
	background: var(--mt-surface);
	font-size: var(--mt-fs-xs);
	color: var(--mt-muted);
}

.question-actions {
	display: flex;
	gap: 2px;
	margin-left: auto;
}

.question-text {
	margin: 0;
	font-weight: 500;
	color: var(--mt-text);
	line-height: 1.5;
}

.option-list {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.option-chip {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	padding: 3px 10px;
	border-radius: var(--mt-radius-pill);
	background: var(--mt-surface);
	border: 1px solid var(--mt-border);
	font-size: var(--mt-fs-xs);
	color: var(--mt-text);
}

.option-score {
	color: var(--mt-faint);
}

.option-editor {
	display: flex;
	flex-direction: column;
	gap: var(--mt-space-2);
}

.option-editor-label {
	font-size: var(--mt-fs-xs);
	color: var(--mt-muted);
}

.option-editor-row {
	display: flex;
	align-items: center;
	gap: var(--mt-space-2);
}

.option-editor-row :deep(mao-text-field) {
	flex: 1;
}

.option-editor-row :deep(.score-field) {
	width: 96px;
	flex: none;
}

@media (max-width: 480px) {
	.filters :deep(mao-text-field) {
		width: 100%;
	}

	.option-editor-row {
		flex-wrap: wrap;
	}
}
</style>
