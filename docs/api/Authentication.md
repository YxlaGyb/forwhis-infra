# 认证与权限

## 认证

- 登录成功后通过 `utils.SetCookieToken` 写入 Cookie, 名称 `forestwhisper`, HttpOnly, Secure, SameSite=None。
- JWT 使用 HS256, 签名密钥由服务自动生成并存入 Redis, 每 7 天轮换一次, token 有效期 24 小时。
- `middleware.RequireAuth` 校验 Cookie 并加载当前用户到 `currentUser`, handler 中通过 `middleware.GetCurrentUserFromContext(c)` 获取。
- 所有鉴权失败都返回 code 233, 不使用 401 或 403。

## 权限

权限常量在 `pkg/constants/rbac.go`

新增权限需要同时改三处:

1. `Permission` 常量组添加名称, 格式为 `资源:动作`
2. `AllPermissions` 添加定义, 指定名称、描述、分类
3. `RolePermissions` 把权限分配给角色。当前角色为 superadmin, admin, editor, user, visitor

常用中间件:

```go
middleware.RequireAuth(handler.Fn)
middleware.RequirePerm(constants.PermPostRead)(handler.Fn)
middleware.RequireRole(constants.RoleAdmin)(handler.Fn)
```

后台管理接口优先使用 `RequirePerm`, 前台需要登录的接口使用 `RequireAuth`
