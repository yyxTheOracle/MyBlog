const fs = require('node:fs');
const path = require('node:path');

const staticFile = /\.(?:html?|css|m?js|json|xml|txt|md|svg|ico|png|jpe?g|gif|webp|avif|woff2?|mp4|webm|lrc)$/i;
const excluded = /^(?:CNAME|vercel\.json|baidu_urls\.txt|baidu_verify_.*|(?:baidu)?sitemap.*\.xml(?:\.gz)?|.*\.log)$/i;
const productionCode = /\/_vercel\/|@vercel\/(?:analytics|speed-insights)|\bwaline\b|\bwindow\s*\.\s*(?:va|si)q?\b/i;
const noindex = '<meta name="robots" content="noindex, nofollow">';

// 逐级拒绝指向其他目录的链接。macOS 的标准临时目录本身有系统别名，先转为真实路径。
function checkedDirectory(directory) {
  const absolute = path.resolve(directory);
  let current = path.parse(absolute).root;
  for (const part of absolute.slice(current.length).split(path.sep)) {
    current = path.join(current, part);
    if (process.platform === 'darwin' && (current === '/tmp' || current === '/var')) {
      current = fs.realpathSync(current);
    }
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat && !stat.isDirectory()) throw new Error('路径不是目录或包含符号链接 ' + current);
  }
  return current;
}

// 只裁掉主题明确标注的区块。标记错配、重复或跨过正文时中止，不猜测脚本的边界。
function removeProductionBlocks(html, file) {
  const blocks = /<!-- production-only:(analytics|pageview|pageview-timeout|comments) -->([\s\S]*?)<!-- \/production-only:\1 -->/g;
  const articleStart = html.indexOf('id="article-content"');
  const articleEnd = html.indexOf('<nav class="article-neighbors"', articleStart);
  const seen = new Set();
  const clean = html.replace(blocks, (match, name, content, offset) => {
    const inArticle = articleStart >= 0 && offset > articleStart && (articleEnd < 0 || offset < articleEnd);
    if (inArticle || seen.has(name) || /<!--\s*\/?production-only:|<\/?(?:main|article|footer|body)\b|id="article-content"/i.test(content)) {
      throw new Error('正式站区块边界异常 ' + file);
    }
    seen.add(name);
    return '';
  });
  if (/<!--\s*\/?production-only:/.test(clean)) throw new Error('正式站区块标记不完整 ' + file);
  return clean;
}

// 只检查脚本和可加载资源的标签，保留文章里的代码示例和首页内联 CSS。
function previewHtml(html, file) {
  const clean = removeProductionBlocks(html, file);
  const tags = /<script\b[^>]*>[\s\S]*?(?:<\/script\s*>|$)|<(?:link|iframe|img|form|div|span)\b[^>]*>/gi;
  for (const [tag] of clean.matchAll(tags)) {
    if (productionCode.test(tag)) throw new Error('残留正式站统计或评论 ' + file);
  }

  // 标签跳转页和 404 已有 robots 声明。无 head 的静态片段保持原样。
  const head = /<head\b[^>]*>[\s\S]*?<\/head\s*>/i;
  if (/<head\b/i.test(clean) && !head.test(clean)) throw new Error('head 标签不完整 ' + file);
  return clean.replace(head, section => {
    const robots = /<meta\b[^>]*\bname\s*=\s*["']?robots\b[^>]*>/gi;
    if (section.match(robots)) return section.replace(robots, noindex);
    return section.replace(/<head\b[^>]*>/i, opening => opening + noindex);
  });
}

// 先按源目录的真实条目校验整个站点，验证失败时不留下半套可供打包的预览文件。
function collectFiles(source, files, directory = '') {
  for (const entry of fs.readdirSync(path.join(source, directory), { withFileTypes: true })) {
    const name = entry.name;
    const file = path.join(directory, name);
    if ((!entry.isDirectory() && !entry.isFile()) || /[\\\x00-\x1f]/.test(name)) {
      throw new Error('拒绝符号链接、特殊文件或非法路径 ' + file);
    }
    if (name.startsWith('.') || excluded.test(name) || file === 'robots.txt') continue;
    if (entry.isDirectory()) {
      collectFiles(source, files, file);
      continue;
    }
    if (!staticFile.test(name)) throw new Error('不是允许的静态文件 ' + file);
    const input = path.join(source, file);
    let content;
    if (/\.html?$/i.test(name)) {
      content = previewHtml(fs.readFileSync(input, 'utf8'), file);
    } else if (/\.m?js$/i.test(name)) {
      content = fs.readFileSync(input, 'utf8');
      if (productionCode.test(content)) throw new Error('残留正式站统计或评论 ' + file);
    }
    files.set(file, content);
  }
}

// 在独立空目录生成 ECS 测试副本，保持 Hexo 正式构建产物不变。
function preparePreview(sourceDir, destDir) {
  const source = checkedDirectory(sourceDir);
  const dest = checkedDirectory(destDir);
  if (source === dest || dest.startsWith(path.join(source, path.sep)) || source.startsWith(path.join(dest, path.sep))) {
    throw new Error('源目录与预览目录不能重叠');
  }
  if (fs.existsSync(dest) && fs.readdirSync(dest).length) throw new Error('预览目录必须为空');

  const files = new Map();
  collectFiles(source, files);
  if (!files.get('index.html') || !/\b404\b/.test(files.get('404.html') || '')) {
    throw new Error('缺少首页或独立的 404.html');
  }
  files.set('robots.txt', 'User-agent: *\nDisallow: /\n');

  let bytes = 0;
  for (const [file, content] of files) {
    const output = path.join(dest, file);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    if (content === undefined) {
      fs.copyFileSync(path.join(source, file), output, fs.constants.COPYFILE_EXCL);
      bytes += fs.statSync(output).size;
    } else {
      fs.writeFileSync(output, content, { flag: 'wx' });
      bytes += Buffer.byteLength(content);
    }
  }
  return { files: files.size, bytes };
}

module.exports = { preparePreview };
