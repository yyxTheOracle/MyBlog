'use strict';

const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const staticFile = /\.(?:html?|css|m?js|json|xml|txt|md|svg|ico|png|jpe?g|gif|webp|avif|woff2?|mp4|webm|lrc)$/i;
const excluded = new Set(['CNAME', 'vercel.json', 'baidu_urls.txt']);
const required = ['index.html', '404.html', 'robots.txt', 'blog-release.txt', 'search-index.json',
  'atom.xml', 'sitemap.xml', 'baidusitemap.xml'];

// 不跟随工作目录或输出父目录中的软链接，兼容 macOS 自带的临时目录别名。
function checkedDirectory(directory) {
  const absolute = path.resolve(directory);
  const real = fs.realpathSync(absolute);
  const systemAlias = process.platform === 'darwin' && /^\/(tmp|var)(\/|$)/.test(absolute) && real === '/private' + absolute;
  if (real !== absolute && !systemAlias) throw new Error('目录含有符号链接');
  return real;
}

// 从静态仓库的固定提交取清单。只读本地普通文件，逐个对照 Git 对象，避免夹带未发布的改动。
function releaseFiles(repo, commit) {
  const tree = execFileSync('git', ['ls-tree', '-rz', commit], { cwd: repo, encoding: 'utf8' });
  const files = new Map();
  for (const entry of tree.split('\0').filter(Boolean)) {
    const match = /^100644 blob ([a-f0-9]{40})\t([^\\\x00-\x1f]+)$/.exec(entry);
    if (!match || /(^|\/)\./.test(match[2]) || path.isAbsolute(match[2])) {
      throw new Error('静态仓库中存在链接、隐藏文件或非法路径');
    }
    const [, id, file] = match;
    if (excluded.has(file)) continue;
    if (!staticFile.test(file) || file.startsWith('_vercel/')) throw new Error('意外文件 ' + file);
    const input = path.join(repo, file);
    if (fs.realpathSync(input) !== input || !fs.lstatSync(input).isFile()) throw new Error('拒绝链接 ' + file);
    const data = fs.readFileSync(input);
    // 匹配该静态仓库现有的 Git blob 格式，不使用文件修改时间判断版本。
    const hash = createHash('sha1').update('blob ' + data.length + '\0').update(data).digest('hex');
    if (hash !== id) throw new Error('文件与静态提交不一致 ' + file);
    files.set(file, data);
  }
  return files;
}

// 只裁掉页尾的 Vercel 统计脚本。文章、阅读量和评论使用原模板，禁止把测试页当成正式页。
function productionHtml(html, file, paths) {
  if (file === 'fonts/README.html' || /^baidu_verify_[^/]+\.html$/.test(file)) return html;
  if (file.startsWith('tags/') && /<meta http-equiv="refresh"/i.test(html)) return html;
  const analytics = /<!-- production-only:analytics -->(?:\s*<script\b[^>]*>[^<]*<\/script>)+\s*<!-- \/production-only:analytics -->/;
  const block = html.match(analytics);
  if (!block || !html.slice(0, block.index).includes('</footer>') || !html.slice(block.index).includes('</body>')) {
    throw new Error('Vercel 统计区块边界异常 ' + file);
  }
  const clean = html.replace(analytics, '');
  if (!/<a\b[^>]*href="https:\/\/beian\.miit\.gov\.cn\/"[^>]*>沪ICP备2026072427号-1<\/a>/.test(clean)) {
    throw new Error('缺少 ICP 备案链接 ' + file);
  }
  if (file !== '404.html' && /<meta\b[^>]*noindex/i.test(clean)) throw new Error('正式页面禁止收录 ' + file);
  if (file.startsWith('post/')) {
    const canonical = 'https://www.victoryeah.com/' + file.replace(/index\.html$/, '');
    const id = clean.match(/class="waline-pageview-count" data-path="(\/post\/[a-f0-9]+\.html)"/)?.[1];
    if (!clean.includes('<link rel="canonical" href="' + canonical + '">') || !id || paths.has(id)
      || !clean.includes('id="waline"') || !clean.includes('serverURL: "https://victor-waline.vercel.app"')
      || !clean.includes('path: "' + id + '"')) throw new Error('文章 canonical 或 Waline 标识异常 ' + file);
    paths.add(id);
  }
  return clean;
}

// 所有检查完成后才创建全新目录。只生成待审副本，不连接服务器、不接触测试站接收流程。
function prepareProduction(repoDir, destDir) {
  const repo = checkedDirectory(repoDir);
  if (!fs.lstatSync(path.join(repo, '.git')).isDirectory()) throw new Error('需要独立的静态仓库');
  const target = path.resolve(destDir);
  const dest = path.join(checkedDirectory(path.dirname(target)), path.basename(target));
  if (dest === repo || dest.startsWith(repo + path.sep) || fs.existsSync(dest)) {
    throw new Error('输出必须是静态仓库之外的全新目录');
  }
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  const files = releaseFiles(repo, commit);
  for (const file of required) {
    if (!files.get(file)?.length) throw new Error('缺少正式站文件 ' + file);
  }
  const release = files.get('blog-release.txt').toString();
  if (!/^[a-f0-9]{32}\n$/.test(release)) throw new Error('版本号异常');
  const robots = files.get('robots.txt').toString();
  if (!/^Allow:\s*\/\s*$/mi.test(robots) || /^Disallow:\s*\/\s*$/mi.test(robots)) {
    throw new Error('robots.txt 未允许正式站抓取');
  }
  const paths = new Set();
  for (const [file, data] of files) {
    if (!/\.(?:html?|m?js)$/i.test(file)) continue;
    const text = /\.html?$/i.test(file) ? productionHtml(data.toString(), file, paths) : data.toString();
    if (/production-only:analytics|\/_vercel\//.test(text)) throw new Error('残留 Vercel 统计 ' + file);
    files.set(file, text);
  }
  if (!paths.size) throw new Error('没有可用的正式文章');
  fs.mkdirSync(dest);
  for (const [file, data] of files) {
    const output = path.join(dest, file);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, data, { flag: 'wx' });
  }
  return { commit, release: release.trim(), files: files.size, posts: paths.size };
}

module.exports = { prepareProduction };

if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw new Error('用法 node tools/ecs-production.cjs <全新输出目录>');
    console.log('已生成上海正式站本地副本，未上传', prepareProduction(path.resolve(__dirname, '../.deploy_git'), process.argv[2]));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
