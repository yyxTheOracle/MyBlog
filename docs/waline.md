# Waline 评论与阅读量

博客使用 Waline v3 客户端。服务独立部署在 Vercel，评论、用户和计数存储在
Neon PostgreSQL；重新发布博客不会清空这些数据。

## 服务入口

| 入口 | 用途 |
| --- | --- |
| [管理后台](https://victor-waline.vercel.app/ui) | 管理评论、用户及导入导出 |
| [Vercel 服务项目](https://vercel.com/yyxtheoracles-projects/victor-waline) | 部署、运行日志与环境变量 |
| [服务源码](https://github.com/yyxTheOracle/victor-waline) | 独立的 Waline 服务仓库 |
| `victor-waline-db` | 通过 Vercel Neon 集成创建的数据库 |

```mermaid
flowchart LR
    A[博客文章页] --> B[Waline / Vercel]
    C[管理员 /ui 后台] --> B
    B --> D[Neon PostgreSQL<br/>评论、用户、计数]
```

## 博客端配置

修改 [`themes/victor-preview/_config.yml`](../themes/victor-preview/_config.yml)
中现有的 `waline` 段，常用配置如下：

```yaml
waline:
  enable: true
  server_url: https://victor-waline.vercel.app
  login: enable
  lang: zh-CN
  dark: 'html[data-theme="dark"]'
  page_size: 10
  image_uploader: false
```

允许游客评论，昵称必填；评论区随网站切换浅色和深色。
单篇文章的 Front Matter 设置 `no_comments: true` 可关闭评论区。
当前实现中，这个设置和全局 `enable: false` 都会跳过 Waline 初始化，
同时停止由该客户端发起的阅读量统计。

修改模板后，可在仓库根目录运行当前主题的针对性检查：

```sh
node --test themes/victor-preview/test/waline.test.cjs
```

博客端修改按 [README](../README.md) 中的流程构建和发布。

## 评论归属与计数

新旧文章统一通过 Front Matter 的 `url_slug` 对外使用 `/post/<url_slug>/`，评论和计数按 `/post/<abbrlink>.html` 关联，不包含访问域名。新文章首次构建时由 `hexo-abbrlink` 生成编号，之后复用。
文章模板统一计算这一稳定标识，同时传给评论初始化和阅读量节点，因此迁移链接不需要改写数据库。
不要修改或删除已有文章的 `abbrlink`，否则会与原有数据分离。模板在缺少编号时会回退到当前文章路径，但正常发布流程会生成并校验编号，不依赖这个兜底。

`/post/<abbrlink>.html` 只是 Waline 的数据标识，不要求能通过 HTTP 打开。2026-11-06 迁移的 15 篇文章和以后新文章都不提供 hash 地址跳转；旧地址返回 404，不影响评论查询或阅读量累计。

当前计数开关由 [Waline 模板](../themes/victor-preview/layout/_partial/waline.ejs)
中的域名判断决定，只有 `www.victoryeah.com` 和 `victoryeah.com` 会累计阅读量；
配置文件里的 `pageview` 值并未用于这个判断。PV 表示访问次数，不是独立访客数。
本地预览不增加阅读量，但仍连接正式服务，提交评论会写入正式数据库。
双端发布生成的 ECS 测试副本会移除评论客户端和阅读计数脚本。

## 内地访问抽测

2026-12-25 北京时间，用[公开评论列表](https://victor-waline.vercel.app/api/comment?path=%2Fpost%2F2979ee1c.html&pageSize=10&page=1&lang=zh-CN&sortBy=insertedAt_desc)和文章实际引用的 `unpkg.com/@waline/client@v3/dist/` 资源做 GET 抽测。未请求计数接口或发送评论。

| 目标 | [IT 探测网](https://www.tance.cc/http)内地三网成功数 | 成功请求中位数 | 上海 ECS 成功数 | 成功请求中位数 |
| --- | ---: | ---: | ---: | ---: |
| 评论列表 API | 0/86 | 无 | 0/5 | 无 |
| waline.js | 86/86 | 2.34 秒 | 5/5 | 1.96 秒 |
| waline.css | 86/86 | 1.36 秒 | 5/5 | 0.81 秒 |

每个目标分别测电信 30、移动 28、联通 28 个点。上海 ECS 另测 5 轮 IPv4 独立请求，跟随资源跳转，连接限时 4 秒，总限时 9 秒。评论 API 均在连接阶段超时。同期上海访问 Vercel 正式文章 4/5 成功，成功请求中位数约 0.23 秒。样本反映当时的可达性，不能据此认定服务整体宕机或具体故障原因。

### 自定义域名对照

2026-12-25（北京时间），在 DNSPod 为 `waline-test.victoryeah.com` 新增 CNAME，绑定到原 Vercel 项目 `victor-waline`。两个入口共用同一部署和正式数据库。博客仍用 `victor-waline.vercel.app`，上海 ECS 仅发起测试请求。**复核时只读[测试评论列表](https://waline-test.victoryeah.com/api/comment?path=%2Fpost%2F2979ee1c.html&pageSize=10&page=1&lang=zh-CN&sortBy=insertedAt_desc)，发评论会写入正式库。**

| 相同评论列表请求 | 原入口成功数 | 测试入口成功数 | 测试入口成功请求中位耗时 |
| --- | ---: | ---: | ---: |
| 内地三网第一轮（00:58） | 0/86 | 82/86 | 5.29 秒 |
| 内地三网第二轮（01:00） | 0/86 | 83/86 | 1.06 秒 |
| 上海 ECS 连续 6 次 | 0/6 | 6/6 | 0.65 秒 |

两轮三网使用相同的 86 个点，按 HTTP 200 计成功。测试入口两轮都成功的有 81 个点，芜湖电信和太原移动两轮都失败。上海 ECS 另用 IPv4 直连，连接限时 5 秒、总限时 10 秒，检查证书、HTTP 200、JSON 的 `errno` 为 0 且 `data.data` 是数组。

本机以正式站为来源测试，两个入口都返回相同的空列表，跨域预检均返回 204。测试域名的登录页仍把 `window.serverURL` 指向原入口。自定义域名改善了这两轮的可达性，耗时波动仍大。未测试登录、评论写入和阅读计数，未切换正式入口。

**12 月 25 日复查**　02、04、06、08 点的四轮内地三网检查中，原入口 HTTP 200 为 1/344，测试入口为 338/344。测试入口成功请求中有 218 次耗时至少 5 秒。13:48 从本机只读复测，两个入口各 5/5 成功，首字节耗时中位数分别为 731 和 814 毫秒，首次请求均超过 6 秒。本机结果不能代替内地三网结果。

测试域名仍由同一 Vercel 项目提供服务，登录页仍指向原地址。先按相同时间对比慢请求与函数日志，区分建连、函数执行和数据库等待。再用隔离环境核对 `SERVER_URL`、登录回调、留言和计数。正式站保留原入口和已有文章标识。

### 上海 ECS 到 Neon 的连接延迟

2026-12-25 01:03–01:05（北京时间），确认两个评论域名指向同一份 Vercel 生产部署。Waline 函数（`iad1`）和 Neon（`us-east-1`）都在美国东部。以下请求均从上海 ECS 发出，单位为毫秒。

| 测试内容 | 成功次数 | 中位数 | P90 | 最慢 |
| --- | ---: | ---: | ---: | ---: |
| Neon 直连地址，新建加密连接 | 20/20 | 946 | 1,760 | 2,966 |
| Neon 连接池地址，新建加密连接 | 20/20 | 723 | 1,891 | 3,147 |
| 同期通过 Waline 自定义域名读取评论列表 | 10/10 | 627 | 719 | 821 |

数据库每次新建 IPv4 连接，从 DNS 解析计时到 [PostgreSQL SSL 协商](https://www.postgresql.org/docs/current/protocol-flow.html#PROTOCOL-FLOW-SSL)和 TLS 1.3 证书校验完成。未登录数据库或执行 SQL。第二轮单独计时的 13 次直连中，发送 SSLRequest 到收到回应的中位耗时为 223 毫秒。评论接口则计到完整响应接收结束，10 次都返回有效的空列表。两类测试覆盖的步骤不同，不能直接相减估算迁移收益。

**建议先保留一套 Vercel 服务和现有 Neon，优先验证自定义域名。** 上海另跑 Waline 可以复用连接，但每次需要等待数据库返回的查询仍要跨洋。当前部署符合 [Neon 就近部署建议](https://neon.com/docs/connect/connection-latency)。正式切换前，核对博客 `server_url` 和 [Waline 服务端 `SERVER_URL`](https://waline.js.org/reference/server/env.html)，保留文章 `walinePath`，分时段复测三网，并单独验证登录、评论与计数。

正式接入前需单独验证评论服务。当前浏览器直接请求独立域名，博客静态文件的加速无法覆盖它。不要缓存评论写入、登录或计数接口。

## 历史阅读量

2026-11-04 曾为当时已发布的 15 篇文章添加一次性人工初始基数，并保留原读数。
这些文章的显示值包含人工基数，不能视为真实历史访问量；之后新增文章没有这次基数。
逐篇调整记录和撤回方法保存在个人飞书维护文档中。

## 服务部署与备份

服务项目使用的站点环境变量如下，数据库连接凭据由 Neon 集成管理，不写入源码：

```text
SITE_NAME=Victor 的自留地
SITE_URL=https://www.victoryeah.com
SERVER_URL=https://victor-waline.vercel.app
```

博客与评论服务分开部署。修改服务环境变量后，需在 `victor-waline` 项目重新部署，
并检查 Production 部署为 `READY`；修改计数数据无需重新发布博客。

重要升级或迁移前，从管理后台“导入导出”页面导出备份。备份包含评论、计数和用户数据，
应私密保存。**导入不是增量合并，会替换导入范围内的评论和阅读量**，恢复前先备份现状。
管理员账号、密码和完整操作手册保存在个人文档中，不放进仓库。
