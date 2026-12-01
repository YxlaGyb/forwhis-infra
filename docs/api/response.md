# 统一响应格式

```json
{
  "code": 200,
  "msg": "获取成功喵",
  "data": {}
}
```

| 字段 | 说明 |
|------|------|
| code | 业务状态码, 只有 200, 233, 500 三种 |
| msg | 面向用户的中文提示, 空字符串时不下发 |
| data | 业务数据, nil 时不下发 |

| code | 含义 | 使用方式 |
|------|------|----------|
| 200 | 成功 | `middleware.JSONSuccess(c, msg, data)` |
| 233 | 参数错误、业务失败、未登录、无权限 | `middleware.JSONError(c, msg, nil)` |
| 500 | 系统错误、数据库失败、panic | `middleware.JSONSystemError(c, msg, nil)` |

简单来说，233 是已知错误，500 是系统错误；

必须遵守的规则:

- 不要在 handler 中手写 `c.JSON(...)` 或自定义 code, 统一使用 middleware 的三个函数
- HTTP 状态码与业务 code 一致, 业务错误会真的返回 HTTP 233。前端只读取响应体的 code
- `msg` 直接展示给用户, 使用中文并保持现有语气, 提示以「喵」结尾！喵喵喵！
- 鉴权失败的 msg 必须包含「未登录」「登录已过期」「登录失效」「token」之一, 管理后台依赖这个规则跳转登录页, 见 `apps/admin/app/api/client.ts`
- panic 由 `RecoveryMiddleware` 兜底, 返回 500 与「服务器繁忙, 请稍后再试喵」
- 列表接口统一返回 `{"total": 0, "page": 1, "limit": 10, "items": []}`, 字段名固定为 total, page, limit, items
- 游标列表是例外, 参考 `internal/feed/types.go`, 返回 `{"mode": "...", "items": [], "next_cursor": "..."}`
- SSE 是例外, AI 聊天接口不套统一结构, 参考 `internal/handler/aichat.go`
