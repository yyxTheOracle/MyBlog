'use strict';

const { spawnSync } = require('node:child_process');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const yaml = require('js-yaml');
const { preparePreview } = require('./ecs-preview.cjs');
const { prepareProduction } = require('./ecs-production.cjs');

const marker = 'blog-release.txt';
const releasePattern = /^[a-f0-9]{32}$/;
const digestPattern = /^[a-f0-9]{64}$/;
const vercelAlias = 'yyx-the-oracle-github-io-g1lc.vercel.app';
const repo = 'git@github.com:yyxTheOracle/yyxTheOracle.github.io.git';
const sshArgs = ['-T', '-F', path.join(os.homedir(), '.ssh', 'victor-blog.conf'), 'shanghai-blog'];

// 直接执行参数数组。归档文件通过标准输入传给 SSH，避免把整份站点读进内存。
function run(command, args, { cwd, stdin, capture = false, env } = {}) {
  const fd = stdin ? fs.openSync(stdin, 'r') : undefined;
  try {
    const result = spawnSync(command, args, {
      cwd, encoding: 'utf8', timeout: 300_000, killSignal: 'SIGKILL',
      stdio: [fd ?? 'ignore', capture ? 'pipe' : 'inherit', 'inherit'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env },
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(command + ' 失败，退出状态 ' + (result.status ?? result.signal));
    return result.stdout;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

// 只操作 .deploy_git 的 main，校验固定远端，避免把源码仓库或其他项目当作正式站。
function staticRepository(root, execute) {
  const cwd = path.join(root, '.deploy_git');
  if (!fs.lstatSync(cwd, { throwIfNoEntry: false })?.isDirectory() || !fs.existsSync(path.join(cwd, '.git'))) {
    throw new Error('请先将静态仓库 main 克隆到 .deploy_git');
  }
  // 所有 Git 检查均限定在独立的静态仓库。
  const git = (...args) => execute('git', args, { cwd, capture: true });
  // 读取明确指定的 main，远端不存在该分支时由 ls-remote 返回非零。
  const remoteHead = () => git('ls-remote', '--exit-code', repo, 'refs/heads/main').split(/\s/)[0];
  if (git('branch', '--show-current').trim() !== 'main' || git('status', '--porcelain').trim()) {
    throw new Error('请确认 .deploy_git 位于 main 且工作区干净');
  }
  return { cwd, git, remoteHead };
}

// 正常发布将版本号写入刚构建的 public，演练只在独立的临时副本写入。
function buildPreview(root, id, directory, dryRun) {
  const source = path.join(root, 'public');
  if (!fs.lstatSync(source, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('public 缺失或指向其他目录，请先构建');
  }
  if (!dryRun) fs.writeFileSync(path.join(source, marker), id + '\n', { flag: 'wx' });
  preparePreview(source, directory);
  if (dryRun) fs.writeFileSync(path.join(directory, marker), id + '\n');
}

// 共用压缩和传输步骤。正式包必须来自已推送的静态提交，始终走独立的 SSH 账号。
async function stage(root, id, execute, { dryRun = false, wwwSsh } = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'victor-blog-'));
  const directory = path.join(temp, wwwSsh ? 'www' : 'preview');
  const archive = directory + '.tgz';
  try {
    if (wwwSsh) {
      const { cwd, remoteHead } = staticRepository(root, execute);
      const result = prepareProduction(cwd, directory);
      if (result.release !== id || result.commit !== remoteHead()) {
        throw new Error('上海正式包与目标版本或静态仓库远端 main 不符');
      }
    } else {
      buildPreview(root, id, directory, dryRun);
    }
    execute('tar', ['-czf', archive, '-C', directory, '.'], { env: { COPYFILE_DISABLE: '1' } });
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(archive)) hash.update(chunk);
    const sha = hash.digest('hex');
    if (!dryRun) execute('ssh', [...(wwwSsh ?? sshArgs), 'stage', sha], { stdin: archive });
    return sha;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

// Hexo 按配置中的 URL 强推，.deploy_git 可以没有 origin。推送前拒绝错仓、脏目录和缺失的远端历史。
function publish(root, id, execute) {
  const config = yaml.load(fs.readFileSync(path.join(root, '_config.yml'), 'utf8'));
  const target = config?.deploy?.[0];
  if (config?.deploy?.length !== 1 || target?.type !== 'git' || target.repo !== repo || target.branch !== 'main') {
    throw new Error('发布配置与静态仓库 main 不符，已停止强推');
  }
  const { git, remoteHead } = staticRepository(root, execute);
  const before = remoteHead();
  if (before !== git('rev-parse', 'HEAD').trim()) {
    try {
      git('merge-base', '--is-ancestor', before, 'HEAD');
    } catch (error) {
      throw new Error('无法确认本地包含远端 main 的全部提交，停止强推。请先检查 .deploy_git 的历史', { cause: error });
    }
  }
  execute(path.join(root, 'node_modules/.bin/hexo'), ['deploy'], { cwd: root });
  if (git('branch', '--show-current').trim() !== 'main' || git('show', 'HEAD:' + marker) !== id + '\n'
      || git('rev-parse', 'HEAD').trim() !== remoteHead()) {
    throw new Error('静态仓库本地版本号或远端 main 提交与本次发布不符');
  }
}

// 只接受目标域名直接返回的完整版本文件。CDN 旧缓存、重定向和自定义 404 都不能触发切换。
async function waitForRelease(host, id, { timeout = 180_000, interval = 3_000, request = fetch } = {}) {
  const url = 'https://' + host + '/' + marker + '?release=' + id;
  const deadline = Date.now() + timeout;
  let reason;
  do {
    try {
      const response = await request(url, {
        cache: 'no-store', redirect: 'error',
        signal: AbortSignal.timeout(Math.max(1, Math.min(8_000, deadline - Date.now()))),
      });
      const body = await response.text();
      if (response.status === 200 && body === id + '\n') return;
      reason = response.status === 200 ? '版本不匹配' : 'HTTP ' + response.status;
    } catch (error) {
      reason = error.message;
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await sleep(Math.min(interval, remaining));
  } while (Date.now() < deadline);
  throw new Error(host + ' 版本确认超时，最后一次检查为 ' + reason);
}

// 定向访问 ESA，保留 www 的 Host、SNI 和证书校验。带版本参数的请求绕过首页缓存。
function readHomepage(execute, query = '') {
  const host = 'www.victoryeah.com';
  const response = execute('curl', [
    '-q', '--silent', '--show-error', '--max-time', '10', '--noproxy', '*', '--compressed',
    '--connect-to', host + ':443:' + host + '.a1.initxb.com:443',
    '--write-out', '\\n%{response_code} %header{server} %header{x-blog-origin} %header{x-site-cache-status} %header{age}',
    'https://' + host + '/' + query,
  ], { capture: true });
  const end = response.lastIndexOf('\n');
  const [status, server, origin, cache, age] = response.slice(end + 1).split(' ');
  if (end < 1 || status !== '200' || server !== 'ESA' || origin !== 'shanghai-www') {
    throw new Error('未取得上海正式首页，请检查 ESA 路由、响应状态和 curl 版本');
  }
  return { html: response.slice(0, end), cache, age: Number(age) };
}

// 仅在本次命中的节点仍返回旧首页时等待。其他节点按各自的 300 秒 TTL 更新，无需云密钥。
async function refreshHomepage(id, execute, log, delay = sleep) {
  const source = readHomepage(execute, '?release=' + id);
  if (source.cache !== 'DYNAMIC') throw new Error('参照首页未绕过缓存');
  let page = readHomepage(execute);
  if (page.html !== source.html) {
    const age = Number.isFinite(page.age) ? Math.max(0, Math.min(300, page.age)) : 0;
    log('ESA 仍返回旧首页，' + (301 - age) + ' 秒后重新获取');
    await delay((301 - age) * 1000);
    page = readHomepage(execute);
  }
  if (page.html !== source.html) throw new Error('缓存到期后首页仍未更新');
  if (!['HIT', 'MISS', 'REVALIDATED', 'EXPIRED'].includes(page.cache)) {
    throw new Error('首页内容一致，但未确认边缘缓存生效');
  }
  log('本次访问的 ESA 节点首页与上海源站一致，缓存状态 ' + page.cache);
}

// 只认可正式接收器的目录和版本行，首发前两项均为横杠。误连测试账号时在推送前停止。
function wwwStatus(execute, wwwSsh) {
  const result = execute('ssh', [...wwwSsh, 'status'], { capture: true });
  const live = result.match(/^live=(?:-|\/srv\/blog\/www\/releases\/([a-f0-9]{64}))$/m);
  const release = result.match(/^live_id=(?:-|([a-f0-9]{32}))$/m);
  if (!live || !release || Boolean(live[1]) !== Boolean(release[1])) {
    throw new Error('上海正式站状态异常，请核对账号、目录和版本');
  }
  return { sha: live[1], id: release[1] };
}

// 只有无参数调用会发布新版本。恢复时复用暂存摘要，单站同步时只读取已发布的静态提交。
function parseOptions(args) {
  const [mode, first, second, third] = args;
  if (!args.length) return { publishNew: true };
  if (mode === '--dry-run' && args.length === 1) return { dryRun: true };
  if (args.length === 2 && releasePattern.test(first)) {
    if (mode === '--verify-only') return { verifyOnly: true, id: first };
    if (mode === '--sync-www') return { wwwOnly: true, id: first };
  }
  if (digestPattern.test(first) && releasePattern.test(second)) {
    if (mode === '--resume-www' && args.length === 3) return { wwwOnly: true, wwwSha: first, id: second };
    if (mode === '--resume' && (args.length === 3 || (args.length === 4 && digestPattern.test(third)))) {
      return { previewSha: first, id: second, wwwSha: third };
    }
  }
  throw new Error('用法 node tools/deploy.cjs [--dry-run | --verify-only <版本号> | --resume <测试摘要> <版本号> [正式摘要] | --sync-www <版本号> | --resume-www <正式摘要> <版本号>]');
}

// 有独立的正式站 SSH 配置才同步上海正式目录。任何切换都先确认 Vercel 上的发布版本。
async function deploy(args, {
  root = path.resolve(__dirname, '..'), execute = run, verify = waitForRelease, log = console.log,
  vercelCheck = process.env.BLOG_VERCEL_CHECK ?? 'www',
  wwwConfig = path.join(os.homedir(), '.ssh', 'victor-blog-www.conf'),
} = {}) {
  const options = parseOptions(args);
  const { wwwOnly, dryRun } = options;
  const config = fs.lstatSync(wwwConfig, { throwIfNoEntry: false });
  if (config && !config.isFile()) throw new Error('上海正式站 SSH 配置必须是独立的普通文件');
  const wwwSsh = config && ['-T', '-F', wwwConfig, 'shanghai-blog-www'];
  if ((wwwOnly || options.wwwSha) && !wwwSsh) throw new Error('缺少上海正式站 SSH 配置');
  // 分流后 www 可能指向上海旧版。独立校验只允许该项目的生产别名，失败时不回退到 www。
  if (vercelCheck !== 'www' && vercelCheck !== 'alias') throw new Error('BLOG_VERCEL_CHECK 只能为 www 或 alias');
  const host = wwwSsh || vercelCheck === 'alias' ? vercelAlias : 'www.victoryeah.com';
  const id = options.id ?? randomBytes(16).toString('hex');
  // 直接用 node 预演线上版本校验，在创建版本文件、归档或连接 SSH 之前返回。
  if (options.verifyOnly) {
    await verify(host, id, { timeout: 10_000 });
    return log('只读校验通过，' + host + ' 版本 ' + id);
  }

  let { previewSha, wwwSha } = options;
  let phase = '上海正式站预检';
  try {
    if (wwwSsh && !dryRun) {
      const current = wwwStatus(execute, wwwSsh);
      // 相同版本重复打包的时间戳可能不同。复用现有摘要，保留真正的上一版供回退。
      if (current.id === id) {
        if (wwwSha && wwwSha !== current.sha) throw new Error('同一版本的正式包摘要不一致');
        wwwSha = current.sha;
      }
    }
    if (options.publishNew || dryRun) {
      phase = dryRun ? '本地打包' : 'ECS 暂存';
      log(phase + '，版本 ' + id);
      previewSha = await stage(root, id, execute, { dryRun });
      if (dryRun) return log('测试副本本地打包通过，未上传或发布。SHA-256 ' + previewSha);
      log('ECS 测试站已暂存，SHA-256 ' + previewSha);
      phase = 'Hexo 发布及静态仓库校验';
      log(phase);
      publish(root, id, execute);
    }
    if (wwwSsh && !wwwSha) {
      phase = '上海正式站打包及暂存';
      log(phase + '，版本 ' + id);
      wwwSha = await stage(root, id, execute, { wwwSsh });
      log('上海正式站已暂存，SHA-256 ' + wwwSha);
    }
    phase = '等待 Vercel 正式站';
    log(phase + ' ' + host + '，版本 ' + id);
    await verify(host, id);
    if (wwwSsh) {
      phase = '上海正式站切换';
      log(phase);
      execute('ssh', [...wwwSsh, 'activate', wwwSha, id]);
      phase = '上海正式站目录校验';
      const live = wwwStatus(execute, wwwSsh);
      if (live.sha !== wwwSha || live.id !== id) throw new Error('生效摘要或版本与目标不符');
      log('上海正式目录已确认版本 ' + id + '，SHA-256 ' + wwwSha);
      if (wwwOnly) return;
    }
    phase = 'ECS 切换';
    log(phase);
    // 服务端核对暂存包内的版本号，避免恢复时误用另一份归档的摘要。
    execute('ssh', [...sshArgs, 'activate', previewSha, id]);
    phase = '测试站版本校验';
    log(phase);
    await verify('test.victoryeah.com', id);
    if (wwwSsh) {
      // 两端已经发布，缓存检查异常时单独提示，避免误导用户重复推送或切换目录。
      try {
        await refreshHomepage(id, execute, log);
      } catch (error) {
        return log('警告：版本 ' + id + ' 已发布，ESA 首页复核异常，' + error.message
          + '。请仅按 URL 刷新 https://www.victoryeah.com/，无需重新发布。');
      }
    }
    log((wwwSsh ? 'Vercel、上海正式目录和测试站均已确认版本 ' : '两个站点均已确认版本 ') + id);
  } catch (error) {
    const prefix = host === vercelAlias ? 'BLOG_VERCEL_CHECK=alias ' : '';
    let retry = '';
    if (wwwOnly && wwwSha) {
      retry = '\n核对上海正式站状态后可重试 node tools/deploy.cjs --resume-www ' + wwwSha + ' ' + id;
    } else if (previewSha && !dryRun) {
      retry = '\n确认正式站已发布，且摘要与版本号来自同一次暂存后，无需重复推送。运行 ' + prefix
        + 'node tools/deploy.cjs --resume ' + previewSha + ' ' + id + (wwwSha ? ' ' + wwwSha : '');
    }
    throw new Error('[' + phase + '] ' + error.message + retry, { cause: error });
  }
}

module.exports = { deploy, waitForRelease, refreshHomepage, run };

if (require.main === module) {
  deploy(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
