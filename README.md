# 林影心语

## 项目简介

- [林影心语](https://github.com/cxy-Jack/forestwhisper)
- [林影心语 API (本项目)](https://github.com/YxlaGyb/forwhis-infra)

## 技术栈

| 层 | 技术 |
|----|------|
| 前端 | Nuxt 4 + Vue 3 |
| 后端 API | Go 1.26 + Fiber v3 |
| 数据库 | GORM + PostgreSQL |
| 缓存与会话 | Redis |
| 身份验证 | JWT, 通过 HttpOnly Cookie 传递 |

## 快速开始

前置 PostgreSQL 17，Redis 可选

```bash
pnpm install
cd apps/api
go run ./cmd/devdb  # 初始化表结构
pnpm dev
```

pnpm dev 用 air 从源码热重载全部 Go 服务

## 脚本命令

| 命令 | 说明 |
|------|------|
| `pnpm dev` | 并行启动 API 与管理后台 |
| `pnpm dev:api` | 只启动 API |
| `pnpm dev:admin` | 只启动管理后台 |
| `pnpm dev:db` | 建表工具，从根目录读取 `config.toml` |
| `pnpm build` | 构建 API 与管理后台 |
| `pnpm format` | 格式化 Go 与前端代码 |
| `pnpm lint` | 管理后台 ESLint 检查 |
| `pnpm typecheck` | 管理后台类型检查 |
| `pnpm vet` | Go 静态检查 |
| `pnpm test:api` | 运行 Go 测试 |
