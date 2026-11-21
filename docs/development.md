# 本地开发

## 目录

- `api/`：Go + Gin API，当前包含 Account、Point、Domain 与 Content 模块。
- `app/`：Next.js 桌面端。

Point 的主要桌面端入口为 `/points`、`/points/[slug]`、`/settings/card` 和 `/admin/points`；Domain 的入口为 `/domains`；Content 使用 `/contents/new` 发布，并在 `/posts/[slug]` 查看和回复。后端契约以 `api/openapi.yaml` 为准。

## 基础服务

启动 API 需要 PostgreSQL。配置模板保留 Redis 字段，当前 API 尚未连接 Redis。可使用外部 Docker Compose 提供 PostgreSQL；`D:\Docker` 是共享目录，项目只读取其中的配置。

后端统一读取 YAML。首次使用时复制示例文件：

```powershell
Copy-Item api/config.example.yml api/config.yml
Copy-Item app/.env.local.example app/.env.local
```

编辑 `api/config.yml` 中的 `database.url`。需要邮件或管理员时，再填写 `smtp` 或 `admin`。同步检查 `app/.env.local` 的 `API_URL` 是否指向 `server.addr` 对应的 API 地址。实际配置留在本地，仓库使用示例模板。

API 和管理员命令默认读取当前 `api` 目录下的 `config.yml`。需要使用其他文件时，只设置一个路径变量即可：

```powershell
$env:HUANYU_CONFIG = 'D:\Config\huanyu.yml'
```

SMTP 的 `host` 留空或发送失败时，找回密码接口仍会返回统一结果，具体错误会写入 API 日志，避免泄露账号是否存在。要实际收到重置邮件，需要正确填写 `smtp` 配置。

## 初始化管理员

先在 `config.yml` 的 `admin` 节点填写管理员账号，然后直接执行：

```powershell
Set-Location api
go run ./cmd/admin bootstrap
```

命令会自动执行迁移，并且可以幂等重复运行。

## 只执行数据库迁移

API 启动时会自动迁移；如果只想更新数据库结构或注释而不启动服务，可以执行：

```powershell
Set-Location api
go run ./cmd/migrate
```

## 启动 API

```powershell
Set-Location api
go run ./cmd/api
```

示例配置的存活检查是 `http://localhost:8080/health/live`。使用 `/health/ready` 检查数据库连接。

### GoLand 直接启动

可以直接点击 `api/cmd/api/main.go` 中 `main` 函数旁的运行按钮。程序会依次在当前目录、`api/config.yml` 和 `../../config.yml` 查找配置，因此 GoLand 工作目录使用项目根目录、`api` 或 `api/cmd/api` 均可。

健康检查端口以 `config.yml` 中的 `server.addr` 为准；例如配置为 `:10210` 时，地址为 `http://localhost:10210/health/live`。

## 启动桌面端

```powershell
Set-Location app
pnpm install
pnpm dev
```

打开 `pnpm dev` 输出的地址，默认是 `http://localhost:3000`。若端口变更，同步调整 `api/config.yml` 的 `server.app_url`，使登录和发布请求的来源校验与实际前端地址一致。

## 验证

```powershell
Set-Location api
go test ./...
go vet ./...

Set-Location ../app
pnpm test --run
pnpm exec tsc --noEmit
pnpm lint
pnpm build
```

设置 `TEST_DATABASE_URL` 后，PostgreSQL 集成测试会运行；未设置时会明确跳过。

### 桌面端浏览器验收

社区、发布页布局和登录星图的 Chrome 回归使用模拟 API，可独立运行：

```powershell
Set-Location app
pnpm test:e2e e2e/community.spec.ts
```

账号与寰点的全链路测试会写入测试数据。准备独立测试数据库、API 和已初始化的测试管理员，然后运行：

```powershell
Set-Location app
$env:E2E_API_URL = 'http://127.0.0.1:18080'
$env:E2E_ADMIN_LOGIN = 'admin@example.com'
$env:E2E_ADMIN_PASSWORD = 'replace-with-a-strong-password'
pnpm test:e2e e2e/account.spec.ts
```

测试会在 `http://127.0.0.1:3100` 自动启动独立 Next.js 开发服务，并使用 1440 × 900 桌面视口。测试账号和邀请码仅用于当前测试数据库。
