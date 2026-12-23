<script setup lang="ts">
import { errorMessage } from '~/api/client'
import { usersApi } from '~/api'
import type { ActionItem, AdminUser, ResponsiveColumn } from '~/types/domain'
import type { UserRiskProfile } from '~/types/admin'
import { ROLE_OPTIONS, USER_LIMITS } from '~/utils/constants'
import { formatTimestamp } from '~/utils/format'
import { maskDevice, maskEmail, riskStatusName, riskStatusTone, stageName, stageTone } from '~/utils/risk'

definePageMeta({ layout: 'admin' })

interface FormHost extends HTMLElement {
	submit: () => void
	clearErrors: () => void
}

interface UserRow {
	user: AdminUser
	risk: UserRiskProfile
}

const { message, modal } = useNotify()
const { profiles, bans, profileFor, ensureProfiles, warnProfile, banProfile, unbanProfile, toggleDisabled } =
	useAdminMock()

const users = ref<AdminUser[]>([])
const loading = ref(false)
const dialogOpen = ref(false)
const saving = ref(false)
const editingUser = ref<AdminUser | null>(null)
const form = ref({ name: '', email: '', password: '', roles: 'user' })
const formEl = ref<FormHost | null>(null)
const scope = ref<'all' | 'abnormal'>('all')

const roleList = computed(() => splitRoles(form.value.roles))

function syncRoles(event: Event) {
	const detail = (event as CustomEvent<{ values?: string[] }>).detail
	form.value.roles = (detail?.values ?? []).join(',')
}

const { searchText, filtered } = useSearchFilter<AdminUser>(users, ['name', 'email'])

function hasBanHistory(risk: UserRiskProfile): boolean {
	return bans.value.some(
		(record) => record.value === risk.deviceId || record.value === risk.ip || record.value === risk.name,
	)
}

const rows = computed<UserRow[]>(() =>
	filtered.value
		.map((user) => ({ user, risk: profileFor(user.uid, user.name) }))
		.filter(
			(row) =>
				scope.value === 'all' ||
				row.risk.status !== 'normal' ||
				row.risk.warnings > 0 ||
				hasBanHistory(row.risk),
		),
)

const columns: ResponsiveColumn[] = [
	{ key: 'uid', title: 'UID', dataIndex: 'uid', priority: 'low' },
	{ key: 'name', title: '昵称', dataIndex: 'name', priority: 'low' },
	{ key: 'email', title: '邮箱', dataIndex: 'email', priority: 'low' },
	{ key: 'device', title: '设备指纹', priority: 'high' },
	{ key: 'credit', title: '信用分', priority: 'high' },
	{ key: 'warnings', title: '警告', priority: 'medium' },
	{ key: 'stage', title: '阶段', priority: 'medium' },
	{ key: 'status', title: '状态', priority: 'high' },
	{ key: 'createdAt', title: '创建时间', dataIndex: 'createdAt', priority: 'low' },
	{ key: 'lastLogin', title: '最后登录', dataIndex: 'lastLogin', priority: 'low' },
]

const RULES = {
	name: JSON.stringify([
		{ rule: 'required', message: '请输入用户昵称' },
		{ rule: 'maxLength', value: USER_LIMITS.nameMaxLength, message: `昵称最多 ${USER_LIMITS.nameMaxLength} 个字符` },
	]),
	email: JSON.stringify([
		{ rule: 'required', message: '请输入邮箱地址' },
		{ rule: 'email', message: '请输入有效的邮箱地址' },
	]),
	password: JSON.stringify([
		{ rule: 'required', message: '请输入密码' },
		{ rule: 'minLength', value: USER_LIMITS.passwordMinLength, message: `密码至少 ${USER_LIMITS.passwordMinLength} 个字符` },
		{ rule: 'maxLength', value: USER_LIMITS.passwordMaxLength, message: `密码最多 ${USER_LIMITS.passwordMaxLength} 个字符` },
		{ rule: 'pattern', value: USER_LIMITS.passwordPattern.source, message: '密码需包含字母和数字' },
	]),
	roles: JSON.stringify([{ rule: 'required', message: '请选择用户角色' }]),
}

function initial(name: string): string {
	return (name || '?').trim().slice(0, 1).toUpperCase()
}

const dialogHeading = computed(() => (editingUser.value ? '编辑用户' : '添加用户'))

async function fetchUsers() {
	loading.value = true
	try {
		users.value = (await usersApi.list()) || []
		ensureProfiles(users.value.map((user) => ({ uid: user.uid, name: user.name })))
	} catch (error) {
		users.value = profiles.value.map((item) => ({
			uid: item.uid,
			name: item.name,
			email: `user${item.uid}@linying.local`,
			roles: ['user'],
			createdAt: 0,
		}))
		message.warning(errorMessage(error, '用户接口不可用，已使用本地模拟用户'))
	} finally {
		loading.value = false
	}
}

function openCreate() {
	editingUser.value = null
	form.value = { name: '', email: '', password: '', roles: 'user' }
	dialogOpen.value = true
	nextTick(() => formEl.value?.clearErrors())
}

function openEdit(user: AdminUser) {
	editingUser.value = user
	form.value = {
		name: user.name,
		email: user.email,
		password: '',
		roles: (user.roles?.length ? user.roles : ['user']).join(','),
	}
	dialogOpen.value = true
	nextTick(() => formEl.value?.clearErrors())
}

function closeDialog() {
	dialogOpen.value = false
	editingUser.value = null
}

function splitRoles(value: string): string[] {
	return value
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean)
}

async function handleSubmit(event: Event) {
	const values = (event as CustomEvent<{ values?: Record<string, string> }>).detail?.values ?? {}
	const roles = splitRoles(values.roles ?? form.value.roles)
	saving.value = true
	try {
		const payload = {
			name: values.name ?? '',
			email: values.email ?? '',
			roles,
		}
		if (editingUser.value) {
			await usersApi.update(editingUser.value.uid, payload)
			message.success('用户更新成功')
		} else {
			await usersApi.create({ ...payload, password: values.password ?? '' })
			message.success('用户添加成功')
		}
		closeDialog()
		await fetchUsers()
	} catch (error) {
		message.error(errorMessage(error, editingUser.value ? '用户更新失败' : '用户添加失败'))
	} finally {
		saving.value = false
	}
}

async function handleDelete(uid: number) {
	try {
		await usersApi.remove(uid)
		users.value = users.value.filter((user) => user.uid !== uid)
		message.success('用户删除成功')
	} catch (error) {
		message.error(errorMessage(error, '用户删除失败'))
	}
}

function warnUser(row: UserRow) {
	void modal.confirm({
		title: `向「${row.user.name}」发送警告？`,
		content: `当前已累计 ${row.risk.warnings} 次警告，每 3 次自动升级封禁阶段。`,
		okText: '发送警告',
		cancelText: '取消',
		okType: 'danger',
		onOk: () => {
			const result = warnProfile(row.risk.uid, row.user.name, '人工判定违规')
			if (result.escalated) message.warning(`已进入${stageName(result.profile.stage)}封禁`)
			else message.success(`警告已发送（第 ${result.profile.warnings} 次）`)
		},
	})
}

function confirmBan(row: UserRow) {
	void modal.confirm({
		title: `封禁「${row.user.name}」？`,
		content: '将同时封禁该用户的设备指纹、IP 与账号，屏蔽发言权限。',
		okText: '封禁',
		cancelText: '取消',
		okType: 'danger',
		onOk: () => {
			banProfile(row.risk.uid, row.user.name, ['device', 'ip', 'account'], '人工判定违规', 'medium')
			message.success('封禁已生效')
		},
	})
}

function confirmUnban(row: UserRow) {
	void modal.confirm({
		title: `解除「${row.user.name}」的封禁？`,
		content: '解封后恢复发言权限，并重新进入观察期。',
		okText: '解封',
		cancelText: '取消',
		onOk: () => {
			unbanProfile(row.risk.uid, row.user.name)
			message.success('已解除封禁')
		},
	})
}

function toggleUserDisabled(row: UserRow) {
	toggleDisabled(row.risk.uid, row.user.name)
	message.success(row.risk.status === 'disabled' ? '账号已停用' : '账号已启用')
}

function getActions(row: UserRow): ActionItem[] {
	return [
		{ key: 'edit', text: '编辑', icon: 'pencil', onClick: () => openEdit(row.user) },
		{ key: 'warn', text: '警告', icon: 'badge-alert', onClick: () => warnUser(row) },
		row.risk.status === 'banned'
			? { key: 'unban', text: '解封', icon: 'unlock', onClick: () => confirmUnban(row) }
			: { key: 'ban', text: '封禁', icon: 'ban', danger: true, onClick: () => confirmBan(row) },
		{
			key: 'disabled',
			text: row.risk.status === 'disabled' ? '启用' : '停用',
			icon: 'power',
			onClick: () => toggleUserDisabled(row),
		},
		{
			key: 'delete',
			text: '删除',
			icon: 'trash-2',
			danger: true,
			onClick: () => {
				void modal.confirm({
					title: '确定删除这个用户吗？',
					content: '删除后无法恢复',
					okText: '确定',
					cancelText: '取消',
					okType: 'danger',
					onOk: () => handleDelete(row.user.uid),
				})
			},
		},
	]
}

onMounted(fetchUsers)
</script>

<template>
	<div class="page">
		<UserRoleTabs />

		<mao-card padding="md">
			<div class="mt-card-body">
				<div class="toolbar">
					<mao-text-field
						:value="searchText"
						icon="search"
						clearable
						placeholder="搜索用户昵称或邮箱"
						aria-label="搜索用户"
						class="toolbar-search"
						@mt-input="searchText = ($event as CustomEvent<{ value: string }>).detail.value"
					/>
					<mao-segmented
						:value="scope"
						label="用户范围"
						@mt-change="scope = (($event as CustomEvent<{ value?: string }>).detail?.value as 'all' | 'abnormal') || 'all'"
					>
						<mao-segment value="all">全部用户</mao-segment>
						<mao-segment value="abnormal">异常用户</mao-segment>
					</mao-segmented>
					<mao-button color="primary" icon="plus" @click="openCreate">添加用户</mao-button>
				</div>

				<ResponsiveTable
					:columns="columns"
					:data-source="rows"
					:row-key="(row) => row.user.uid"
					:loading="loading"
					:actions="getActions"
					:card-title="(row) => row.user.name"
					:card-subtitle="(row) => maskEmail(row.user.email)"
					:pagination="{ showSizeChanger: true, showTotal: (total) => `共 ${total} 条记录` }"
				>
					<template #card-title="{ record }">
						<span class="row">
							<mao-avatar :label="initial(record.user.name)" size="sm" />
							{{ record.user.name }}
						</span>
					</template>
					<template #cell-name="{ record }">
						<span class="row">
							<mao-avatar :label="initial(record.user.name)" size="sm" />
							<span>{{ record.user.name }}</span>
						</span>
					</template>
					<template #cell-email="{ record }">{{ maskEmail(record.user.email) }}</template>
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
					<template #cell-createdAt="{ record }">
						{{ formatTimestamp(record.user.createdAt) }}
					</template>
					<template #cell-lastLogin="{ record }">
						{{ record.user.lastLogin ? formatTimestamp(record.user.lastLogin) : '-' }}
					</template>
				</ResponsiveTable>
			</div>
		</mao-card>

		<mao-dialog
			:open="dialogOpen || undefined"
			:heading="dialogHeading"
			size="lg"
			closable
			@mt-close="closeDialog"
		>
			<mao-form ref="formEl" label="用户信息" @mt-submit="handleSubmit">
				<mao-form-item name="name" label="昵称" :rules="RULES.name">
					<mao-text-field name="name" :value="form.name" placeholder="请输入用户昵称" />
				</mao-form-item>

				<mao-form-item name="email" label="邮箱" :rules="RULES.email">
					<mao-text-field name="email" :value="form.email" placeholder="请输入邮箱地址" />
				</mao-form-item>

				<mao-form-item v-if="!editingUser" name="password" label="密码" :rules="RULES.password">
					<mao-text-field
						name="password"
						type="password"
						:value="form.password"
						placeholder="请输入密码（8-16位，包含字母和数字）"
					/>
				</mao-form-item>

				<mao-form-item name="roles" label="角色" hint="可多选，至少选择一个角色" :rules="RULES.roles">
					<mao-checkbox-group name="roles" :value="roleList" label="用户角色" @mt-change="syncRoles">
						<mao-checkbox v-for="option in ROLE_OPTIONS" :key="option.value" :value="option.value">
							{{ option.label }}
						</mao-checkbox>
					</mao-checkbox-group>
				</mao-form-item>
			</mao-form>

			<mao-button slot="actions" variant="flat" @click="closeDialog">取消</mao-button>
			<mao-button slot="actions" color="primary" :loading="saving || undefined" @click="formEl?.submit()">
				确定
			</mao-button>
		</mao-dialog>
	</div>
</template>

<style scoped>
.toolbar {
	margin-bottom: var(--mt-space-4);
}

.toolbar-search {
	width: 300px;
	max-width: 100%;
}

.tag-row {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.credit-cell {
	min-width: 120px;
}

.mono {
	font-family: var(--mt-mono);
}

@media (max-width: 768px) {
	.toolbar {
		flex-direction: column;
		align-items: stretch;
	}

	.toolbar-search {
		width: 100%;
	}
}
</style>
