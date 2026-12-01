# 数据模型与迁移

## 模型约定

- 模型放在 `internal/models/`, 一个文件一个领域
- 主键统一使用 int 自增, 字段名 `ID` 或业务前缀加 ID
- 显式实现 `TableName()`, 使用小写复数表名
- 时间字段沿用仓库习惯, 使用 int 存 Unix 秒, 字段名为 `Created` 与 `Modified`, 默认值为 0
- 状态字段使用 string, 在 models 包中定义常量, 例如 `draft`, `published`, `hidden`
- 查询条件需要的字段加索引, 在 `gorm` tag 中声明
- 不使用 GORM 关联与级联, 关联查询在 service 中显式完成, 参考 `contentService.go` 的批量查询

## 注册与迁移

新增模型后必须登记到 `internal/models/registry.go` 的 `All()`, 否则 `cmd/devdb` 不会建表

```powershell
cd apps/api
go run ./cmd/devdb
```

项目没有独立迁移文件, 表结构变更依靠 GORM AutoMigrate。AutoMigrate 只新增字段和索引, 不会删除字段或回滚类型变更, 涉及破坏性修改时要人工处理数据库

## 数据库与 Redis 访问

- PostgreSQL: `db.GetDB()` 返回 `*gorm.DB`, 连接断开时会自动重连
- Redis: 使用 `pkg/db` 暴露的 `Set`, `Get`, `Del`, `Exists`, `Incr`, `Expire`, `FormatKey` 等方法, 不要直接创建客户端

没有 Redis 时这些方法仍然可用, 数据保存在进程内, 进程重启后丢失
