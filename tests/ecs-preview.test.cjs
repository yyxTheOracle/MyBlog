const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const ejs = require('ejs');
const { preparePreview } = require('../tools/ecs-preview.cjs');

// 在隔离目录内模拟构建结果，不读写日常开发使用的 public。
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ecs-preview-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, 'public');
  const dest = path.join(root, 'preview');
  fs.mkdirSync(source);
  fs.writeFileSync(path.join(source, 'index.html'), '<head></head><body>首页</body>');
  fs.writeFileSync(path.join(source, '404.html'), '<head><meta name="robots" content="noindex"></head><body>404</body>');
  return { root, source, dest };
}

// 连同总布局和 Waline 组件渲染真实文章，防止模板改动后测试还在验证旧边界。
function renderArticle(content) {
  const layout = path.join(__dirname, '../themes/victor-preview/layout');
  const page = {
    path: 'post/example/index.html', permalink: 'https://www.victoryeah.com/post/example/',
    title: '测试文章', slug: 'example', tags: { each() {} }, content,
  };
  const theme = { waline: { enable: true, server_url: 'https://comments.example', login: 'enable',
    lang: 'zh-CN', dark: 'auto', word_limit: 0, page_size: 10, image_uploader: false } };
  const post = ejs.render(fs.readFileSync(path.join(layout, 'post.ejs'), 'utf8'), {
    theme, page, date: () => '', toc: () => '<a class="toc-link" href="#demo">示例</a>',
    wordcount: () => 1, min2read: () => 1,
    partial: (name, values) => name === '_partial/waline'
      ? ejs.render(fs.readFileSync(path.join(layout, name + '.ejs'), 'utf8'), { theme, ...values }) : '',
  });
  return ejs.render(fs.readFileSync(path.join(layout, 'layout.ejs'), 'utf8'), {
    page, body: post, config: { title: '测试' }, is_archive: () => false, is_category: () => false,
    is_tag: () => false, is_home: () => false, is_post: () => true, date: () => '2026',
    truncate: () => '', strip_html: () => '', open_graph: () => '', partial: () => '',
  });
}

test('只移除统计和评论区块，原样保留 ICP、canonical、正文、目录与其他脚本', t => {
  const { source, dest } = fixture(t);
  const content = '<h2 id="demo">示例</h2><pre>&lt;script src="/_vercel/insights/script.js"&gt;</pre>'
    + '<p>Waline 留言</p><script type="module">const keep = true;</script>';
  const original = renderArticle(content);
  const post = 'post/example/index.html';
  fs.mkdirSync(path.dirname(path.join(source, post)), { recursive: true });
  fs.writeFileSync(path.join(source, post), original);
  assert.match(original, /window\.va =/);
  assert.match(original, /@waline\/client/);
  assert.match(original, /waline-pageview-count/);
  preparePreview(source, dest);
  const preview = fs.readFileSync(path.join(dest, post), 'utf8');
  assert.equal(fs.readFileSync(path.join(source, post), 'utf8'), original);
  assert.ok(preview.includes(content));
  assert.ok(preview.includes('<a class="toc-link" href="#demo">示例</a>'));
  assert.ok(preview.includes('<link rel="canonical" href="https://www.victoryeah.com/post/example/">'));
  assert.ok(preview.includes(original.match(/<a class="footer-icp".*?<\/a>/)[0]));
  assert.match(preview, /<script defer src="\/js\/site\.js"><\/script>/);
  assert.doesNotMatch(preview, /production-only:|<script[^>]*\/_vercel\/|window\.(va|si)\b|waline-pageview|pageview-loading|setTimeout|@waline|comments\.example|id="waline"|article-comments/);
});

test('接受空目录，保留真实 404、标签跳转、静态片段和二进制资源，排除正式站配置', t => {
  const { source, dest } = fixture(t);
  fs.mkdirSync(dest);
  const data = Buffer.from([0, 255, 12]);
  const fragment = '<h1>字体说明</h1>';
  const alias = '<HEAD><meta content="index" name="robots"><meta http-equiv="refresh" content="0;url=/tags/a/"></HEAD>';
  fs.writeFileSync(path.join(source, 'tag.html'), alias);
  fs.writeFileSync(path.join(source, 'readme.html'), fragment);
  fs.writeFileSync(path.join(source, 'avatar.webp'), data);
  fs.writeFileSync(path.join(source, 'robots.txt'), 'Allow: /');
  fs.mkdirSync(path.join(source, '.private'));
  for (const file of ['CNAME', 'vercel.json', '.env', '.private/file.txt', 'baidu_urls.txt',
    'baidu_verify_codeva-example.html', 'sitemap.xml', 'baidusitemap.xml', 'build.log']) {
    fs.writeFileSync(path.join(source, file), '不应复制');
  }
  const result = preparePreview(source, dest);
  const files = fs.readdirSync(dest).sort();
  assert.deepEqual(files, ['404.html', 'avatar.webp', 'index.html', 'readme.html', 'robots.txt', 'tag.html']);
  assert.deepEqual(result, { files: files.length, bytes: files.reduce((n, f) => n + fs.statSync(path.join(dest, f)).size, 0) });
  for (const file of ['index.html', '404.html', 'tag.html']) {
    const html = fs.readFileSync(path.join(dest, file), 'utf8');
    assert.equal(html.match(/name="robots"/g).length, 1);
    assert.match(html, /content="noindex, nofollow"/);
  }
  assert.match(fs.readFileSync(path.join(dest, 'tag.html'), 'utf8'), /0;url=\/tags\/a\//);
  assert.match(fs.readFileSync(path.join(dest, '404.html'), 'utf8'), /<body>404<\/body>/);
  assert.deepEqual(fs.readFileSync(path.join(dest, 'avatar.webp')), data);
  assert.equal(fs.readFileSync(path.join(dest, 'readme.html'), 'utf8'), fragment);
  assert.equal(fs.readFileSync(path.join(dest, 'robots.txt'), 'utf8'), 'User-agent: *\nDisallow: /\n');
  assert.equal(fs.readFileSync(path.join(source, 'robots.txt'), 'utf8'), 'Allow: /');
});

test('统计或评论脚本移出边界、标记错配或跨过正文时拒绝生成', t => {
  const { source, dest } = fixture(t);
  for (const html of [
    '<script src="/_vercel/speed-insights/script.js"></script>',
    '<script src="/_vercel/insights/script.js">',
    '<script type="module">import("@waline/client");</script>',
    '<span class="waline-pageview-count"></span>',
    '<!-- production-only:comments --><p>留言</p><!-- /production-only:analytics -->',
    '<!-- production-only:comments --><div id="article-content">正文</div><!-- /production-only:comments -->',
    '<div id="article-content"><!-- production-only:comments -->正文<!-- /production-only:comments --></div>',
    '<!-- production-only:comments --><!-- /production-only:comments -->'.repeat(2),
  ]) {
    fs.writeFileSync(path.join(source, 'post.html'), html);
    assert.throws(() => preparePreview(source, dest), /正式站/);
    assert.equal(fs.existsSync(dest), false);
  }
  fs.writeFileSync(path.join(source, 'post.html'), '<p>正文</p>');
  fs.writeFileSync(path.join(source, 'site.js'), 'fetch("https://victor-waline.vercel.app")');
  assert.throws(() => preparePreview(source, dest), /正式站/);
  assert.equal(fs.existsSync(dest), false);
});

test('缺少独立 404 或出现可执行文件时拒绝生成', t => {
  const { source, dest } = fixture(t);
  fs.writeFileSync(path.join(source, '404.html'), '<body>首页</body>');
  assert.throws(() => preparePreview(source, dest), /404/);
  fs.writeFileSync(path.join(source, 'run.php'), 'example');
  assert.throws(() => preparePreview(source, dest), /静态文件/);
  assert.equal(fs.existsSync(dest), false);
});

test('源、目标目录不能重叠，不覆盖已存在的文件', t => {
  const { root, source, dest } = fixture(t);
  for (const target of [source, root, path.join(source, 'unused/../preview')]) {
    assert.throws(() => preparePreview(source, target), /重叠/);
  }
  fs.mkdirSync(dest);
  fs.writeFileSync(path.join(dest, '.keep'), '保留');
  assert.throws(() => preparePreview(source, dest), /必须为空/);
  assert.equal(fs.readFileSync(path.join(dest, '.keep'), 'utf8'), '保留');
});

test('拒绝输入、输出路径和静态目录中的符号链接', t => {
  const { root, source, dest } = fixture(t);
  const link = path.join(root, 'link');
  fs.symlinkSync(source, link, 'dir');
  assert.throws(() => preparePreview(link, dest), /符号链接/);
  assert.throws(() => preparePreview(source, path.join(link, 'preview')), /符号链接/);
  fs.symlinkSync(path.join(source, 'index.html'), path.join(source, 'linked.html'));
  assert.throws(() => preparePreview(source, dest), /符号链接/);
  assert.equal(fs.existsSync(dest), false);
});
