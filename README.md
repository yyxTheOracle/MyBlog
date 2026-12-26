# Victor 的自留地

[www.victoryeah.com](https://www.victoryeah.com/) 的源码仓库，记录前后端开发、AI Coding、踩坑复盘与生活随笔。

基于 **Hexo 6**，当前主题为 [`victor-preview`](themes/victor-preview/)。支持深浅配色、全文与章节搜索、年份归档、分类标签、代码复制与折叠、图片图组与全篇大图浏览、Mermaid 图表和 Waline 评论。

日常发文看[验证与发布](#验证与发布)。备案和国内加速看[当前进度](#上海备案与-ecs-接入)及[待办清单](#待办清单)。

## 本地开发

安装 Node.js **20.9 或更新版本**和 npm 后（当前在 Node.js 22 验证）：

```sh
git clone https://github.com/yyxTheOracle/MyBlog.git
cd MyBlog
npm ci
npm run server
```

打开 <http://localhost:4000/>。文章位于 `source/_posts/`，页面和样式位于 `themes/victor-preview/`。

本地预览不增加正式阅读量，但提交评论仍会写入正式评论服务。
新增图片尚未准备时，预览会提示缺项；运行 `npm run images:prepare` 后重启预览即可使用适配资源。

## 写文章

```sh
npx hexo new "event-loop-part-2"
```

文件名自动带上日期，`url_slug` 初始化为 `event-loop-part-2`。编辑 Front Matter 中的标题、日期、分类和标签，再编写正文；首次构建会自动生成 `abbrlink`，不要复制其他文章的编号。

已发布文章保持 `date`、`url_slug` 和 `abbrlink` 不变；公开链接为 `/post/<url_slug>/`，新旧文章的评论和阅读量都按 `/post/<abbrlink>.html` 标识关联。这个标识不要求有对应网页；旧 hash 地址不保留跳转。
图片、视频和附件保留原件备份。完整规则见 [写作与资源管理](docs/writing.md)。
新增配图见 [文章配图 SOP](docs/images.md#文章配图-sop)，包含 ImgURL 上传、原件备份、Markdown 排版和发布验收。

## 验证与发布

源码和静态产物分开保存。只推送 MyBlog 源码不会更新网站。这台 Mac 运行一次 `npm run deploy` 会更新 Vercel、上海正式目录和上海测试站。发布不会改 DNS。在新机器上，缺少 `~/.ssh/victor-blog-www.conf` 时只更新 Vercel 和测试站，迁移前请先核对两份 SSH 配置。

```mermaid
flowchart LR
    A["npm run deploy"] --> B["清理、构建、检查图片"]
    B --> C["预检上海正式账号，暂存测试副本"]
    C --> D["Hexo 推送静态仓库 main"]
    D --> E["从已推送的静态提交生成并暂存上海正式包"]
    E --> F["从 Vercel 独立地址确认版本"]
    F --> G["切换上海正式目录，核对摘要与版本"]
    G --> H["切换测试目录，通过 ESA 核对 test"]
    H --> I["比对 ESA 缓存首页和上海源站，命中旧版时等到期后重取"]
```

在仓库根目录先构建、再校验：首次构建会为新文章写入 `abbrlink`，检查该字段并随文章一并提交；随后测试检查链接名和评论标识是否有效、是否重复。

```sh
npm run clean
npm run build
node --test themes/victor-preview/test/*.test.*
```

`build` 会自动读取新图片、生成适配版并检查说明；缓存完整时不会重复请求图床。缺少替代文字、资源读取失败或图组不合规会阻止构建。只想离线检查已准备资源时，运行 `npm run images:check`。

修改发布流程时，在仓库根目录运行部署脚本和接收器的本地测试。

```sh
node --test tests/*.test.cjs
python3 -B tests/ecs-receive.test.py
```

检查本地页面与 Git 差异后，按文件名提交并推送源码。只同步源码或文档时，到这里就完成了。

```sh
git status
git add <本次修改的文件>
git commit -m "<commit message>"
git push origin main
```

需要更新线上内容时，单独执行发布命令。

```sh
npm run deploy
```

请使用 npm 入口。直接运行 `hexo deploy` 会跳过图片检查和 ECS 同步。新增的 `source/assets/article-images/` 和 `themes/victor-preview/image-assets.json` 要随源码一起提交。发布读取本机工作区，先检查是否包含其他线程尚未验收的改动。

- **只做演练**可运行 `npm run deploy -- --dry-run`，会重新构建和打包，不连接发布目标。
- **正式发布**沿用 [Hexo 配置](_config.yml) 的 `yyxTheOracle.github.io` 静态仓库。插件会强推，脚本会先核对 `.deploy_git` 的分支、工作区和远端历史。不要并行发布或手工改动静态仓库。
- **核对结果**时，脚本读取 Vercel 独立生产地址和 `test` 的 `/blog-release.txt`，并用受限账号核对上海正式目录的活动版本和归档摘要。启用上海正式目录后，完整发布还会用 curl 对比 ESA 首页与上海源站内容。若命中旧版，脚本等本节点的缓存到期后再取一次，最多等待约 5 分钟。
- **急需立即刷新时**，在 ESA 的「缓存 → 刷新缓存」中选择 URL，只填 `https://www.victoryeah.com/`。脚本未持有云端刷新权限，各节点通常在 300 秒缓存到期后的首次访问更新。[刷新说明](https://help.aliyun.com/zh/edge-security-acceleration/esa/user-guide/refresh-cache/)
- **中断恢复**时，测试包暂存失败会阻止推送。推送成功但后续失败时，先在 [Vercel](https://vercel.com/yyxtheoracles-projects/yyx-the-oracle-github-io-g1lc) 核对部署，再运行日志中同一次发布的 `node tools/deploy.cjs --resume <测试摘要> <版本号> [正式摘要]`。恢复操作不会重复推送。两端独立生效，没有跨平台自动回滚。

## 上海备案与 ECS 接入

**2026-12-26 14:13（北京时间）复核**　[正式站](https://www.victoryeah.com/)的 Vercel 和上海 ECS 两条线路、[上海测试站](https://test.victoryeah.com/)均返回静态提交 [`48d5c53`](https://github.com/yyxTheOracle/yyxTheOracle.github.io/commit/48d5c539714057ba6604f7a795c8e2bab1b7a7cb) 的版本号 `c76840474e66aac6c6b42bf1b95f5f38`。首页已显示 ICP 备案号。公安网站备案已提交，[上次核实的状态](#备案进度)为「待审核」。

**访问线路**　12 月 25 日 15:45 起，DNSPod 将 `www` 境内线路指向 ESA → 上海 ECS，默认线路保留 Vercel。根域名由 Vercel 以 308 跳转到 `www`。Waline 继续使用原入口。

**12 月 25 日 17:28–17:35 复测**　`www` 启用 5 分钟首页缓存和 RSA、ECC 双证书后，国内三网两轮首页 HTML 请求 172/172 成功，525 从 38 次降至 0 次，成功请求中位耗时从 3,298.5 ms 降至 144 ms。家宽返回的 77 条全部成功，另 9 个节点未返回。Globalping 内地 17 次均成功，其中 3 次走 Vercel。海外 10 国 20 次均走 Vercel。详见[分流实测与回退](docs/shanghai-cutover.md)。

### 12 月 25 日发布记录

- **首次双端发布**　11:49 静态仓库 `main` 从 `5c88be1` 更新到 `48d5c53`。Vercel 部署状态为 `READY`，上海测试站同步完成。上海正式站随后沿用同一静态提交。
- **上线复查**　测试站首页和 `/js/home.js` 一度命中旧缓存。按 URL 刷新测试站首页及 7 个脚本和样式后，正式站 77 项、测试站 78 项检查全部通过。正式站 15 篇文章沿用原 Waline 地址和评论标识，测试站未加载评论并保留禁止收录设置。
- **分流准备**　已演练上海正式目录发布、回退和重复同步。ESA 与源站证书均已签发，源站续期模拟通过。已为 `www` 补齐 HTTP 308 跳转，关闭 ESA 全站自适应性能优化后，定向访问的 65 个 HTML 文件与上海正式包逐字节一致。详见[上海正式站分流及回退](docs/shanghai-cutover.md)。

### 12 月 25 日发布前的检查

- **本地验收**　01:20 快照包含 `fcc2c20` 和当时工作区的未提交改动。176 项测试全部通过，15 篇文章均可检索，2,073 处站内引用和 397 处锚点未发现失效。56 个非跳转完整页面均有 ICP 备案号和工信部链接。四轮本机检查中，正式首页 20 次均未检出备案号，测试首页 20 次均已检出。
- **发布演练**　在断网副本中完成构建、打包、本地接收、模拟超时恢复及版本回退。线上未执行回退。

**内地三网四轮均已完成。** [IT 探测网](https://www.tance.cc/http)在 02、04、06、08 点每轮每个入口测 86 次，电信 30、联通 28、移动 28，均有结果。按 HTTP 200 计成功，耗时只统计成功请求，单位为毫秒。首页仅测 HTML，评论仅测同一篇文章的公开列表。

| 入口 | 四轮成功数（每轮 86 次） | 合计成功率 | 平均 | 中位 | P90 |
| --- | --- | ---: | ---: | ---: | ---: |
| 博客正式站 · Vercel | 85 / 85 / 62 / 77 | 309/344（89.8%） | 992.5 | 426 | 1,379 |
| 博客测试站 · ESA → 上海 ECS | 86 / 86 / 86 / 86 | 344/344（100%） | 290.9 | 269.5 | 472 |
| Waline 原入口 | 0 / 0 / 1 / 0 | 1/344（0.3%） | 1,159 | 1,159 | 1,159 |
| Waline 测试域名 | 83 / 85 / 85 / 85 | 338/344（98.3%） | 4,542.2 | 5,194 | 5,525 |

ESA 测试首页的中位耗时缩短约 37%，P90 缩短约 66%。Waline 原入口仅成功 1 次，无法可靠比较耗时。测试域名有 218 次成功请求耗时至少 5 秒，登录页仍指向旧入口。**本机**四个入口各 20/20 成功，另作对照。下方的上海 ECS 直连结果及凌晨基线均未计入四轮统计。

### 待办清单

- [x] **提交公安网站备案**。已在[我的申请](https://beian.mps.gov.cn/web/business/businessHome/apply)核对「新办网站」记录。
- [ ] **跟进审核结果**。如被退回，按平台意见核对实际接入和交互服务信息，再补正原申请。
- [ ] **安全评估（暂缓）**。尚未发起。
- [x] **本地验收博客改动**。Chrome 已抽查首页、搜索、归档、文章目录及前进后退、大图、404、模拟窄屏和深浅色 C 版 ICP 页脚。
- [ ] **真机复核**。检查手机上目录返回位置、键盘输入和大图操作。后续如有代码变更，按新版本重新验收。
- [x] **完成四轮只读抽测**。已分别核对本机和内地三网的首页、评论列表，未测试登录和写入。
- [ ] **验证 Waline 自定义域名**。排查约 5 秒的响应延迟和登录页回指旧入口的问题，核对客户端 `server_url` 和服务端 `SERVER_URL`，保留文章 `walinePath`。测试入口共用正式库，建议另用隔离环境验收登录、评论写入与计数。
- [x] **验证首次双端发布**。已执行 `npm run deploy` 并核对两站版本、页脚和实际资源。
- [x] **验证上海正式发布和回退**。使用已发布的 `48d5c53`，通过独立 Vercel 地址验证版本。回退演练使用两份内容相同、摘要不同的归档。
- [x] **备份 DNSPod**。核对 8 条、10 条和 11 条记录的本机快照。先增加两条证书相关记录，正式切换时只新增一条 `www` 境内 CNAME。
- [x] **验证分流环境**。源站与 ESA 各 9 项检查通过。另定向抽查 5 个 ESA 地址，版本、页面和跳转均符合预期。
- [x] **切换 `www` 境内线路并跨网复测**。默认线路、根域名及原有全部记录保持不变。详见[实测与回退](docs/shanghai-cutover.md)。
- [x] **复测境内访问**。启用首页缓存和双证书，保留源站证书校验。三网复测未再出现 525，家宽返回样本中未再出现 TLS 失败。
- [ ] **公安审核通过后**，在页脚添加平台提供的公安备案号、图标和查询链接，发布后复核。

### 备案进度

公安备案状态以上次查看[我的申请](https://beian.mps.gov.cn/web/business/businessHome/apply)时的记录为准。网站获批后，从「我的网站」获取正式备案号、图标和查询链接，再与 ICP 备案号一起展示。

| 事项 | 已核实的进度 |
| --- | --- |
| ICP 备案 | [阿里云备案订单](https://beian.aliyun.com/pcContainer/myorder)显示 12 月 12 日 22:51 提交，12 月 15 日初审及短信核验通过，**12 月 24 日 08:44 管局审核通过**。网站备案号为 `沪ICP备2026072427号-1`。 |
| 博客页脚 | 两站各 56 个非跳转完整页面均已显示[沪ICP备2026072427号-1](https://beian.miit.gov.cn/)，链接指向工信部。 |
| 公安备案 · 个人主体 | 数据码已绑定，12 月 24 日已提交「新增主体」。 |
| 公安备案 · 网站 | **12 月 25 日 17:51:06 已提交「新办网站」**，当时平台显示「待审核」。尚未核实后续审核结果。 |

### 正式站与测试站

| 入口 | 当前状态 |
| --- | --- |
| [正式站](https://www.victoryeah.com/) | [DNSPod](https://console.dnspod.cn/dns/list) 中 `www` 的境内线路指向 ESA，`www` 默认线路和 `@` 保留 Vercel。双端发布不会改动 DNS。 |
| [测试站](https://test.victoryeah.com/) | `test` 使用 [ESA](https://esa.console.aliyun.com/) 全球加速（含中国内地），通过 HTTPS 回源上海 ECS，已启用源站证书校验。原 Pages 项目 `victoryeah-blog-test` 保留，已解除测试域名绑定。 |
| [上海 ECS](https://ecs.console.aliyun.com/) | 正式目录 `/srv/blog/www/live` 和测试目录 `/srv/blog/deploy/live` 独立提供服务，分别保留 `previous`。 |
| [Waline 测试入口](docs/waline.md#自定义域名对照) | `waline-test.victoryeah.com` 指向现有 Vercel 服务，共用正式数据库。博客仍用 `victor-waline.vercel.app`。 |

### 国内访问实测与方案

以下为 00:25–01:05 的早期对照，采样时段和平台与上面的四轮测试不同。

**分流前的对照数据。** 12 月 25 日 00:25–00:28，内地电信、移动和联通三轮对照中，ESA 测试站的首页 HTML 请求耗时中位数在两个平台上均缩短约 60%。下表只统计成功请求的耗时，不含图片、脚本加载及页面渲染。

| 探测平台 | Vercel 正式站成功数 | 正式站中位耗时 | ESA 测试站成功数 | 测试站中位耗时 |
| --- | ---: | ---: | ---: | ---: |
| IT 探测网 | 238/258 | 323 ms | 258/258 | 129 ms |
| 17CE 家庭宽带 | 111/233 | 962 ms | 229/233 | 383 ms |

**Waline 建议保留一套 Vercel 服务和现有 Neon，优先验证自定义域名。** 两者都在美国东部。上海 ECS 到 Neon 直连新建加密连接的中位耗时为 946 ms，使用连接池地址为 723 ms，单次协议往返约 223 ms。即使复用连接，上海另跑一套 Waline 仍要跨洋查询。同期通过测试域名读取完整评论列表的中位耗时为 627 ms。数据库测试只做握手，未登录或执行 SQL。[查看测试方法与结果](docs/waline.md#上海-ecs-到-neon-的连接延迟)。

### 购买与续费

- 2026-12-12 通过[阿里云 99 计划](https://www.aliyun.com/activity/ecs/99program)购买 1 台，预付 1 年 **99 元**。配置为华东 2（上海）、经济型 e（`ecs.e-c1m1.large`）、2 核 2 GiB、40 GiB ESSD Entry、3 Mbps 固定公网带宽、Alibaba Cloud Linux 3.2104 LTS 64 位。
- **手动续费，到期时间为 2027-12-12 23:59:59（北京时间）**。到期前打开 ECS 控制台 → 实例 → 切换到「华东 2（上海）」→ 续费 → 1 年，核对仍为 99 元再付款。续费后回实例详情核对新到期日。其他地域显示空列表时，先检查地域。
- 保持活动配置，每个服务年可提前同价续一次。按当前规则，最后一次优惠续费须在 **2028-12-12 至 2029-03-31** 办理，最多 4 年共 396 元，实际以续费页报价为准。
- **ESA 站点免费版**到 **2027-01-13 00:00（北京时间）**，当前未开启自动续费。2026-12-25 查看的[套餐管理](https://esa.console.aliyun.com/billManage/packageManagement)中，选择「续费 → 设置续费规则」显示 1 个月 ¥0.00，续至 2027-02-13 00:00，未下单。到期前重新核对[免费套餐](https://help.aliyun.com/zh/edge-security-acceleration/esa/product-overview/free-plan)和订单价格。原 [Pages 订阅](https://help.aliyun.com/zh/edge-security-acceleration/esa/user-guide/functions-and-pages-billing)单独管理。
- **源站证书**由 ECS 上的 Certbot 管理。`certbot-renew.timer` 定时检查，成功续签后由 `/etc/letsencrypt/renewal-hooks/deploy/50-blog-nginx` 检查并重载 Nginx。保留 `/.well-known/acme-challenge/` 到 `/var/www/blog-acme` 的独立路径。变更 ESA 规则后可在实例内运行 `certbot renew --dry-run --cert-name test.victoryeah.com`。ESA 的边缘证书由平台另行管理。

### 上海个人 ICP 备案流程（已完成）

1. 在[我的备案](https://beian.aliyun.com/pcContainer/myorder)办理首次备案，未提交时可从「进行中订单」→「继续填写」返回草稿。[备案订单有效期为 45 天](https://help.aliyun.com/zh/icp-filing/basic-icp-service/getting-started/quick-start-for-icp-filing-for-personal-websites)。核对网站名称、内容与实际博客一致，域名填根域名，不带 `www`。
2. 第 3 步「网站接入信息」→「云服务」选「ECS」→「云产品实例」核对并选择上海实例 →「完成填写」→ 核对网站清单 →「下一步」。同账号自动关联备案服务码，无需另买。列表为空时按实例 ID 搜索，刚开通可[稍等后刷新](https://help.aliyun.com/zh/icp-filing/faq-about-service-identification-numbers)。若提示[暂停解析](https://help.aliyun.com/zh/icp-filing/basic-icp-service/support/for-the-record-domain-faq/)，先确认影响范围和停站时间。
3. 第 4 步点居民身份证一栏的「上传」，用阿里云 App、微信或手机浏览器扫描「真实性核验」弹窗中的二维码。本人按[上海材料要求](https://help.aliyun.com/zh/icp-filing/icp-filing-regulations-for-shanghai)拍摄最新身份证原件，在白墙前完成人脸核验。回电脑点「已完成核验」，若未更新再点「刷新上传资料状态」。「其它资料」为选填。
4. 负责人资料旁出现「查看」后点「下一步」。若弹出阿里云账号安全验证，点「发送验证码」，在弹窗中输入短信验证码并点「提交」。这一步只验证账号手机，重新打开草稿时可能再次触发。备案订单还需在第 5 步单独确认。
5. 第 5 步核对主体、联系方式、域名、网站名称、内容、语言及用途备注。按[个人网站命名规则](https://help.aliyun.com/zh/icp-filing/basic-icp-service/user-guide/fill-in-website-information)和[备案核查要求](https://help.aliyun.com/zh/icp-filing/basic-icp-service/special-verification-icp-registration-information/)比对备案名称、[`_config.yml`](_config.yml) 的 `title` 和[主题页头、页脚](themes/victor-preview/layout/layout.ejs)中单独写的站名。修改草稿时点「网站」旁的「编辑」→「完成填写」，回到网站清单核对新名称。
6. 本人阅读并确认《互联网信息服务备案承诺书》和《信息安全管理协议》后点「提交初审」，回「我的备案」核对订单状态。阿里云初审通过并报送后，收到工信部短信起 **24 小时内**完成[短信核验](https://help.aliyun.com/zh/icp-filing/basic-icp-service/user-guide/sms-check)。此前的账号手机验证不能代替这一步。等[上海管局审核通过](https://help.aliyun.com/zh/icp-filing/basic-icp-service/user-guide/administration-review)后，ICP 备案才完成。
7. 获批后在[主题页脚](themes/victor-preview/layout/layout.ejs)添加网站备案号并链接[工信部](https://beian.miit.gov.cn/)。发布后检查正式站页脚。

**公安联网备案需单独办理**。[数据码](https://help.aliyun.com/zh/icp-filing/basic-icp-service/using-data-code-for-public-security-network-filing)用于导入已有资料。按[办理指引](https://help.aliyun.com/zh/icp-filing/basic-icp-service/the-public-security-network-for-record-and-cancellation)，网站开通之日起 30 日内申请，审核通过后 30 日内在页脚展示平台提供的公安备案图标、备案号和链接。

备案后保持[实际接入与备案信息一致](https://help.aliyun.com/zh/icp-filing/basic-icp-service/special-verification-icp-registration-information)。更换接入商或释放 ECS 前，先确认备案如何变更。证件、手机号、订单号、服务码、密钥和控制台截图都不要提交到仓库。

### 发布通道和分流检查

- 这台 Mac 通过 `~/.ssh/victor-blog.conf` 使用专用密钥并校验主机公钥。只读检查用 `ssh -T -F ~/.ssh/victor-blog.conf shanghai-blog status`。换机时单独配置密钥和主机信任，并在 `.deploy_git` 中检出静态仓库的 `main`。不要把私钥或实例地址放进仓库。
- [发布脚本](tools/deploy.cjs)分别使用[测试副本](tools/ecs-preview.cjs)和[正式副本](tools/ecs-production.cjs)。正式账号通过 `~/.ssh/victor-blog-www.conf` 连接，状态核对和恢复见[上海发布步骤](docs/shanghai-cutover.md#正式目录发布和恢复)。测试和正式[接收器](tools/ecs-receive.py)分别安装在 `/usr/local/bin/ecs-receive.py` 和 `/usr/local/bin/ecs-www-receive.py`，由管理员维护。静态内容发布不更新接收器。定期核查磁盘空间，保留活动和上一版本。
- 回退测试站前，先核对 `status` 的 `previous`。若为 `releases/<归档摘要>` 且有对应版本号，管理员可用同一专用连接执行 `activate <上一版归档摘要> <上一版版本号>`。最初的手工版本 `/srv/blog/releases/5c88be1-test` 没有版本标识，需由实例管理员恢复链接。正式站回退另行处理。
- **正式站和测试站独立验收**。测试副本禁用收录、Waline 和 Vercel 统计，保留指向正式站的 canonical。正式站的两条线路使用同一发布版本。检查首页、文章、搜索、图片、404 和实际响应头。回退时仅暂停新增的 `www` 境内线路，保留默认解析和验证记录。

## 目录速查

| 路径 | 用途 |
| --- | --- |
| [`source/_posts/`](source/_posts/) | 文章 Markdown |
| [`source/assets/`](source/assets/) | 随站发布的视频、图片和附件 |
| [`source/assets/article-images/`](source/assets/article-images/) | 自动生成并持久保存的正文适配图与完整动画 |
| [`scripts/prepare-images.cjs`](scripts/prepare-images.cjs) | 图片准备与发布检查入口 |
| [`themes/victor-preview/`](themes/victor-preview/) | 当前主题的模板、样式、脚本与测试 |
| [`_config.yml`](_config.yml) | Hexo、永久链接、站点地图与部署配置 |
| [`themes/victor-preview/_config.yml`](themes/victor-preview/_config.yml) | 当前主题的评论配置 |
| `public/` | 构建生成的静态文件，不手工编辑 |

## 维护文档

| 文档 | 内容 |
| --- | --- |
| [写作与资源管理](docs/writing.md) | 文件命名、分类标签、永久链接、图床与原件备份 |
| [文章图片规范](docs/images.md) | 图片尺寸、图注、图组、大图浏览与自动准备流程 |
| [首页潜水头像](docs/avatar-dive.md) | 人物出框、气泡轨迹、滚动位置保留与分层素材 |
| [上海正式站分流及回退](docs/shanghai-cutover.md) | 线路实测、证书校验、正式目录发布与恢复 |
| [评论与阅读量](docs/waline.md) | Waline 配置、服务入口、数据归属与备份恢复 |
| [搜索引擎维护](docs/search.md) | 最新收录结果与待办（2026-12-03）、Sitemap 与日常维护 |

旧版主题来源于 [Yilia](https://github.com/litten/hexo-theme-yilia) 与 [new-yilia](https://github.com/jackhanyuan/hexo-theme-new-yilia)，实现保留在 `themes/new-yilia/` 供历史参考。
