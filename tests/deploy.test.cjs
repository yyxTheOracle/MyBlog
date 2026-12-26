const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { deploy, run, waitForRelease, refreshHomepage } = require('../tools/deploy.cjs');

const site = 'www.victoryeah.com';
const alias = 'yyx-the-oracle-github-io-g1lc.vercel.app';
const preview = 'test.victoryeah.com';
const repo = 'git@github.com:yyxTheOracle/yyxTheOracle.github.io.git';

// 只执行本地 tar，Git、Hexo、SSH 和 HTTPS 都由记录调用顺序的替身接管。
function fixture(t, failure) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'public'));
  fs.mkdirSync(path.join(root, '.deploy_git/.git'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, '../_config.yml'), path.join(root, '_config.yml'));
  fs.writeFileSync(path.join(root, 'public/index.html'), '<head></head>首页');
  fs.writeFileSync(path.join(root, 'public/404.html'), '<head></head>404');
  const logs = [];
  const state = {
    root, marker: path.join(root, 'public/blog-release.txt'), events: [], logs, log: logs.push.bind(logs),
    vercelCheck: 'www', wwwConfig: path.join(root, 'victor-blog-www.conf'),
  };

  // 解包后读取版本，验证传输的是实际预览归档，且摘要与发送的字节完全一致。
  state.execute = (command, args, options) => {
    if (command === 'tar') {
      state.events.push('tar');
      assert.equal(options.env.COPYFILE_DISABLE, '1');
      run(command, args, options);
      state.archive = args[1];
      state.sha = createHash('sha256').update(fs.readFileSync(state.archive)).digest('hex');
      state.id = run('tar', ['-xOzf', state.archive, './blog-release.txt'], { capture: true }).trimEnd();
      assert.match(state.id, /^[a-f0-9]{32}$/);
      return;
    }
    if (command === 'ssh') {
      const [action, sha, ...versions] = args.slice(4);
      state.events.push(action);
      assert.deepEqual(args.slice(0, 4), ['-T', '-F', path.join(os.homedir(), '.ssh/victor-blog.conf'), 'shanghai-blog']);
      assert.equal(sha, state.sha);
      if (action === 'stage') {
        assert.deepEqual(versions, []);
        assert.equal(options.stdin, state.archive);
      } else {
        assert.equal(action, 'activate');
        assert.deepEqual(versions, [state.id]);
        assert.equal(options?.stdin, undefined);
        if (state.stagedId && state.stagedId !== versions[0]) throw new Error('归档版本不匹配');
      }
      if (failure === action) throw new Error('SSH 失败');
      return;
    }
    if (command === 'git') {
      assert.equal(options.cwd, path.join(root, '.deploy_git'));
      if (args[0] === 'branch') return 'main\n';
      if (args[0] === 'status') return failure === 'dirty' ? ' M index.html\n' : '';
      if (args[0] === 'rev-parse') return state.commit ?? (state.pushed ? 'b'.repeat(40) : 'a'.repeat(40));
      if (args[0] === 'ls-remote') {
        state.events.push('main');
        assert.deepEqual(args.slice(1), ['--exit-code', repo, 'refs/heads/main']);
        const head = failure === 'diverged' ? 'c' : state.pushed && failure !== 'remote' ? 'b' : 'a';
        return (state.remote ?? state.commit ?? head.repeat(40)) + '\trefs/heads/main\n';
      }
      if (args[0] === 'merge-base' && failure === 'diverged') throw new Error('远端有新提交');
      if (args[0] === 'show') {
        assert.equal(args[1], 'HEAD:blog-release.txt');
        return failure === 'marker' ? '旧版本\n' : fs.readFileSync(state.marker, 'utf8');
      }
    }
    assert.equal(command, path.join(root, 'node_modules/.bin/hexo'));
    assert.deepEqual(args, ['deploy']);
    state.events.push('hexo');
    state.pushed = true;
    if (state.publishFixture) state.publishFixture(state.id);
  };
  // 模拟域名上的版本确认，确保收到的是刚才打包的版本号。
  state.verify = async (host, id) => {
    assert.equal(id, state.id);
    state.events.push(host);
    if (failure === host) throw new Error('超时');
  };
  return state;
}

// 用独立的本地 Git 提交实测正式包来源。SSH 和 Vercel 都只记录调用，不读取本机部署配置。
function wwwFixture(t, failure) {
  const state = fixture(t, failure);
  fs.writeFileSync(state.wwwConfig, '# test only\n');
  const cwd = path.join(state.root, '.deploy_git');
  // 将模拟 Hexo 推送产生的版本提交到临时仓库，禁用全局配置和 Git 钩子。
  state.publishFixture = id => {
    const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
      cwd, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: state.root, GIT_CONFIG_NOSYSTEM: '1' },
    });
    git('init', '-q', '-b', 'main');
    const page = '<body><footer><a href="https://beian.miit.gov.cn/">沪ICP备2026072427号-1</a></footer>'
      + '<!-- production-only:analytics --><script src="/_vercel/insights/script.js"></script><!-- /production-only:analytics --></body>';
    const post = '<link rel="canonical" href="https://www.victoryeah.com/post/example/">'
      + '<span class="waline-pageview-count" data-path="/post/abc.html"></span><div id="waline"></div>'
      + '<script>init({serverURL: "https://victor-waline.vercel.app", path: "/post/abc.html"})</script>' + page;
    fs.mkdirSync(path.join(cwd, 'post/example'), { recursive: true });
    for (const [file, data] of Object.entries({
      'index.html': page, '404.html': page, 'post/example/index.html': post,
      'blog-release.txt': id + '\n', 'robots.txt': 'User-agent: *\nAllow: /\n', 'search-index.json': '[]',
      'sitemap.xml': '<urlset/>', 'baidusitemap.xml': '<urlset/>', 'atom.xml': '<feed/>',
    })) fs.writeFileSync(path.join(cwd, file), data);
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.org', 'commit', '-qm', 'fixture');
    state.commit = git('rev-parse', 'HEAD').trim();
    state.id = id;
  };
  const execute = state.execute;
  // 检查独立 SSH 参数及归档内容，模拟首发、重复执行以及服务端状态异常。
  state.execute = (command, args, options) => {
    if (command === 'curl') {
      const url = args.at(-1);
      const source = url === 'https://' + site + '/?release=' + state.id;
      assert.ok(source || url === 'https://' + site + '/');
      assert.ok(args.includes(site + ':443:' + site + '.a1.initxb.com:443'));
      assert.ok(!args.includes('-k') && !args.includes('--insecure'));
      state.events.push(source ? 'origin-home' : 'edge-home');
      if (failure === 'edge-home') throw new Error('连接失败');
      return '首页\n200 ESA shanghai-www ' + (source ? 'DYNAMIC ' : 'HIT 26');
    }
    if (command === 'tar' && path.basename(args[1]) === 'www.tgz') {
      state.events.push('www-tar');
      run(command, args, options);
      state.wwwArchive = args[1];
      state.wwwSha = createHash('sha256').update(fs.readFileSync(args[1])).digest('hex');
      return;
    }
    if (command !== 'ssh' || args[3] !== 'shanghai-blog-www') return execute(command, args, options);
    assert.deepEqual(args.slice(0, 4), ['-T', '-F', state.wwwConfig, 'shanghai-blog-www']);
    const action = args[4];
    state.events.push('www-' + action);
    if (failure === 'www-' + action) throw new Error('正式站 SSH 失败');
    if (action === 'status') {
      assert.equal(args.length, 5);
      assert.equal(options.capture, true);
      if (failure === 'wrong-account') return 'live=/srv/blog/deploy/releases/test\nprevious=-\n';
      const live = state.live ? '/srv/blog/www/releases/' + state.live.sha : '-';
      return 'live=' + live + '\nprevious=-\nlive_id=' + (state.live?.id ?? '-') + '\nprevious_id=-\n';
    }
    if (action === 'stage') {
      assert.deepEqual(args.slice(5), [state.wwwSha]);
      assert.equal(options.stdin, state.wwwArchive);
      // 读取将要送入 SSH 的实际归档内容，确保未混入预览站产物。
      const read = file => run('tar', ['-xOzf', options.stdin, './' + file], { capture: true });
      assert.equal(read('blog-release.txt'), state.id + '\n');
      assert.match(read('robots.txt'), /Allow: \//);
      assert.doesNotMatch(read('index.html'), /_vercel|noindex/);
      assert.match(read('post/example/index.html'), /id="waline"/);
      return;
    }
    assert.equal(action, 'activate');
    assert.deepEqual(args.slice(5), [state.wwwSha, state.id]);
    state.live = { sha: failure === 'stale' ? 'e'.repeat(64) : state.wwwSha, id: state.id };
  };
  return state;
}

test('npm 发布只构建一次，先清理再检查图片', () => {
  const { scripts } = require('../package.json');
  assert.equal(scripts.predeploy, 'npm run clean && npm run build && npm run images:check');
  assert.equal(scripts.deploy, 'node tools/deploy.cjs');
});

test('归档先暂存，Hexo 推送与正式域名版本都通过才切换 ECS', async t => {
  const state = fixture(t);
  await deploy([], state);
  assert.deepEqual(state.events, ['tar', 'stage', 'main', 'hexo', 'main', site, 'activate', preview]);
  assert.equal(fs.readFileSync(state.marker, 'utf8'), state.id + '\n');
  assert.match(state.logs.at(-1), /两个站点均已确认版本/);
  assert.equal(fs.existsSync(state.archive), false);
});

test('本地演练只打包，保留已有 public 版本，不调用外部服务', async t => {
  const state = fixture(t);
  fs.writeFileSync(state.marker, '旧版本\n');
  await deploy(['--dry-run'], state);
  assert.deepEqual(state.events, ['tar']);
  assert.equal(fs.readFileSync(state.marker, 'utf8'), '旧版本\n');
  assert.equal(fs.existsSync(state.archive), false);
});

test('只读预演按选定入口核对现有版本，无需 public、不打包、不推送、不连接 ECS', async t => {
  for (const [vercelCheck, host] of [['www', site], ['alias', alias]]) {
    const state = fixture(t);
    state.id = 'c'.repeat(32);
    state.vercelCheck = vercelCheck;
    fs.renameSync(path.join(state.root, 'public'), path.join(state.root, 'backup'));
    await deploy(['--verify-only', state.id], state);
    assert.deepEqual(state.events, [host]);
    assert.ok(state.logs.at(-1).includes(host));
    assert.equal(fs.existsSync(state.marker), false);
  }
});

test('分流模式只更换 Vercel 校验入口，推送目标、激活顺序和测试域名不变', async t => {
  const state = fixture(t, site);
  state.vercelCheck = 'alias';
  await deploy([], state);
  assert.deepEqual(state.events, ['tar', 'stage', 'main', 'hexo', 'main', alias, 'activate', preview]);
});

test('独立入口失败不改查 www、不激活测试站，恢复命令保留独立入口', async t => {
  const state = fixture(t, alias);
  state.vercelCheck = 'alias';
  await assert.rejects(deploy([], state), /BLOG_VERCEL_CHECK=alias node tools\/deploy.cjs --resume/);
  assert.deepEqual(state.events, ['tar', 'stage', 'main', 'hexo', 'main', alias]);
  const retry = fixture(t);
  Object.assign(retry, { id: state.id, sha: state.sha, vercelCheck: 'alias' });
  await deploy(['--resume', state.sha, state.id], retry);
  assert.deepEqual(retry.events, [alias, 'activate', preview]);
});

test('不能通过环境参数指定任意校验地址，错误时不执行任何发布步骤', async t => {
  const state = fixture(t);
  state.vercelCheck = 'https://example.com';
  await assert.rejects(deploy([], state), /BLOG_VERCEL_CHECK/);
  assert.deepEqual(state.events, []);
  assert.equal(fs.existsSync(state.marker), false);
});

test('SSH 暂存失败即停止，不触发推送或切换', async t => {
  const state = fixture(t, 'stage');
  await assert.rejects(deploy([], state), /ECS 暂存.*SSH 失败/);
  assert.deepEqual(state.events, ['tar', 'stage']);
  assert.equal(fs.existsSync(state.archive), false);
});

test('静态仓库有未保存改动或远端独有提交时拒绝强推', async t => {
  for (const failure of ['dirty', 'diverged']) {
    const state = fixture(t, failure);
    await assert.rejects(deploy([], state), /Hexo 发布/);
    assert.ok(!state.events.includes('hexo'));
  }
});

test('发布目标被改为其他分支或静态仓库缺失时均不允许 Hexo 推送', async t => {
  const state = fixture(t);
  fs.writeFileSync(path.join(state.root, '_config.yml'), 'deploy: [{type: git, repo: "' + repo + '", branch: preview}]');
  await assert.rejects(deploy([], state), /发布配置与静态仓库 main 不符/);
  assert.ok(!state.events.includes('hexo'));
  const missing = fixture(t);
  fs.renameSync(path.join(missing.root, '.deploy_git'), path.join(missing.root, 'backup'));
  await assert.rejects(deploy([], missing), /请先将静态仓库 main 克隆/);
  assert.ok(!missing.events.includes('hexo'));
});

test('public 为符号链接时，在创建版本文件前停止', async t => {
  const state = fixture(t);
  const output = path.join(state.root, 'public');
  fs.renameSync(output, path.join(state.root, 'other'));
  fs.symlinkSync('other', output);
  await assert.rejects(deploy([], state), /public 缺失或指向其他目录/);
  assert.equal(fs.existsSync(state.marker), false);
  assert.deepEqual(state.events, []);
});

test('远端 main 或提交中的版本号不一致时不切换 ECS', async t => {
  for (const failure of ['remote', 'marker']) {
    const state = fixture(t, failure);
    await assert.rejects(deploy([], state), /本次发布不符/);
    assert.ok(!state.events.includes(site));
    assert.ok(!state.events.includes('activate'));
  }
});

test('正式站超时后只需重新确认版本并切换 ECS，恢复不依赖本地构建产物', async t => {
  const state = fixture(t, site);
  await assert.rejects(deploy([], state), /等待 Vercel 正式站.*超时\n.*node tools\/deploy.cjs --resume [a-f0-9]{64} [a-f0-9]{32}/);
  assert.equal(state.events.at(-1), site);
  const retry = fixture(t);
  retry.id = state.id;
  retry.sha = state.sha;
  await deploy(['--resume', state.sha, state.id], retry);
  assert.deepEqual(retry.events, [site, 'activate', preview]);
});

test('切换失败不校验测试站，测试站确认失败给出独立阶段提示', async t => {
  const state = fixture(t, 'activate');
  await assert.rejects(deploy([], state), /ECS 切换.*SSH 失败/);
  assert.equal(state.events.at(-1), 'activate');
  await assert.rejects(deploy([], fixture(t, preview)), /测试站版本校验.*超时/);
});

test('恢复时服务端拒绝归档和版本号不匹配的请求，客户端停止后续校验', async t => {
  const state = fixture(t);
  state.sha = 'a'.repeat(64);
  state.id = 'b'.repeat(32);
  state.stagedId = 'c'.repeat(32);
  await assert.rejects(deploy(['--resume', state.sha, state.id], state), /ECS 切换.*归档版本不匹配/);
  assert.deepEqual(state.events, [site, 'activate']);
});

test('非法参数不允许进入默认发布流程', async t => {
  const state = fixture(t);
  for (const args of [
    ['--dryrun'], ['--resume'], ['--resume', 'a'.repeat(64), 'b'.repeat(32) + ';'], ['--dry-run', 'extra'],
    ['--verify-only'], ['--verify-only', 'a'.repeat(32), '--resume'], ['--verify-only', 'a'.repeat(32) + '&x=1'],
    ['--sync-www'], ['--sync-www', '0'.repeat(32), 'extra'], ['--resume-www', 'a'.repeat(64)],
    ['--resume', 'a'.repeat(64), 'b'.repeat(32), 'invalid'],
  ]) {
    await assert.rejects(deploy(args, state), /用法/);
  }
  assert.deepEqual(state.events, []);
});

test('启用正式配置后依次确认 Vercel 独立别名、上海正式目录和测试站', async t => {
  const state = wwwFixture(t, site);
  await deploy([], state);
  assert.deepEqual(state.events, [
    'www-status', 'tar', 'stage', 'main', 'hexo', 'main', 'main', 'www-tar', 'www-stage',
    alias, 'www-activate', 'www-status', 'activate', preview, 'origin-home', 'edge-home',
  ]);
  assert.notEqual(state.sha, state.wwwSha);
  assert.equal(fs.existsSync(state.wwwArchive), false);
  assert.ok(state.logs.at(-1).includes(state.id));
});

test('命中旧首页时按剩余寿命等待，再次访问原网址，不能把带参数的结果当作缓存', async () => {
  const urls = [];
  const responses = ['新版\n200 ESA shanghai-www DYNAMIC ', '旧版\n200 ESA shanghai-www HIT 225',
    '新版\n200 ESA shanghai-www REVALIDATED 0'];
  const delays = [];
  await refreshHomepage('a'.repeat(32), (command, args) => {
    assert.equal(command, 'curl');
    urls.push(args.at(-1));
    return responses.shift();
  }, () => {}, async ms => delays.push(ms));
  assert.deepEqual(delays, [76_000]);
  const home = 'https://' + site + '/';
  assert.deepEqual(urls, [home + '?release=' + 'a'.repeat(32), home, home]);
});

test('拒绝误走 Vercel、未回源的参照页、错误响应及过期后仍未更新的首页', async () => {
  for (const result of ['200 Vercel shanghai-www DYNAMIC ', '200 ESA test DYNAMIC ',
    '200 ESA shanghai-www HIT 25', '525 ESA shanghai-www DYNAMIC ']) {
    await assert.rejects(refreshHomepage('a'.repeat(32), () => '首页\n' + result, () => {}));
  }
  let calls = 0;
  await assert.rejects(refreshHomepage('a'.repeat(32), () => ++calls === 1
    ? '新版\n200 ESA shanghai-www DYNAMIC ' : '旧版\n200 ESA shanghai-www HIT 300',
  () => {}, async () => {}), /仍未更新/);
  assert.equal(calls, 3);
});

test('边缘复核失败时明确告警，保留已发布状态，不触发重新发布', async t => {
  const state = wwwFixture(t, 'edge-home');
  await deploy([], state);
  assert.equal(state.events.filter(x => x === 'hexo').length, 1);
  assert.match(state.logs.at(-1), /已发布.*首页.*连接失败/);
});

test('单独同步上海正式站不依赖 public、不推送、不更新测试站，同版本不重复打包覆盖 previous', async t => {
  const state = wwwFixture(t);
  fs.renameSync(path.join(state.root, 'public'), path.join(state.root, 'backup'));
  state.publishFixture('2'.repeat(32));
  await deploy(['--sync-www', state.id], state);
  assert.deepEqual(state.events, ['www-status', 'main', 'www-tar', 'www-stage', alias, 'www-activate', 'www-status']);
  state.events = [];
  await deploy(['--sync-www', state.id], state);
  assert.deepEqual(state.events, ['www-status', alias, 'www-activate', 'www-status']);
  assert.equal(fs.existsSync(state.marker), false);
});

test('未配置正式站时拒绝显式同步、恢复和指向其他文件的软链接', async t => {
  const state = fixture(t);
  const id = 'a'.repeat(32);
  const digest = 'e'.repeat(64);
  for (const args of [['--sync-www', id], ['--resume-www', digest, id], ['--resume', digest, id, digest]]) {
    await assert.rejects(deploy(args, state), /缺少上海正式站 SSH 配置/);
  }
  fs.symlinkSync('_config.yml', state.wwwConfig);
  await assert.rejects(deploy([], state), /独立的普通文件/);
  assert.deepEqual(state.events, []);
});

test('正式账号预检失败阻止推送，已启用正式站的演练和只读校验仍不调用 SSH', async t => {
  for (const failure of ['www-status', 'wrong-account']) {
    const state = wwwFixture(t, failure);
    await assert.rejects(deploy([], state), /上海正式站预检/);
    assert.deepEqual(state.events, ['www-status']);
    assert.equal(fs.existsSync(state.marker), false);
    state.events = [];
    await deploy(['--dry-run'], state);
    await deploy(['--verify-only', state.id], state);
    assert.deepEqual(state.events, ['tar', alias]);
  }
});

test('上海正式包的版本或源提交不符，拒绝上传与激活', async t => {
  const state = wwwFixture(t);
  state.publishFixture('3'.repeat(32));
  await assert.rejects(deploy(['--sync-www', '4'.repeat(32)], state), /与目标版本或静态仓库远端/);
  state.remote = 'f'.repeat(40);
  await assert.rejects(deploy(['--sync-www', state.id], state), /与目标版本或静态仓库远端/);
  assert.deepEqual(state.events, ['www-status', 'www-status', 'main']);
});

test('独立别名超时不激活任一目录，恢复携带两个摘要并重新确认独立别名', async t => {
  const state = wwwFixture(t, alias);
  await assert.rejects(deploy([], state), error => error.message.endsWith(
    'BLOG_VERCEL_CHECK=alias node tools/deploy.cjs --resume ' + state.sha + ' ' + state.id + ' ' + state.wwwSha));
  assert.equal(state.events.at(-1), alias);
  assert.ok(!state.events.includes('activate') && !state.events.includes('www-activate'));
  const retry = wwwFixture(t, site);
  Object.assign(retry, { id: state.id, sha: state.sha, wwwSha: state.wwwSha });
  await deploy(['--resume', retry.sha, retry.id, retry.wwwSha], retry);
  assert.deepEqual(retry.events, ['www-status', alias, 'www-activate', 'www-status', 'activate', preview, 'origin-home', 'edge-home']);
});

test('已推送但上海正式站未暂存时可以从静态提交补传，只有确认正式版本后才更新测试站', async t => {
  const state = wwwFixture(t, 'www-stage');
  await assert.rejects(deploy([], state), error => error.message.includes('上海正式站打包及暂存')
    && error.message.endsWith('--resume ' + state.sha + ' ' + state.id));
  assert.equal(state.events.at(-1), 'www-stage');
  const retry = wwwFixture(t);
  retry.publishFixture(state.id);
  retry.sha = state.sha;
  await deploy(['--resume', state.sha, state.id], retry);
  assert.deepEqual(retry.events, [
    'www-status', 'main', 'www-tar', 'www-stage', alias, 'www-activate', 'www-status', 'activate', preview, 'origin-home', 'edge-home',
  ]);
  for (const failure of ['www-activate', 'stale']) {
    const failed = wwwFixture(t, failure);
    Object.assign(failed, { id: retry.id, wwwSha: retry.wwwSha });
    await assert.rejects(deploy(['--resume', retry.sha, retry.id, retry.wwwSha], failed), /上海正式站/);
    assert.ok(!failed.events.includes('activate'));
  }
});

test('上海正式目录核验失败即停止，仅恢复正式站时不调用 Hexo、测试站或 www', async t => {
  const state = wwwFixture(t, 'stale');
  state.publishFixture('a'.repeat(32));
  await assert.rejects(deploy(['--sync-www', state.id], state), error =>
    error.message.includes('上海正式站目录校验') && error.message.endsWith('--resume-www ' + state.wwwSha + ' ' + state.id));
  const retry = wwwFixture(t, site);
  Object.assign(retry, { id: state.id, wwwSha: state.wwwSha });
  await deploy(['--resume-www', retry.wwwSha, retry.id], retry);
  assert.deepEqual(retry.events, ['www-status', alias, 'www-activate', 'www-status']);
  retry.events = [];
  await assert.rejects(deploy(['--resume-www', 'f'.repeat(64), retry.id], retry), /同一版本的正式包摘要不一致/);
  assert.deepEqual(retry.events, ['www-status']);
});

test('域名校验重试网络故障、HTTP 错误和旧缓存，只接受完整版本文件', async () => {
  const id = 'f'.repeat(32);
  let calls = 0;
  // 同一 URL 依次出现网络失败、错误状态、错误正文，最后返回预期版本。
  const request = async (url, options) => {
    assert.equal(url, 'https://' + site + '/blog-release.txt?release=' + id);
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    if (++calls === 1) throw new Error('网络故障');
    if (calls === 2) return new Response(id + '\n', { status: 404 });
    if (calls === 3) return new Response(id + '\n其他内容');
    return new Response(id + '\n');
  };
  await waitForRelease(site, id, { request, timeout: 500, interval: 1 });
  assert.equal(calls, 4);
  await assert.rejects(waitForRelease(site, id, {
    timeout: 0, request: async () => new Response('旧版本\n'),
  }), /确认超时.*版本不匹配/);
});

test('标准输入按原始字节传输，子进程非零返回码阻止后续动作', () => {
  const bytes = run(process.execPath, ['-e', 'process.stdout.write(require("fs").readFileSync(0))'], {
    stdin: __filename, capture: true,
  });
  assert.equal(bytes, fs.readFileSync(__filename, 'utf8'));
  assert.throws(() => run(process.execPath, ['-e', 'process.exit(9)']), /退出状态 9/);
});
