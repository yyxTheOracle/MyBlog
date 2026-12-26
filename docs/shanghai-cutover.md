# 上海正式站分流及回退

**2026-12-25 15:45（北京时间）**　DNSPod 已为 `www.victoryeah.com` 新增境内 CNAME，指向 `www.victoryeah.com.a1.initxb.com.`，TTL 为 600 秒。默认线路保留 `cname.vercel-dns.com.`。下图按 DNS 匹配到的线路展示。

```mermaid
flowchart LR
  A["根域名仍经 Vercel 跳转"] -->|308 保留路径和参数| W["www.victoryeah.com"]
  W -->|境内线路| E["ESA"] --> S["上海 ECS 正式目录"]
  W -->|默认线路| V["Vercel 原站"]
  S --> C["原 Waline 入口"]
  V --> C
  T["test.victoryeah.com"] --> X["ESA → 上海 ECS 测试目录"]
```

只分流了 `www`。直接打开根域名仍需访问一次 Vercel。评论、阅读量和登录沿用[现有服务](waline.md)，不随静态页面加速。

## 12 月 25 日分流实测

### 17:28 至 17:35 首页缓存和双证书复测

**IT 探测网两轮共 172/172 成功，525 从 38 次降到 0 次，成功请求总耗时中位数从 3,298.5 ms 降到 144 ms。** 17:28 对同一 [www 首页](https://www.victoryeah.com/) 先做缓慢测试，再做普通测试。首轮最慢一次仍需 5,086 ms。以下仅统计首页 HTML，不含渲染和评论。

| 网络 | 缓慢测试成功 | 中位数 | 普通测试成功 | 中位数 |
| --- | ---: | ---: | ---: | ---: |
| 电信 | 30/30 | 195.5 ms | 30/30 | 100 ms |
| 联通 | 28/28 | 231 ms | 28/28 | 80.5 ms |
| 移动 | 28/28 | 178 ms | 28/28 | 124 ms |
| 内地合计 | 86/86 | 195 ms | 86/86 | 95.5 ms |

- **17CE 家宽**分配 86 个节点，返回的 77 个均为 HTTP 200，电信 26、联通 26、移动 25，中位数 413 ms。另 9 个未返回，结果未知。
- **Globalping** 内地 17/17 的证书、状态码和站名均通过。14 次命中 ESA 上海副本，西安电信、昆明移动、广州移动各有 1 次走 Vercel。17:32 独立查询 CNAME 时，16 次中有 13 次返回 ESA，上述三地各有 1 次返回 Vercel。同一城市可能收到不同结果，例如西安电信还有 1 次返回 ESA。海外 10 国 20/20 通过，均走 Vercel。
- **缓存**规则 `blog-www-home-300` 仅匹配 `https://www.victoryeah.com/` 的 GET 和 HEAD，边缘缓存 300 秒，浏览器仍按 `no-cache` 重新校验。`blog-www-home-auth-bypass` 优先执行。带查询参数的首页、版本文件和带 `Authorization` 的请求实测均为 `DYNAMIC`。17:28:09 首页 URL 刷新进度达到 100%，随后先 `MISS` 再 `HIT`，三网各抽查 1 次均为 `HIT`。
- **双证书**启用后，原先仅允许 RSA 时握手失败的 9 个 ESA 地址均已通过复测。家宽探针未给出原始握手详情，无法确认早先的失败都由证书类型引起。
- **缓存到期**后，本机定向复核同一首页。17:29:44 首次请求为 `MISS`，下一次为 `HIT`。17:34:46 返回 `REVALIDATED`，缓存年龄归零，下一秒再次 `HIT`。首页和抽查文章均与静态提交生成的上海副本逐字节一致，未发布新版本。

### 15:56 至 16:04 首测

**首测出现间歇性 525。** 15:45 增加境内记录，等原记录 600 秒 TTL 过后，使用各检测点自己的 DNS 访问 www 首页。下表耗时为各组成功样本合并后的中位数。各平台分别统计，同一检测点在不同轮次会重复出现。

| 网络 | IT 探测网 15:56 成功 | 16:00 成功 | 两轮 525 | 两轮成功耗时 | Globalping 成功 | 成功耗时 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 电信 | 20/30 | 25/30 | 15 | 3,096 ms | 15/15 | 220 ms |
| 联通 | 26/28 | 22/28 | 8 | 3,724.5 ms | 11/12 | 222 ms |
| 移动 | 22/28 | 19/28 | 15 | 3,104 ms | 25/25 | 289 ms |
| 内地合计 | 68/86 | 66/86 | 38 | 3,298.5 ms | 51/52 | 244 ms |
| 海外 10 国 | — | — | — | — | 40/40 | 265.5 ms |

- [IT 探测网](https://www.tance.cc/http)以 HTTP 200 为成功。普通和「缓慢测试」两轮分别有 18、20 次 525，只有 4 个检测点两轮都报错。第二轮各抽一条电信、联通、移动的 525，均为 `Server: ESA`、`Origin SSL Handshake Error`、`Proxy-Status: … error=tls_timeout`。按[阿里云说明](https://help.aliyun.com/zh/edge-security-acceleration/esa/user-guide/esa-525-due-to-cipher-suite-prompt)，这三条样本指向 ESA 与源站的 TLS 握手超时。38 次失败中有 37 次在 2 至 2.4 秒内返回。
- **重查上海 Nginx 日志**时按内部路径 `/index.html` 统计，两轮均在 3 秒内处理了 66 份首页响应，每份 33,020 字节。3 Mbps 公网出口在理想情况下约需 5.8 秒发完。多地同时回源可能导致出口短时排队，分钟级监控无法证实当时的秒级拥堵。
- [Globalping](https://globalping.io/) 检查 HTTP 200、证书有效、正文含站名，并按实际响应头区分服务。内地 15:56 两轮各 18/18，16:03 有 15 次成功、福州联通 1 次连接重置，上海和武汉移动 2 个探针离线，未发请求，分母不计。合计 49 次成功命中 ESA 上海副本，广州移动另有 2 次走 Vercel。前两轮各有 17/18 个 CNAME 查询返回 ESA。海外 15:56、16:04 各 20/20，均为 Vercel，覆盖日本、新加坡、韩国、美国、加拿大、英国、法国、德国、澳大利亚和巴西。
- [17CE](https://www.17ce.com/) 家庭宽带复测分配 86 个节点，界面显示返回 77 个，导出仅有 73 行可核验，其中 34 次返回 200，39 次报 TLS 校验或握手失败，未返回 HTTP 状态。机房组 7/8 返回 200，另 1 次解析失败。本机对家宽上报的 60 个不同地址逐一校验证书和版本，全部通过。不能据此排除家宽访问故障，也不能把无状态码的失败都算成 525。
- 本机 15:56 按三家公共 DNS 返回的地址分别复核。两条线路的版本文件、首页、文章、脚本、样式、搜索、图片、robots.txt、sitemap.xml 均与对应版本一致，三次根域名检查均由 Vercel 308 跳转并保留路径和参数。

## 已核对的状态

- 15:42 和 17:21 复核源码仓远端 `main` 为 `ef7f301`，本地另有未提交的修改。静态仓库远端 `main` 为 [48d5c53](https://github.com/yyxTheOracle/yyxTheOracle.github.io/commit/48d5c539714057ba6604f7a795c8e2bab1b7a7cb)。15:42 公开 `www`、Vercel 独立生产别名、上海正式目录、定向访问的 ESA 和 `test` 的版本文件均为 `c76840474e66aac6c6b42bf1b95f5f38`。测试站仍禁止收录。
- DNSPod 全量 XLS 快照保存在本机私有目录并附 SHA-256 清单。14:41:19 的 8 条记录另存了 ID。15:35:47 的快照仅多出 `_acme-challenge.www` 和 `origin-www` 两条验证 CNAME。15:51:37 再次导出，切换前的 10 条记录逐条一致，只多出 `www` 境内记录，共 9 条正常、2 条暂停。
- `@`、`www` 默认线路的 CNAME 均为 `cname.vercel-dns.com.`。同名的两条 GitHub Pages 记录已暂停，回退时勿开启。根域名跳转到 `www` 时保留路径及查询参数。Vercel 根域名、`www` 证书分别到 2027-02-21、02-28（UTC）。
- 上海 ECS 已在 `/srv/blog/www` 建立独立的正式发布目录，测试站仍使用 `/srv/blog/deploy`。原始暂存包保留在 `/srv/blog/stage-www-48d5c53/`。旧模板仅作历史记录，不得加载。现行配置参见 [Nginx 模板](blog-production.nginx.conf.example)。
- 在本机临时 Nginx 用 HTTP 验证 528 个文件、7 个预期 404、目录跳转和版本文件禁止缓存。56 个完整页面均有 ICP 链接，15 篇文章保留原有评论标识。上海副本移除了 Vercel 专属统计脚本。
- 扫描 2,073 处站内引用和 397 个锚点均无失效。另发现原站 `/music/` 的两个图片标签缺少 `alt`，本次未修改。
- Nginx 主配置备份后只增加了两处具名 include，`blog-www-acme.conf` 用于验证，`blog-www-site.conf` 提供上海正式副本。两者都已启用，配置检查和重载成功，未开放新端口。

## 证书和定向验收

- ESA 托管的 `www` 免费 RSA 和 ECC 边缘证书均正常，均于 2027-03-25 到期。保留 `_acme-challenge.www` 供自动续期。上海源站继续使用同日到期的 `origin-www` 证书，Certbot 的 webroot 为 `/var/www/blog-www-acme`。续期定时器已启用，重载钩子先检查 Nginx 配置。已通过 `certbot renew --dry-run --cert-name origin-www.victoryeah.com`，尚未经历到期自动换证。
- 两条独立 ESA 规则均使用 HTTPS 443 回源，按 `origin-www.victoryeah.com` 校验证书。`blog-www-https` 保持 Host 为 `www.victoryeah.com`。`blog-www-acme` 使用验证域名作为 Host，仅挑战文件返回 200 和 no-store，首页及版本文件返回 404。
- `blog-www-https-308` 只匹配 `www` 的 HTTP 请求。首页、带参数的文章和中文编码路径均保留原路径及参数跳转到 HTTPS。Vercel 的 `/.well-known/acme-challenge/` 和 `/.well-known/vercel/` 不跳转，无效测试文件均返回 404。未触发 Vercel 实际换证。
- 严格校验 TLS 后，上海源站直连和 ESA 各通过 9 项检查，包括首页、文章、CSS、JS、搜索索引、版本、两个 404 及目录跳转。版本不缓存，重复请求的脚本和样式由 ESA 重新校验。图片、robots.txt 和 sitemap.xml 与正式包一致。
- 最初定向访问 ESA 首页时，12 次中有 3 次额外加载 `rum_common.js`。按授权关闭整个 ESA 站点的「自适应性能优化」，同时影响测试站。两轮复测首页和文章各 39 次均一致。另核对全部 65 个 HTML 文件，均与上海正式包逐字节相同，未再发现该脚本。只比对页面内容，未调用 Waline。
- 从本机定向访问不同公共 DNS 返回的 5 个 ESA 地址，每个地址的 10 次 HTTPS 检查及 1 次 HTTP 308 检查均通过。定向测试单独统计。

| 历史暂存文件核验 | SHA-256 |
| --- | --- |
| 远端压缩包 | `ea1e0e2e042775dbd42df986e93b20faa0388566e0bd1683cab78695c879dc98` |
| 按相对路径排序，依次拼接 UTF-8 路径、零字节和文件 SHA-256 原始字节后计算 | `14d2483e5edd52c6711f216777d412d6881457c74b39ae7aeb15fa46ecd12671` |
| 未加载的 Nginx 模板 | `312d9048d3101fbd67a2a55e12f40be51fbe4c030bf2df40dd32f99a464414b0` |

## 只读复核与本地重建

在源码仓根目录运行。先核对 `.deploy_git` 为已发布的静态仓库，确认提交与当前 Vercel 部署一致。以下命令不会推送、连接 SSH 或启动发布。

```sh
git -C .deploy_git status --short --branch
git -C .deploy_git rev-parse HEAD
id="$(git -C .deploy_git show HEAD:blog-release.txt)"
BLOG_VERCEL_CHECK=alias node tools/deploy.cjs --verify-only "$id"
work="$(mktemp -d)" && node tools/ecs-production.cjs "$work/site"
```

[正式副本工具](../tools/ecs-production.cjs)按静态提交逐项核对，输出到全新目录。不要把禁用评论和收录的测试副本用于正式访问。再次发布后，暂存包会落后，需重新生成、核验并暂存。

## 正式目录发布和恢复

完整发布或 `--resume` 同步上海正式站后，[发布脚本](../tools/deploy.cjs)定向连接 ESA，保留 www 的域名与证书校验。用带版本参数的回源响应对比无参数的首页，若内容不同，按缓存剩余时间等待后重取一次。校验异常会在终端告警，不会重新推送。此步骤不调用 ESA 管理接口，只确认本次连接到的节点。需要立即清除各地的旧首页时，在「缓存 → 刷新缓存」按 URL 刷新 `https://www.victoryeah.com/`，确认任务完成再抽查。

独立配置存在时，`npm run deploy` 自动校验 Vercel 生产别名，并更新上海正式目录和测试目录。误连测试账号会在推送前停止。首次只安装已发布版本时，可在静态仓库干净、远端 main 与本地一致的条件下运行以下命令。它不会推送或改测试站。

```sh
id="$(git -C .deploy_git show HEAD:blog-release.txt)" && node tools/deploy.cjs --sync-www "$id"
ssh -T -F ~/.ssh/victor-blog-www.conf shanghai-blog-www status
```

- 只重试已暂存的正式包时，核对日志后运行 `node tools/deploy.cjs --resume-www <正式摘要> <版本号>`。两个恢复入口都先核对 Vercel 的独立生产地址。
- 回退前用 `status` 读取 `previous` 的目录名（64 位摘要）和 `previous_id`。两者对应同一目标且已确认回退时，用该账号执行 `activate <上一版摘要> <上一版版本号>`，再复查 `status` 和实际页面。仅改变上海正式目录。
- 本次演练将同一静态版本的两份等内容归档互换，随后恢复初始摘要。重复同步前后四项状态一致。尚未演练公开流量回退或跨版本发布。

## 分流复查

1. 按主机名、[线路](https://cloud.tencent.com/document/product/302/8643)、类型、目标、TTL 和启停状态复核 DNSPod 备份。境内记录使用 ESA 为 `www` 单独生成的值。保留原有默认记录。
2. 保留 Vercel 的域名绑定及[两个校验路径](https://vercel.com/docs/security/reverse-proxy)。保留用于 [ESA 托管 DCV](https://help.aliyun.com/zh/edge-security-acceleration/esa/user-guide/managed-dcv) 的 `_acme-challenge.www`，以及 Certbot 续期所需的 `origin-www` 独立验证入口。
3. 核对源站证书、默认站点、安全头及 MIME。ESA 的 www 回源 Host 保持 `www.victoryeah.com`，SNI 使用相应的源站证书名。保持证书校验开启，确保版本文件不缓存，并检查同名资源是否过期。
4. 保持公共 DNS 原样，使用本机定向解析分别访问源站和 ESA，保留 TLS 校验。比较版本、首页、文章、搜索、图片、备案链接、404、收录规则和页面内的评论配置。回退演练只使用同一已发布版本，复查 `test` 仍禁止收录。
5. 用内地电信、移动、联通和境外网络复查实际响应与解析结果，分别测试根域名跳转和直接打开 `www`。保留原 Vercel 服务和测试域名。

## 回退

如出现证书错误、持续 5xx、旧版资源混用、错误跳转或境外误分流，停发新版本。按备份确认记录 ID，仅停用本次新增的内地线路，保留原 Vercel 默认记录。等待解析缓存到期并跨网复查。此期间保留上海服务，必要时回退上海正式目录到已验证版本。不要动根域名、测试站或 Waline。
