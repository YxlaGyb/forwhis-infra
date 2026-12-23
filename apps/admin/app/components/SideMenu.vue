<script setup lang="ts">
const props = defineProps<{ compact?: boolean }>()
const emit = defineEmits<{ select: [key: string] }>()

const route = useRoute()

const items = [
	{ value: '/', icon: 'layout-dashboard', label: '仪表盘' },
	{ value: '/users', icon: 'users', label: '用户管理' },
	{ value: '/articles', icon: 'file-text', label: '文章管理' },
	{ value: '/questions', icon: 'clipboard-list', label: '测试题库' },
	{ value: '/categories', icon: 'folder-tree', label: '分类管理' },
	{ value: '/comments', icon: 'message-square', label: '评论管理' },
	{ value: '/reviews', icon: 'shield-check', label: '审核系统' },
	{ value: '/logs', icon: 'scroll-text', label: '网站日志' },
	{ value: '/settings', icon: 'settings-2', label: '系统设置' },
]

function handleChange(event: Event) {
	const value = (event as CustomEvent<{ value?: string }>).detail?.value
	if (value) emit('select', value)
}
</script>

<template>
	<nav class="nav" :class="{ 'is-compact': props.compact }">
		<mao-menu :value="route.path" orientation="vertical" label="主导航" @mt-change="handleChange">
			<mao-menu-item
				v-for="(item, index) in items"
				:key="item.value"
				:value="item.value"
				:icon="item.icon"
				:title="props.compact ? item.label : undefined"
				:style="{ animationDelay: `${index * 24}ms` }"
			>
				<mao-icon class="mt-menu-icon" :name="item.icon" :size="17" />
				<span class="nav-label">{{ item.label }}</span>
			</mao-menu-item>
		</mao-menu>
	</nav>
</template>

<style scoped>
.nav {
	padding: 12px 8px;
}

.nav mao-menu-item {
	position: relative;
	animation: admin-rise var(--mt-dur) var(--mt-ease) backwards;
}

.nav mao-menu-item::before {
	content: '';
	position: absolute;
	left: 0;
	top: 50%;
	width: 3px;
	height: 18px;
	border-radius: var(--mt-radius-pill);
	background: var(--mt-accent);
	opacity: 0;
	transform: translateY(-50%) scaleY(0);
	transition:
		transform var(--mt-dur-fast) var(--mt-ease),
		opacity var(--mt-dur-fast) var(--mt-ease);
}

.nav mao-menu-item.is-on::before {
	opacity: 1;
	transform: translateY(-50%) scaleY(1);
}

.nav .mt-menu-icon {
	transition:
		color var(--mt-dur-fast) var(--mt-ease),
		transform var(--mt-dur-fast) var(--mt-ease);
}

.nav mao-menu-item:hover .mt-menu-icon {
	color: var(--mt-accent);
	transform: translateX(1px) scale(1.08);
}

.nav mao-menu-item.is-on .mt-menu-icon {
	color: var(--mt-accent);
}

.nav-label {
	transition: color var(--mt-dur-fast) var(--mt-ease);
}

.nav.is-compact {
	padding: 12px 6px;
}

.nav.is-compact .nav-label {
	display: none;
}

.nav.is-compact mao-menu-item {
	justify-content: center;
	padding: 9px 0;
}

.nav.is-compact mao-menu-item:hover .mt-menu-icon {
	transform: scale(1.08);
}
</style>
