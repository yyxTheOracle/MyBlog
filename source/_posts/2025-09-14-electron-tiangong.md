---
title: 给运营支持团队做提效工具，做着做着，这个团队没了
description: 记录用 Cursor + Claude 4 开发「天工」的过程，结合 Electron 与 Puppeteer，介绍美团开店宝的多账号管理、好评回复话术批量填写、报表自动下载，以及背后的进程通信、状态持久化和任务日志。
tag:
  - 前端开发
  - AI
categories:
  - [前端开发]
  - [AI]
article_type: 0
no_word_count: false
no_toc: false
no_date: false
no_declare: false
no_reward: false
no_comments: false
no_share: false
no_footer: false
mathjax: false
mermaid: true
abbrlink: 2733f88e
url_slug: electron-workflow-automation
date: 2025-09-14 12:00:00
---

<style>
#post-electron-tiangong .article-title_code_ant { word-break: normal; overflow-wrap: break-word; }
/* 多参与者时序图在窄屏保留文字大小，通过横向滚动查看。 */
#post-electron-tiangong .mermaid { overflow-x: auto; }
#post-electron-tiangong .mermaid svg[aria-roledescription="sequence"] { min-width: 900px; }
</style>

# 前言

　　最近做了一个叫「天工」的桌面端应用（感觉现在有一堆叫「天工」的产品🤣）给我司的运营支持团队提效，他们每个人都负责运营一些商户，日常在美团的开店宝后台有两块比较耗时的工作：

<div style="padding-left: 2em;">

1. 对好评进行回复（从话术库中随便挑一条回复即可，不千篇一律就行）；
2. 下载三类报表（经营参谋、推广通、门店评价）并上传到公司内部系统。

</div>

　　天工诞生的初衷就是把这些重复操作自动化，帮他们提高人效，让他们人均能接管更多商户。

　　这是我第一次接触 [Electron](https://www.electronjs.org/) 和 [Puppeteer](https://pptr.dev/)，整个开发过程都是和 Cursor & Claude Sonnet 4 协作完成的，当时团队正好刚开始全面推广 AI Coding，需要量化提效成果，还留下了一些记录：

{% gallery --caption-only 天工的 AI Coding 提效记录 %}
![AI Coding 提效记录 1](https://s3.bmp.ovh/2026/11/25/0W8gu5sZ.webp "提效记录 1")

![AI Coding 提效记录 2](https://s3.bmp.ovh/2026/11/25/cgL5Fsej.png "提效记录 2")
{% endgallery %}

　　在 Cursor 和 Claude 的加持下，第一版下载链路只花了一个下午就跑通了。看着 Electron 窗口自动跳转页面、选择日期范围、勾选指定指标、等待 loading 结束、点击下载按钮、把报表 Excel 下载到 Download 里的指定文件夹——运营平日里要花好几个小时去重复干的活，脚本几十秒就跑完了，那种感觉简直妙不可言！

　　内测期间，试用的几位运营完全是把天工当宝贝，每天都在高强度使用，反馈了一大堆边界 case 和体验问题。这个月月初，团队 leader 在群里进行了一个表扬：79 个账号，3 天的经营参谋数据，只用了 17 分钟！

![2025 年 9 月 4 日，运营支持团队在群里对天工下载速度和准确率的反馈](https://s3.bmp.ovh/2026/11/04/XH1gRbVN.jpg "运营同学在群里的夸夸：「79 个账号，3 天的经营参谋数据，只用了 17 分钟！」")

　　看到这些反馈的时候，那种 sense of achievement 真的拉满了。但 drama 的是，天工刚全量推广没多久，这位 leader 和整个运营支持团队就被优化了......这个工具最终替代的，恰恰是这群帮我们打磨它的人。

　　天工毫无疑问是一次非常成功的业务提效实践，写下这篇复盘，除了记录这个工具从零搭起来的工程细节，也是为了纪念这支曾经和我们并肩走过这段路的运营支持团队。在公司的组织架构里，他们或许只是被打上“已离职”标签轻描淡写翻过的一页，但在天工的来时路上，他们是绝对绕不开的战友与同行者。

# 2026.2.2 更新

　　今天公司开年会，在 CEO 捷哥的年度成果汇报里，天工也有幸占有了一隅。在台下看到 55 万这个数字的时候还挺恍惚的，当初一下午跑通的脚本，下载量居然到了几十万的量级。天工也是我获得年度优秀员工的重要原因，放几张照片留个纪念～

![“55 万+ 数据文件自动流转”](https://s3.bmp.ovh/2026/11/25/RMJY4BnD.jpg "「55 万+ 数据文件自动流转」")

{% gallery --caption-only 年会表彰现场 %}
![我的颁奖词😀](https://s3.bmp.ovh/2026/11/25/03bGM42C.jpg "我的颁奖词😀")

![从观众席望向舞台，大屏上并排放着颁奖词和我的照片](https://s3.bmp.ovh/2026/11/25/j6eaOjvN.jpg "照片还是在 The Eras Tour 墨尔本站拍的")

![获奖同事们手持证书，在年会舞台上合影](https://s3.bmp.ovh/2026/11/25/eK8TbYKp.jpg "我在左 5 ～")

![「荣耀计划」价值观明星证书和一枚金色徽章](https://s3.bmp.ovh/2026/11/25/ryturGld.jpg "证书和纯金 logo")
{% endgallery %}

# 天工长什么样

　　天工有四个菜单项：

| 菜单项 | 负责的工作 | 界面形式 |
| --- | --- | --- |
| 账号管理 | 添加和切换商户账号，查看对应的开店宝后台 | 左侧开店宝网页，右侧账号面板 |
| 话术管理 | 导入和选择回复话术，在评价页面批量填写 | 左侧开店宝网页，右侧话术面板 |
| 下载数据 | 选择报表类型、日期范围和账号，发起批量下载 | 独立的下载配置页面 |
| 下载中心 | 查看任务进度、账号结果和文件信息，处理需要重试的账号 | 独立的任务管理页面 |

　　「账号管理」如下图所示，左侧嵌入了运营同学熟悉的美团开店宝页面，右侧是账号列表。切到「话术管理」的时候，右侧会变成话术面板，「下载数据」和「下载中心」则是天工自己的独立界面，分别用于开启下载任务和查看任务进度。

![天工的账号管理页面：左侧嵌入开店宝，右侧展示账号列表](https://s3.bmp.ovh/2026/11/27/Hx0G1Fyx.png "天工的「账号管理」页")

　　使用的主要技术栈是 Electron + React + TypeScript + MobX + Puppeteer。

```mermaid
flowchart TB
    UI["React + MobX<br/>账号、话术、下载配置与任务进度"]
    IPC["preload / IPC<br/>发起操作、接收结果与进度"]
    MAIN["Electron 主进程<br/>窗口、会话与本地文件"]
    P["Puppeteer<br/>定位页面并执行操作"]
    WEB["开店宝页面<br/>前台 webview / 后台隐藏窗口"]
    FILE["本地配置、报表与日志"]
    UI <--> IPC
    IPC <--> MAIN
    MAIN --> P
    P --> WEB
    MAIN --> FILE
```


# 多账号管理与本地状态存储

　　要让天工开始干活，首先要登录美团开店宝账号。

## 多账号隔离：一个 partition 配置就够了

　　每个运营手里都有几十个开店宝账号，不可能每次切账号都让他们重新登录，所以第一步得先解决登录态保持 & 隔离的问题。

　　一开始我以为要自己去写一套代码维护 Cookie 和本地存储，但是让 AI 调研了一下，发现 `<webview>` 标签的 [partition](https://www.electronjs.org/docs/latest/api/webview-tag/#partition) 属性似乎天然就支持会话隔离。

![Electron 官方文档通过两个 webview 示例说明带 persist: 前缀的会话会持久保存，无前缀的会话只存在于内存中](https://s3.bmp.ovh/2026/11/27/XUynbbNj.png "Electron 官方文档对 partition 的说明")

　　于是我立刻写了个 demo 试了一下，分别在 `account-1` 和 `account-3` 登录不同门店，`account-2` 保持未登录，来回切了几次，各自的登录态居然真的互不干扰：

<video controls playsinline preload="metadata" style="width: 100%; height: auto;" aria-label="天工切换开店宝账号并保留各自登录态的演示">
  <source src="/assets/electron-tiangong/partition-demo.mp4" type="video/mp4">
  你的浏览器不支持视频播放，可以<a href="/assets/electron-tiangong/partition-demo.mp4">下载原视频</a>查看。
</video>

　　本来我都做好要写一堆复杂逻辑的预期了，结果一个 `partition` 配置就把这个核心需求点跑通了，这种四两拨千斤的感觉真的让人着迷～

{% compact %}
![飞书群聊中，账号切换的演示视频下方有运营同学回复「wow好酷！」](https://s3.bmp.ovh/2026/11/27/WK3VmpUN.png "「wow好酷！」")
{% endcompact %}

　　还有个很有意思的小插曲，在我把 demo 发到群里之后，后端开发友哥也来私聊问我这个账号隔离是怎么这么快实现的：

{% compact %}
![飞书私聊中，友哥发来账号切换演示并询问实现原理，回复中提到了 webview 和 partition](https://s3.bmp.ovh/2026/11/27/5xKIzAjq.png "友哥的好奇👻")
{% endcompact %}

　　其实核心代码就这么几行——给每个账号的 `<webview>` 配上独立的 `partition` 和 `key`：

```tsx
<webview
  key={currentAccount.id}
  partition={`persist:${currentAccount.id}`}
  src="https://xxxxxx.com/"
/>
```

　　通过 `partition` 配置，Chromium 底层会把不同账号 `<webview>` 的 Cookie 和 LocalStorage 在内存里自动隔离，如果再加上 `persist:` 前缀，数据就会写到本地磁盘持久化存储，下次重新打开天工也可以直接复用登录态了。

　　`key` 也是有说法的，`<webview>` 的 `partition` 一旦生效就无法动态修改，所以这里还需要借助 React 的 `key` 机制，在切换账号的时候重新创建 `<webview>` 实例。

```mermaid
flowchart TB
    S["选择账号"] --> A["账号 A"]
    S --> B["账号 B"]
    A --> PA["persist:account-a<br/>A 的专属 Cookie 与 LocalStorage"]
    B --> PB["persist:account-b<br/>B 的专属 Cookie 与 LocalStorage"]
    PA --> VA["webview (账号 A 登录态)"]
    PB --> VB["webview (账号 B 登录态)"]
```

## 状态持久化：一个 @persist 装饰器搞定

　　用 `partition` 解决了开店宝的登录态，不过天工自己也还有不少状态需要存在本地——比如账号列表、当前选中的账号、导入的话术，还有后面的下载任务记录、侧边栏宽度等。这些数据平时都放在渲染进程的 MobX store 里，应用关掉就清零了，下次打开肯定得能恢复出来。

　　但要是在每个改状态的地方都手动存一次，代码写起来很啰嗦，也很容易漏掉某个入口。所以项目里结合 [reflect-metadata](https://github.com/microsoft/reflect-metadata#api)、TypeScript 装饰器、MobX 和 [electron-store](https://github.com/sindresorhus/electron-store/blob/v10.0.1/readme.md#usage)，封装了一个抽象基类 `PersistStore`，把持久化的逻辑统一收在基类里处理。

　　业务侧用起来很省心。以账号管理对应的 `Account` store 为例，继承 `PersistStore` 之后，只需要在要持久化的字段上加一个 `@persist` 装饰器就行：

```ts
class Account extends PersistStore {
  constructor() {
    super()
    makeObservable(this)
  }

  @persist
  @observable
  accountList: AccountWithImportScriptData[] = []

  @persist
  @observable
  currentAccountId: string | null = null
}
```

　　像页面展示用的 `currentAccount` 是直接拿 `currentAccountId` 去 `accountList` 里查出来的，就不需要加 `@persist`。后续不管是切账号还是增删账号，业务方法只管改 MobX 里的字段，完全不用操心什么时候写盘、重启怎么恢复。

　　本地存储用的是 `electron-store`，它会把配置以 JSON 文件的形式存在应用的用户数据目录里。因为 `electron-store` 跑在主进程，而 MobX store 在渲染进程，所以需要先在主进程注册好 IPC 监听，再通过 preload 的 `contextBridge` 暴露给渲染进程调用：

```ts
// 主进程：初始化 electron-store，注册 IPC 接口
const { default: Store } = await import('electron-store')
const store = new Store({ schema })

ipcMain.handle('store:get', (_, key) => store.get(key))
ipcMain.handle('store:set', (_, key, value) => store.set(key, value))
ipcMain.handle('store:delete', (_, key) => store.delete(key))

// preload：挂载到渲染进程的 window.electronStore
contextBridge.exposeInMainWorld('electronStore', {
  get: (key: string) => ipcRenderer.invoke('store:get', key),
  set: (key: string, value: any) => ipcRenderer.invoke('store:set', key, value),
  delete: (key: string) => ipcRenderer.invoke('store:delete', key)
})
```

　　核心逻辑都在 `PersistStore` 这个抽象基类里，代码其实也就几十行：

```ts
import cloneDeep from 'lodash/cloneDeep'
import { makeObservable, reaction } from 'mobx'
import 'reflect-metadata'

// 定义装饰器 @persist，把标记挂到类的原型上
export function persist(target: any, key: string) {
  Reflect.defineMetadata('persist', true, target, key)
}

export abstract class PersistStore {
  protected persistentStore = electronStore

  constructor() {
    makeObservable(this)
    // super() 执行时子类属性还没初始化完，推到下一轮事件循环再枚举字段
    setTimeout(() => {
      this.loadPersistedData()
      this.setupReactions()
    }, 0)
  }

  private loadPersistedData() {
    const persistKeys = this.getPersistKeys()
    // forEach 里的 async 不会阻塞外层，读取请求发出后就会继续往下注册 reaction
    persistKeys.forEach(async (key) => {
      const value = await this.persistentStore.get(key)
      if (value !== undefined) {
        this[key] = value
      }
    })
  }

  private setupReactions() {
    const persistKeys = this.getPersistKeys()
    persistKeys.forEach((key) => {
      reaction(
        () => this[key],
        (value) => {
          this.persistentStore.set(key, cloneDeep(value))
        },
        { delay: 300 } // 防抖优化
      )
    })
  }

  public getPersistKeys(): string[] {
    const proto = Object.getPrototypeOf(this)
    return Object.keys(this).filter((key) => Reflect.getMetadata('persist', proto, key))
  }
}
```

　　整套流程其实很直白：类定义时，`@persist` 会借助 `reflect-metadata` 在原型上给对应字段打一个 `'persist': true` 的元数据标记（这里开启了 TypeScript 的 `experimentalDecorators`）。实例化时，由于 `super()` 阶段子类的实例属性还没初始化完，基类用 `setTimeout(..., 0)` 推到下一轮事件循环，等子类构造和 `makeObservable(this)` 都跑完后，再遍历 `Object.keys(this)` 筛出带标记的字段，从 `electron-store` 读回历史数据并挂上 MobX 的 [reaction](https://mobx.js.org/reactions.html#reaction)，之后只要值有变化就会自动写回本地。

　　另外这里有个小细节：`loadPersistedData` 里用的是 `forEach(async ...)`，并不会阻塞后面的 `setupReactions()`，也就是说读取请求刚发出去，监听其实就已经挂上了。等主进程把旧值返回并回填到 `this[key]` 时，还会顺带触发一次写回（写回去的是同一份数据，没引发什么实际问题，不过真要写得严谨点，还是等回填完成后再注册监听更合适）。

```mermaid
sequenceDiagram
    participant A as Account Store（渲染进程）
    participant P as PersistStore
    participant S as electron-store（主进程）
    Note over A,S: 切换账号时自动持久化
    A->>A: currentAccountId = 'account-b'
    P->>S: reaction 经 IPC 写入新值（300ms 防抖）
    S->>S: 更新本地 config.json
    Note over A,S: 下次启动时恢复状态
    A->>A: 实例化，currentAccountId 初始为 null
    P->>S: 经 IPC 读取 currentAccountId
    P->>P: 注册 reaction 监听
    S-->>P: 返回 'account-b'
    P->>A: 回填字段，恢复上次选中的账号
```

## 账号信息的导出与导入

　　账号都登录好了，但另一位同事也要用这些账号怎么办？总不能让人家再扫一遍码吧。

　　前期的做法比较朴素：直接导出 `Partitions` 目录，在另一台电脑导入，顺便把天工的账号列表也同步过去。

![天工账号管理区的"输出账号信息文件夹到桌面"入口](https://s3.bmp.ovh/2026/11/04/pF0jL6O0.png "在账号管理页点「输出账号信息文件夹到桌面」，就能把账号打包带走")

　　主进程用 `app.getPath('userData')` 拿到路径，剔除 `Cache`、`Code Cache` 这些没用的目录后打包到桌面；另一边用 `commander` + `chalk` 做了个导入 CLI，走一遍大概是这样：

```mermaid
flowchart TB
    A["同事 A 电脑<br/>已登录的账号会话"] --> E["导出 Partitions 目录<br/>过滤无用 Cache"]
    E --> D["桌面的账号数据文件夹"]
    D --> I["同事 B 执行导入 CLI"]
    I --> P["写入 B 电脑的 Partitions 目录"]
    P --> S["同步 electron-store 账号列表"]
    S --> B["打开天工，确认导入账号的登录态"]
```

　　导入时支持先用 `--dry-run` 预览，确认没问题再真正写入：

```bash
# 查看将要导入的内容（演练模式）
yarn import-partitions --source '/path/to/Partitions_Export_...' --dry-run

# 执行实际导入
yarn import-partitions --source '/path/to/Partitions_Export_...'
```

![CLI 导入示例：共 8 个账号，成功 8 个，跳过 0 个，失败 0 个](https://s3.bmp.ovh/2026/11/04/Ft6ZkmaH.png "换台电脑，用 CLI 把刚导出的 8 个账号全部导入成功")

　　用法就是先集中扫码登录，然后导给同事。不过目录复制成功不代表登录态还在，导入后还是得实际打开确认一下。

# 自动回复好评

　　运营同学手里几十上百个账号，话术库也是现成的。以前就是人工一个个登录进去，找到未回复的好评，从话术库里挑一条复制粘贴上去，完全是体力活。

　　看看天工怎么干这事：

<video controls playsinline preload="metadata" style="width: 100%; height: auto;" aria-label="天工批量填写好评回复的操作演示">
  <source src="/assets/electron-tiangong/reply-demo.mp4" type="video/mp4">
  你的浏览器不支持视频播放，可以<a href="/assets/electron-tiangong/reply-demo.mp4">下载原视频</a>查看。
</video>

　　右侧勾选话术、点击「开始回复」，左侧开店宝的回复框就会自动展开并轮换填入。这一版把「发布」按钮留给人工——话术填好后还是要自己点一下发布。

## Excel 话术导入与进程通信

　　话术是 Excel 表格，点「导入话术」会弹文件选择框，选完读取解析。文件选择和 Excel 解析都放在主进程，页面通过 preload 暴露的接口用 IPC 调：

```mermaid
sequenceDiagram
    participant UI as React 页面
    participant P as preload
    participant M as Electron 主进程
    participant F as 系统对话框 / Excel
    UI->>P: 调用 window.tiangong.importScripts()
    P->>M: ipcRenderer.invoke('excel-import')
    M->>F: dialog.showOpenDialog()
    F-->>M: 返回选中的本地文件路径
    M->>M: xlsx.readFile() 解析每个 Sheet
    M-->>P: 返回结构化的话术数据
    P-->>UI: Promise resolve 数据
    UI->>UI: 写入 MobX store 并持久化
```

```ts
// preload.ts
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('tiangong', {
  importScripts: () => ipcRenderer.invoke('excel-import')
})

// renderer.tsx
const result = await window.tiangong.importScripts()
if (result.success) {
  scriptStore.updateGeneralTemplate(result.data)
} else {
  message.info(result.error)
}
```

　　主进程按 Sheet 组织话术，读每行第一列文本，返回给页面保存。这里是 `invoke / handle`，页面主动问主进程要数据；到了后面下载报表就反过来了，主进程主动 push 进度给页面。

## 从 webContents 定位 Puppeteer Page

　　自动化填写用 `puppeteer-in-electron` 连接 Electron 内置的 Chromium，让 Puppeteer 来操作页面。

　　但有个问题：React 这边只知道 webview 的 `webContentsId`，Puppeteer 操作的是 `Page` 实例，怎么对上？

　　想了个很土但很好使的方案：**往目标 WebContents 注入一个 GUID，再遍历 Puppeteer 的所有 Page，找到包含这个 GUID 的那个：**

```mermaid
flowchart TB
    I["webview 的 webContentsId"] --> W["获取 Electron webContents 实例"]
    W --> G["向页面注入唯一 GUID 标记"]
    G --> T["枚举 Puppeteer 的 targets"]
    T --> P["匹配到 GUID 相同的 Page 实例"]
    P --> F["定位到美团评价的 iframe"]
    F --> R["查找未回复评价的回复框并填入话术"]
```

## 自动填写与输入事件处理

　　找到评价的 iframe，遍历未回复列表，展开回复框填入话术——听起来很简单。但这里踩了个坑：直接改 `textarea.value`，文字是出现了，页面却不认🤣。

　　后来的解决办法是赋值后手动派发 `input`、`change` 事件，再补一次真实按键：

```ts
await textarea.evaluate((el, value) => {
  el.value = value
  el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }))
  el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }))
}, content)

// 补一次真实按键操作，让页面接受这次填写。
await textarea.type(' ')
await textarea.press('Backspace')
```

　　所以自动化不能只看 DOM 上有没有文字，还得让页面真正"接受"这次输入。话术填好之后，运营同学可以自己检查一遍，最后手动点发布。

# 批量下载报表

　　当时每位同学平均管 120 家门店。周一周二下「经营参谋」和「推广通」，周四周五下「门店评价」。每个门店都要手动切进后台、选日期、勾指标、提交、等生成、再去列表里一个个点下载。每周重复几百上千次，算了一下**每人每周花 5~6 小时在这上面**。

　　天工做的就是把这些操作自动化，支持**经营参谋、门店评价、推广通**三类报表的批量下载。

## 下载条件配置与账号任务调度

　　用起来很简单，选好报表类型和日期、勾上要下的账号，点开始就行。

　　前期版本的账号循环放在渲染进程的 `useDownloadManager` 里：每次通过 IPC 把账号、报表类型、日期和任务 ID 丢给主进程，等这个账号跑完再处理下一个。主进程只管单个账号的网页操作和文件下载。

```mermaid
sequenceDiagram
    participant U as React / useDownloadManager
    participant S as downloadTaskStore
    participant M as 主进程下载服务
    participant B as 开店宝后台页面
    U->>S: 初始化主任务与账号子任务
    S-->>U: 返回任务 ID
    loop 依次处理选中账号
        U->>S: 标记该账号为运行中
        U->>M: 经 IPC 传入账号、日期、任务 ID
        M->>B: 启动后台窗口执行 Puppeteer 下载策略
        Note over M,B: 切换平台 -> 勾选指标 -> 生成报表 -> 触发文件下载
        M-->>U: 返回该账号处理结果
        U->>S: 更新账号任务状态
    end
    U->>M: 调用系统桌面通知
```

　　虽然发起的是一批账号，底层还是一个个跑。进度去「下载中心」看就行，不用一直盯着。

## 隐藏窗口与登录态复用

　　批量任务要依次跑几十个账号的后台，总不能一个个弹窗口出来。所以主进程会开一个 `show: false` 的隐藏 BrowserWindow，Puppeteer 在后台悄悄干活，partition 复用前台登录好的：

```ts
const downloadWindow = new BrowserWindow({
  show: false,
  webPreferences: {
    partition: `persist:${accountId}`,
    nodeIntegration: false,
    contextIsolation: true
  }
})
```

```mermaid
flowchart TB
    A["账号 A 的持久化会话<br/>persist:account-a"]
    V["前台可见 webview<br/>人工登录与日常查看"] --> A
    H["后台隐藏 BrowserWindow<br/>静默执行自动化任务"] --> A
    P["Puppeteer<br/>连接 Electron 驱动页面"] --> H
```

　　前台后台用的是同一份登录态，跑完销毁窗口就行。

## 报表生成、下载与文件归档

　　以最繁琐的经营参谋为例，它还分美团和点评两个子平台：

```mermaid
flowchart TB
    A["打开后台经营参谋页"] --> B["等待表单渲染完成"]
    B --> C["切换美团 / 点评平台"]
    C --> D["选定日期区间并全选指标"]
    D --> E["点击「立即下载」提交生成任务"]
    E --> F["确认弹窗并进入下载列表"]
    F --> G["等待生成完毕，绑定下载上下文"]
    G --> H["触发最终下载按钮"]
    H --> I["主进程拦截下载流保存至本地"]
```

　　这里有个坑：**点「立即下载」并不会直接给你文件**，它只是触发平台异步生成报表，得等列表里出现对应记录后再点一次，才能真正下载。

　　而且下载列表里还混着以前生成的报表，不能看到「下载」按钮就直接点——得先核对文件名里的日期对不对，如果还在生成中或日期不一致，就刷新重试。

　　还有个问题：浏览器触发下载的时候只知道"我要下一个文件"，但天工得知道这个文件是哪个任务的、哪个账号的、美团还是点评。所以在点下载按钮之前，会先设一个**下载上下文（Download Context）**，把任务 ID、账号、平台、日期都带上。拦截器拿到下载请求时读这个上下文，就知道该怎么命名和归档了：

```mermaid
sequenceDiagram
    participant P as 下载策略
    participant D as downloadInterceptor
    participant F as 本地文件系统
    participant U as React 任务界面
    P->>D: 预先设置上下文 (主任务ID、账号、平台、日期)
    P->>P: 点击列表里的下载按钮
    D->>D: 捕获下载请求，读取上下文
    D->>U: 通知创建 FileTask 进度条
    D->>F: 流式写入本地指定目录
    F-->>D: 文件落盘成功
    D->>U: 更新该文件的下载状态
```

# 下载任务的状态管理与问题排查

　　哪些账号下好了、哪些挂了、挂了的怎么重试——都在「下载中心」里看。

## 主任务、账号任务与文件任务

　　任务拆成三级：**主任务（MainTask） -> 账号任务（AccountTask） -> 文件任务（FileTask）**。

```mermaid
flowchart TB
    M["主任务<br/>批量下载经营参谋报表"]
    M --> A["账号 A 任务"]
    M --> B["账号 B 任务"]
    A --> A1["美团报表文件"]
    A --> A2["点评报表文件"]
    B --> B1["美团报表文件"]
    B --> B2["点评报表文件"]
```

　　文件下载完了会更新 FileTask 和账号下的文件计数；账号执行结果由主进程返回后更新 AccountTask，最后汇总到 MainTask，MobX 驱动页面渲染。

```mermaid
flowchart TB
    F["文件写入成功"] --> FS["更新 FileTask"]
    FS --> FC["累加账号文件完成数"]
    R["主进程返回账号执行结果"] --> AS["更新 AccountTask (成功/部分成功/失败)"]
    AS --> MS["聚合 MainTask 状态"]
    FC --> UI["React / MobX 驱动界面渲染"]
    MS --> UI
```

　　把上面这些串起来，完整跑一次经营参谋的批量下载大概是这样：

```mermaid
sequenceDiagram
    participant UI as 用户界面
    participant M as useDownloadManager
    participant S as downloadTaskStore
    participant IPC as IPC 通信
    participant H as 主进程下载服务
    participant P as 经营参谋下载策略
    participant D as downloadInterceptor
    participant F as 文件系统
    UI->>M: 点击下载按钮
    M->>S: 创建主任务
    S-->>M: 返回 mainTaskId
    loop 处理每个账号
        M->>S: 创建账号任务
        S-->>M: 返回 accountTaskId
        M->>IPC: 发送下载请求
        IPC->>H: 执行下载
        H->>P: 策略模式处理
        Note over P: 1. 切换平台 -> 2. 选择日期范围 -> 3. 全选指标<br/>4. 点击下载按钮 -> 5. 确认下载弹窗 -> 6. 等待下载列表
        P->>D: 设置下载上下文
        P->>D: 触发下载拦截
        D->>F: 下载文件
        D->>IPC: 创建文件任务通知
        IPC->>S: 创建文件任务
        D->>IPC: 更新文件任务状态
        IPC->>S: 更新文件任务状态
        S->>S: 聚合更新账号任务状态
        S->>S: 聚合更新主任务状态
    end
    M->>UI: 显示下载完成通知
```

## 部分成功与失败账号重试

　　一个账号可能有好几个文件要下。比如美团的报表下好了，点评的超时了——这个账号就不能简单标"成功"或"失败"，所以多了一个「部分成功」状态。

　　重试的时候会把失败和部分成功的账号收集起来，沿用原来的配置再跑一轮，已经成功的就跳过。

　　不过重试粒度是账号级的，**没有细到只补某个失败文件**，所以部分成功的账号里已经下好的报表可能会再下一次。

## 基于 AsyncLocalStorage 的任务日志

　　知道哪个账号挂了只是第一步，关键是挂在哪一步。所以用 `electron-log` 写全局日志的同时，给每个主任务也单独留了一份：

```text
logs/
├── global.log
└── task-logs/
    ├── main-task-a.log
    ├── main-task-b.log
    └── orphaned-task-activities.log
```

　　但在异步链路里一层层传 `taskId` 也太烦了，所以用了 Node.js 的 `AsyncLocalStorage`，写日志的时候自动就能拿到当前任务 ID：

```ts
const taskContext = new AsyncLocalStorage<string>()
const taskLogger = log.create({ logId: 'task' })

// 根据当前异步任务的 ID，把日志写入对应文件。
taskLogger.transports.file.resolvePath = () => {
  const taskId = taskContext.getStore()
  return path.join(
    app.getPath('logs'),
    'task-logs',
    `${taskId || 'orphaned-task-activities'}.log`
  )
}

await taskContext.run(mainTaskId, async () => {
  taskLogger.info('开始处理账号', accountId)
  await executeDownload(options)
})
```

　　任务结束后把日志文件传上去，埋点里带上任务 ID 和下载链接，在 Metabase 按任务 ID 就能查到，不用再找运营同学远程要文件了。

![Metabase 中的任务日志查询：创建时间、用户、版本、操作名称和日志下载地址](https://s3.bmp.ovh/2026/11/04/65UzaCZv.png "在 Metabase 按任务 ID 找到这次下载，就能拿到对应的日志文件")

## 失败截图与现场信息上报

　　第三方后台随时可能改版、报错、弹验证码，Puppeteer 找不到选择器直接就挂。但光看报错堆栈也看不出页面当时长什么样，所以在 catch 里加了自动截屏：

```mermaid
flowchart TB
    E["自动化流程抛错"] --> P["尝试 Puppeteer 截图"]
    P -->|成功| S["写入本地临时图片"]
    P -->|失败| C["窗口可用时尝试 Electron capturePage"]
    C -->|成功| S
    S --> U["异步上传至 OSS"]
    U -->|成功| T["关联 TaskId 并上报 URL"]
    T --> M["在 Metabase 中结合任务日志排查"]
```

　　截图异步传到 OSS，成功后上报链接，传不上去就留在本地。日志记录跑到了哪一步，截图留下当时的页面，排查的时候就不用对着报错信息来回猜了。


# The End

　　做提效工具的工程师往往有一种天然的道德满足感：我们坚信自己是在把人从枯燥的重复劳动中解放出来，让他们能够去做更有价值的事情。但在追求极致降本增效的浪潮里，“从重复劳动中解脱”与“失去工作”，或许只有一步之遥。

　　回看整个开发过程，我自己也是在 Cursor 和 Claude 的加持下，才以一种过去难以想象的速度把这套系统搭建出来的。今天我作为程序员，拿 Claude 做杠杆，亲手完成了对一个业务团队的替代，但在效率狂飙的浪潮里，我自己又处在什么位置呢？

　　如今大模型和 Agent 的能力日新月异，从代码补全到自主调度、从多模态推理到直接操控设备，写代码这件事本身的“不可替代性”正在被一层层剥离。我们今天在屏幕前用提示词让 AI 拆需求、写业务、修 bug，但我们的每一次提问、纠正和采纳，其实也在源源不断地变成大模型进化的训练集，这何尝不像当初那群在群里热情帮我们扫雷找各种边界情况的运营伙伴呢？

　　没有人是一座孤岛，如果提效的终局是消除冗余，那么在不远的将来，当大模型也能算无遗策地端到端交付系统时，我们这些亲手把缰绳交出去的程序员，又会在哪一天以同样体面而平静的方式，迎来属于自己的“优化”呢？
