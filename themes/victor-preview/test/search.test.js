'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const Hexo = require('hexo');
const { parse } = require('hexo-front-matter');
const buildSearchIndex = require('../scripts/search');

test('章节索引保留正文和代码，过滤样式、脚本、行号及未发布内容', () => {
  const config = { url: 'https://example.com/blog/', root: '/blog/' };
  const index = buildSearchIndex([
    {
      title: 'Go &amp; Electron', path: 'post/demo.html',
      content: '<p>首段 &#x7F13;&#x51B2;&#x533A;</p><style>.private-css{color:red}</style>' +
        '<script>privateScript()</script><h2 id="章节 &amp; code">章节 <code>code</code></h2>' +
        '<p>第一段</p><p>第二段</p><table><tr><td class="gutter"><pre>999</pre></td>' +
        '<td class="code"><pre><span>const</span> count = 1 &lt; 2;</pre></td></tr></table>'
    },
    { title: '只有标题', path: 'post/title.html', content: '' },
    { title: '未发布', path: 'post/private.html', published: false, content: 'secret' },
    { title: '草稿', path: 'post/draft.html', draft: true, content: 'secret' }
  ], config);

  assert.equal(index.length, 3);
  assert.deepEqual(index[0], {
    title: 'Go & Electron', heading: '', url: '/blog/post/demo.html', text: '首段 缓冲区'
  });
  assert.equal(index[1].heading, '章节 code');
  assert.equal(index[1].url, `/blog/post/demo.html#${encodeURIComponent('章节 & code')}`);
  assert.equal(index[1].text, '第一段 第二段 const count = 1 < 2;');
  assert.equal(index[2].title, '只有标题');
  assert.equal(index[2].text, '');
  assert.doesNotMatch(JSON.stringify(index), /private-css|privateScript|999|secret/);
});

test('搜索仅收录图表可读文字，保留同章节的普通代码和下一节锚点', () => {
  const index = buildSearchIndex([{
    title: '图表', path: 'post/chart/',
    content: '<p>步骤：</p><pre class="other mermaid"><span class="mermaid-source">' +
      'graph TD\n%% 这是内部注释\nA[任务<br/>入队] --> B["美团 &amp; 点评"]\nA --> C["美团 &amp; 点评"]\nstyle A fill:red' +
      '</span><span class="diagram-placeholder"></span></pre>' +
      '<pre class="mermaid">sequenceDiagram\nparticipant UI as 页面\nUI-&gt;&gt;S: 开始下载</pre>' +
      '<pre><code>const marker = "graph TD";</code></pre><h2 id="end">结论</h2><p>整理结果</p>'
  }], { url: 'https://example.com/', root: '/' });
  assert.equal(index[0].text, '步骤： 任务 入队 · 美团 & 点评 页面 · 开始下载 const marker = "graph TD";');
  assert.equal(index[1].url, '/post/chart/#end');
  assert.equal(index[1].text, '整理结果');
});

test('图表按阅读顺序保留连线和循环的文字，去掉重复标签和绘图标记', () => {
  const [section] = buildSearchIndex([{
    title: '图表', path: 'post/chart/',
    content: '<pre class="mermaid">graph LR\nA[队列] -->|Fetch| B[任务一]\nA -.->|Fetch| C[任务二]</pre>' +
      '<pre class="mermaid">sequenceDiagram\nloop 处理每个账号\nM-&gt;&gt;S: 开始下载\nend</pre>'
  }], { url: 'https://example.com/', root: '/' });
  assert.equal(section.text, '队列 · Fetch · 任务一 · 任务二 处理每个账号 · 开始下载');
});

test('真实 Go 和 Electron 文章经 Hexo 6 渲染后可搜索，并定位正文锚点', async () => {
  const root = path.resolve(__dirname, '../../..');
  const hexo = new Hexo(root, { silent: true });
  // 只装载渲染所需插件，不执行 init/generate，避免测试写 package、缓存或 public。
  require('hexo/lib/plugins/filter')(hexo);
  require('hexo/lib/plugins/tag')(hexo);
  await hexo.loadPlugin(require.resolve('hexo-renderer-marked'));
  await hexo.loadPlugin(require.resolve('hexo-filter-mermaid-diagrams'));
  await hexo.loadPlugin(path.resolve(__dirname, '../scripts/article-media.js'));
  await hexo.loadPlugin(path.resolve(__dirname, '../scripts/diagram-space.js'));
  await hexo.loadPlugin(path.resolve(__dirname, '../scripts/search.js'));

  /** 使用仓库原文和真实渲染器，检验高亮 span 与中文标题的兼容性。 */
  async function renderPost(filename) {
    const source = path.join(root, 'source/_posts', filename);
    const post = parse(readFileSync(source, 'utf8'));
    return hexo.post.render(source, {
      ...post, source: filename, layout: 'post', content: post._content, path: `post/${post.url_slug}/`
    });
  }

  const go = await renderPost('2026-01-11-go-worker-pool实践.md');
  const electron = await renderPost('2025-09-14-electron-tiangong.md');
  const generator = hexo.extend.generator.get('victor-search');
  const result = await generator.call(hexo, { posts: [go, electron] });
  assert.equal(result.path, 'search-index.json');
  assert.ok(!result.data.includes('<'), '独立 JSON 应安全序列化 HTML 特殊字符');
  const index = JSON.parse(result.data);

  const goMatch = index.find(entry => entry.title === go.title && entry.text.includes('缓冲区'));
  assert.ok(goMatch && goMatch.url.includes('#'), '正文缓冲区应命中带章节锚点的 Go 文章');
  const anchor = decodeURIComponent(new URL(goMatch.url, 'https://example.com').hash.slice(1));
  assert.ok(go.content.includes(`id="${anchor}"`), '搜索 hash 必须对应已渲染的真实标题 id');
  assert.ok(index.some(entry => entry.title === electron.title && entry.text.includes('webContentsId')));
  assert.ok(index.some(entry => entry.title === electron.title && entry.text.includes('partition:')));
  assert.ok(index.some(entry => entry.text.includes('执行步骤') && entry.text.includes('初始化通道')));
  assert.ok(index.some(entry => entry.text.includes('点评') && entry.text.includes('等待表单渲染完成')));
  for (const [word, heading] of [
    ['Enqueue', '核心结构'], ['Fetch', '核心结构'],
    ['后台运行', 'Talk is cheap, show me the code!'],
    ['依次处理选中账号', '下载条件配置与账号任务调度'],
    ['处理每个账号', '主任务、账号任务与文件任务']
  ]) {
    assert.ok(index.some(entry => entry.heading === heading && entry.text.includes(word)),
      `图中文字「${word}」应命中章节「${heading}」`);
  }
  assert.doesNotMatch(result.data, /graph (?:TD|LR)|flowchart TB|sequenceDiagram|%% 主流程节点|style JobQueue/);
  assert.doesNotMatch(result.data, /word-break: normal|overflow-x: auto|min-width: 900px/);
});
