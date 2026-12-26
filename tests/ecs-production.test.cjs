const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { prepareProduction } = require('../tools/ecs-production.cjs');

const analytics = '<!-- production-only:analytics --><script src="/_vercel/insights/script.js"></script><!-- /production-only:analytics -->';
const page = '<head></head><body><footer><a href="https://beian.miit.gov.cn/">沪ICP备2026072427号-1</a></footer>' + analytics + '</body>';
const article = page.replace('</head>', '<link rel="canonical" href="https://www.victoryeah.com/post/example/"></head>')
  .replace('<footer>', '<span class="waline-pageview-count" data-path="/post/123abc.html"></span>' +
    '<div id="waline"></div><script>init({serverURL: "https://victor-waline.vercel.app",path: "/post/123abc.html"})</script><footer>');

// 新建离线静态仓库，避免测试读取实际博客、调用本机 Git 钩子或使用个人身份信息。
function fixture(t, overrides = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ecs-production-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, 'repo');
  const dest = path.join(root, 'site');
  fs.mkdirSync(repo);
  // 测试 Git 仅在该临时目录里运行，不读取全局配置。
  const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
    cwd: repo, env: { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1' },
  });
  git('init', '-q');
  const files = {
    'index.html': page, '404.html': page.replace('</head>', '<meta name="robots" content="noindex"></head>'),
    'post/example/index.html': article, 'robots.txt': 'User-agent: *\nAllow: /\n',
    'blog-release.txt': 'a'.repeat(32) + '\n', 'search-index.json': '[]', 'atom.xml': '<feed/>',
    'sitemap.xml': '<urlset/>', 'baidusitemap.xml': '<urlset/>', 'baidu_verify_demo.html': 'verification',
    'CNAME': 'example.org', 'vercel.json': '{}', 'baidu_urls.txt': 'internal', ...overrides,
  };
  for (const [name, data] of Object.entries(files)) {
    if (data === null) continue;
    const file = path.join(repo, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  }
  git('add', '.');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.org', 'commit', '-qm', 'fixture');
  return { repo, dest, files };
}

test('只去掉 Vercel 统计与平台文件，保留正式 SEO、备案号、评论和阅读量', t => {
  const { repo, dest, files } = fixture(t);
  fs.writeFileSync(path.join(repo, 'untracked.txt'), 'unpublished');
  const result = prepareProduction(repo, dest);
  assert.equal(result.posts, 1);
  assert.equal(result.files, 10);
  assert.equal(result.release, 'a'.repeat(32));
  for (const [name, data] of Object.entries(files)) {
    const target = path.join(dest, name);
    if (['CNAME', 'vercel.json', 'baidu_urls.txt'].includes(name)) assert.ok(!fs.existsSync(target));
    else assert.equal(fs.readFileSync(target, 'utf8'), data.replace(analytics, ''));
    assert.equal(fs.readFileSync(path.join(repo, name), 'utf8'), data);
  }
  assert.ok(!fs.existsSync(path.join(dest, 'untracked.txt')));
  assert.throws(() => prepareProduction(repo, dest), /全新目录/);
  assert.throws(() => prepareProduction(repo, path.join(repo, 'nested')), /全新目录/);
});

test('拒绝测试站 robots、noindex、缺失的正式文件及意外脚本', t => {
  for (const [changes, error] of [
    [{ 'robots.txt': 'User-agent: *\nDisallow: /' }, /robots/],
    [{ 'index.html': page.replace('</head>', '<meta name="robots" content="noindex"></head>') }, /禁止收录/],
    [{ 'index.html': page.replace('沪ICP备', '缺少') }, /ICP/],
    [{ 'index.html': page.replace(analytics, analytics + analytics) }, /残留/],
    [{ 'js/page.js': 'fetch("/_vercel/insights/")' }, /残留/],
    [{ 'post/example/index.html': article.replace('path: "/post/123abc', 'path: "/post/123456') }, /Waline/],
    [{ 'sitemap.xml': null }, /缺少正式站文件/],
    [{ 'blog-release.txt': 'old' }, /版本号/],
    [{ 'assets/app.php': 'unexpected' }, /意外文件/],
  ]) {
    const { repo, dest } = fixture(t, changes);
    assert.throws(() => prepareProduction(repo, dest), error);
    assert.ok(!fs.existsSync(dest));
  }
});

test('拒绝输入、输出链接及静态提交之外的内容变更', t => {
  const { repo, dest } = fixture(t);
  fs.symlinkSync(repo, dest, 'dir');
  assert.throws(() => prepareProduction(dest, dest + '-new'), /符号链接/);
  assert.throws(() => prepareProduction(repo, path.join(dest, 'new')), /符号链接/);
  const file = path.join(repo, 'index.html');
  fs.writeFileSync(file, page + '本地修改');
  assert.throws(() => prepareProduction(repo, dest + '-new'), /不一致/);
  fs.renameSync(file, file + '.bak');
  fs.symlinkSync(file + '.bak', file);
  assert.throws(() => prepareProduction(repo, dest + '-new'), /链接/);
});
