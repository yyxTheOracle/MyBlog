const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const ejs = require('ejs');
const { JSDOM } = require('jsdom');

const script = readFileSync(require.resolve('../source/js/site.js'), 'utf8');
const layout = readFileSync(require.resolve('../layout/layout.ejs'), 'utf8');
const postTemplate = readFileSync(require.resolve('../layout/post.ejs'), 'utf8');
const theme = layout.match(/<fieldset class="theme-picker">[\s\S]*?<\/fieldset>/)[0];
const hero = ejs.render(readFileSync(require.resolve('../layout/_partial/hero-title.ejs'), 'utf8'));
const search = '<button data-open-search>搜索</button><dialog id="search-dialog"><button data-close-search>关闭</button><input id="site-search"><div id="search-results"></div></dialog>';

// 用浏览器 DOM 执行真实脚本；只模拟系统主题、网络和浏览器权限边界。
function page(body = '', configure = () => {}) {
  const dom = new JSDOM(theme + body, { url: 'https://example.com/post/test.html', runScripts: 'outside-only' });
  const { window } = dom;
  const media = { matches: false, addEventListener: (_, callback) => { media.change = callback; } };
  window.matchMedia = () => media;
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new window.Event('close'));
  };
  configure(window, media);
  window.eval(script);
  return { window, document: window.document, media, close: () => window.close() };
}

// 等待当前 Promise 链完成，不依赖人为延时或真实外部服务。
async function settle() {
  await new Promise(setImmediate);
}

// 渲染真实文章入口，避免测试 fixture 与按钮模板各自变化后仍误通过。
function renderPost(overrides = {}, tocContent = '') {
  return ejs.render(postTemplate, {
    page: {
      slug: 'reading-test', title: '测试文章', path: 'post/reading-test.html',
      content: '<p>正文内容</p>', tags: { each() {} }, ...overrides,
    },
    theme: {}, toc: () => tocContent, partial: () => '',
    date: () => '2026.11.05', min2read: () => 3, wordcount: () => 800, url_for: value => value,
  });
}

test('短目录按全部层级的 6 项分界，宽松样式仅作用于桌面', () => {
  const tocHelper = require('hexo/lib/plugins/helper/toc');
  for (const count of [0, 1, 6, 7]) {
    // 仅一个一级章节，其余都是子章节，验证不会漏算嵌套条目。
    const headings = Array.from({ length: count }, (_, i) => {
      const level = i === 0 ? 2 : 3;
      return `<h${level} id="section-${i}">章节 ${i}</h${level}>`;
    }).join('');
    const dom = new JSDOM(renderPost({}, tocHelper(headings, { list_number: false })));
    const desktop = dom.window.document.querySelector('.desktop-toc');
    assert.equal(Boolean(desktop), count > 0);
    if (desktop) {
      assert.equal(desktop.querySelectorAll('.toc-link').length, count);
      assert.equal(desktop.classList.contains('desktop-toc-short'), count <= 6);
      assert.equal(dom.window.document.querySelector('.mobile-toc').className, 'mobile-toc');
    }
    dom.window.close();
  }
});

test('回顶入口独立于文章目录，保留可见文字，首页不输出入口', () => {
  const toc = '<ol class="toc"><li><a class="toc-link" href="#section">章节</a></li></ol>';
  for (const [options, contents] of [[{}, toc], [{}, ''], [{ no_toc: true }, toc]]) {
    const dom = new JSDOM(renderPost(options, contents));
    const buttons = dom.window.document.querySelectorAll('.back-top');
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].tagName, 'BUTTON');
    assert.equal(buttons[0].type, 'button');
    assert.equal(buttons[0].closest('.desktop-toc, .mobile-toc'), null);
    assert.equal(buttons[0].textContent.trim(), '回到顶部');
    assert.ok(buttons[0].querySelector('.back-top-icon'));
    dom.window.close();
  }
  const body = ejs.render(readFileSync(require.resolve('../layout/index.ejs'), 'utf8'), {
    page: { current: 1 }, site: { posts: { sort: () => ({ toArray: () => [] }) } }, partial: () => '',
  });
  const dom = new JSDOM(ejs.render(layout, {
    body, page: { path: '' }, config: { title: '博客', description: '博客介绍' },
    home_styles: require('../scripts/home-styles'), partial: () => '',
    is_home: () => true, is_post: () => false, is_archive: () => false,
    is_category: () => false, is_tag: () => false, open_graph: () => '', date: () => '2026',
  }));
  assert.equal(dom.window.document.querySelector('.back-top'), null);
  assert.equal(dom.window.document.querySelectorAll('link[rel="stylesheet"]').length, 0);
  assert.match(dom.window.document.head.textContent, /@keyframes cover-lift/);
  dom.window.close();
});

test('公共页脚只展示一次网站备案号，链接到工信部并保留社交入口和订阅', () => {
  const html = ejs.render(layout, {
    body: '', page: { path: 'about/' }, config: { title: '博客', description: '' },
    is_home: () => false, is_post: () => false, is_archive: () => false,
    is_category: () => false, is_tag: () => false, open_graph: () => '', date: () => '2026',
    // 直接渲染被引用的局部模板，避免测试中的链接副本与实际页脚脱节。
    partial: (name, data) => ejs.render(readFileSync(require.resolve(`../layout/${name}.ejs`), 'utf8'), data),
  });
  const footer = JSDOM.fragment(html).querySelector('footer.site-footer');
  const links = footer.querySelectorAll('a[href="https://beian.miit.gov.cn/"]');
  assert.equal(links.length, 1);
  assert.equal(links[0].textContent, '沪ICP备2026072427号-1');
  assert.equal(links[0].target, '_blank');
  assert.ok(links[0].relList.contains('noopener'));
  const icons = [...footer.querySelectorAll('nav a')];
  assert.deepEqual(icons.map(link => link.title), ['GitHub', '小红书', 'Instagram', 'RSS 订阅']);
  assert.ok(icons.every(link => link.getAttribute('aria-label') && link.querySelector('svg')));
  assert.equal(icons.at(-1).getAttribute('href'), '/atom.xml');
});

test('404 使用博客布局和站内入口，保留根目录错误页地址并排除站点地图收录', () => {
  const source = readFileSync(require.resolve('../../../source/not-found/index.html'), 'utf8');
  const data = require('hexo-front-matter').parse(source);
  assert.equal(data.permalink, '404.html');
  assert.equal(data.sitemap, false);
  assert.equal(data.baidusitemap, false);
  const page = { ...data, path: data.permalink, content: data._content };
  const body = ejs.render(readFileSync(require.resolve('../layout/page.ejs'), 'utf8'), { page });
  const html = ejs.render(layout, {
    body, page, config: { title: '测试站点', description: '' }, partial: () => '',
    is_home: () => false, is_post: () => false, is_archive: () => false,
    is_category: () => false, is_tag: () => false, open_graph: () => '', date: () => '2026',
  });
  const dom = new JSDOM(html);
  const doc = dom.window.document;
  assert.equal(doc.title, '404 · 页面未找到 | 测试站点');
  assert.equal(doc.querySelector('meta[name="robots"]').content, 'noindex');
  assert.ok(doc.querySelector('header .site-nav'));
  assert.ok(doc.querySelector('footer .footer-icp'));
  assert.equal(doc.querySelectorAll('main h1').length, 1);
  assert.deepEqual([...doc.querySelectorAll('main a')].map(a => a.getAttribute('href')), ['/', '/archives/']);
  assert.ok(doc.querySelector('main button[data-open-search]'));
  assert.doesNotMatch(html, /三水|findn\.cn|CatchTheCat/);
  dom.window.close();
});

test('仅在正文有公式时加载对应的数学样式', () => {
  for (const [body, expected] of [
    ['<p>普通正文</p>', []],
    ['<span class="katex-display"></span>', ['katex']],
    ['<mjx-container jax="SVG"></mjx-container>', ['hexo-math']],
  ]) {
    const html = ejs.render(layout, {
      body, page: { path: 'test/' }, config: { title: '博客', description: '' }, partial: () => '',
      is_home: () => false, is_post: () => false, is_archive: () => false,
      is_category: () => false, is_tag: () => false, open_graph: () => '', date: () => '2026',
    });
    assert.deepEqual([...html.matchAll(/cdn\.jsdelivr\.net\/npm\/([\w-]+)@/g)].map(match => match[1]), expected);
  }
});

test('主导航底色贴合每项的实际位置和宽度，离开时恢复当前页，触摸不产生悬停残留', () => {
  const p = page('<header class="site-header"><nav class="site-nav"><a href="/" aria-current="page">主页</a><a href="/archives/">归档</a></nav></header>', window => {
    // JSDOM 不排版，用不同宽度模拟导航在两种字体下的实际位置。
    window.document.querySelectorAll('a').forEach((link, i) => {
      Object.defineProperty(link, 'offsetWidth', { value: i ? 36 : 28 });
      Object.defineProperty(link, 'offsetLeft', { value: i * 55 });
    });
  });
  const nav = p.document.querySelector('.site-nav');
  const position = () => ['--nav-x', '--nav-width'].map(key => nav.style.getPropertyValue(key));
  const archive = nav.lastElementChild;
  assert.deepEqual(position(), ['0px', '28px']);
  archive.dispatchEvent(new p.window.Event('pointerenter'));
  assert.deepEqual(position(), ['55px', '36px']);
  nav.dispatchEvent(new p.window.Event('pointerleave'));
  assert.deepEqual(position(), ['0px', '28px']);
  archive.dispatchEvent(Object.assign(new p.window.Event('pointerenter'), { pointerType: 'touch' }));
  assert.deepEqual(position(), ['0px', '28px']);
  archive.focus();
  assert.deepEqual(position(), ['55px', '36px']);
  p.close();
});

test('回顶与目录无关，离开页首后向下阅读时让出正文，反向滚动时恢复', () => {
  const toc = '<ol class="toc"><li><a class="toc-link" href="#section">章节</a></li></ol>';
  for (const contents of ['', toc]) {
    const p = page(renderPost({}, contents));
    const button = p.document.querySelector('.back-top');
    assert.equal(button.classList.contains('is-visible'), false);
    // 较小的连续滚动也能切换方向，偶尔一两像素的反弹不切换。
    for (const [y, down] of [[180, true], [178, true], [175, true], [170, false], [172, false], [181, true]]) {
      p.window.scrollY = y;
      p.window.dispatchEvent(new p.window.Event('scroll'));
      assert.equal(button.classList.contains('is-visible'), true);
      assert.equal(button.classList.contains('is-scrolling-down'), down);
    }
    assert.match(button.getAttribute('aria-label'), /^回到顶部（已阅读 \d+%）$/);
    p.window.scrollY = 0;
    p.window.dispatchEvent(new p.window.Event('scroll'));
    assert.equal(button.classList.contains('is-visible'), false);
    p.close();
  }
});

test('回顶进度只计正文并限制在 0% 到 100%', () => {
  let articleTop = 300;
  const p = page('<header class="site-header"></header>' + renderPost(), (window) => {
    window.innerHeight = 800;
    window.document.querySelector('#article-content').getBoundingClientRect = () => ({
      top: articleTop, height: 2400, bottom: articleTop + 2400,
    });
  });
  const button = p.document.querySelector('.back-top');
  assert.equal(button.style.getPropertyValue('--reading-progress'), '0%');

  // 使用可见正文位置作为事实，页面标题与评论区的长度不能影响阅读进度。
  for (const [top, expected] of [[100, '0%'], [-800, '50%'], [-1600, '100%'], [-3000, '100%']]) {
    articleTop = top;
    p.window.dispatchEvent(new p.window.Event('scroll'));
    assert.equal(button.style.getPropertyValue('--reading-progress'), expected);
    assert.equal(p.document.querySelector('.site-header').style.getPropertyValue('--read'), String(parseFloat(expected) / 100));
  }
  p.window.scrollY = 0;
  articleTop = 300;
  p.window.dispatchEvent(new p.window.Event('scroll'));
  assert.equal(button.style.getPropertyValue('--reading-progress'), '0%');
  p.close();
});

test('窗口和正文尺寸变化刷新进度，短文仅在全文进入视口后完成', () => {
  let rect = { top: -800, height: 2400, bottom: 1600 };
  let resized;
  const observed = [];
  const p = page(renderPost(), (window) => {
    window.scrollY = 900;
    window.innerHeight = 800;
    window.document.querySelector('#article-content').getBoundingClientRect = () => rect;
    window.ResizeObserver = class {
      constructor(callback) { resized = callback; }
      observe(element) { observed.push(element); }
    };
  });
  const button = p.document.querySelector('.back-top');
  assert.equal(button.style.getPropertyValue('--reading-progress'), '50%');
  assert.ok(observed.includes(p.document.querySelector('#article-content')));
  p.window.innerHeight = 1600;
  p.window.dispatchEvent(new p.window.Event('resize'));
  assert.equal(button.style.getPropertyValue('--reading-progress'), '100%');
  p.window.innerHeight = 800;
  rect = { top: -800, height: 4000, bottom: 3200 };
  resized();
  assert.equal(button.style.getPropertyValue('--reading-progress'), '25%', '图片加载撑高正文后更新圆环');
  for (const [bottom, expected] of [[900, '0%'], [800, '100%'], [-100, '100%']]) {
    rect = { top: bottom - 500, height: 500, bottom };
    resized();
    assert.equal(button.style.getPropertyValue('--reading-progress'), expected);
  }
  p.close();
});

test('回顶到页面起点，并尊重减少动态效果设置', () => {
  const scrolls = [];
  const reducedMotion = { matches: false };
  const p = page(renderPost(), (window, media) => {
    window.matchMedia = query => query.includes('reduced-motion') ? reducedMotion : media;
    window.scrollTo = options => scrolls.push({ top: options.top, behavior: options.behavior });
  });
  p.document.querySelector('.back-top').click();
  reducedMotion.matches = true;
  p.document.querySelector('.back-top').click();
  assert.deepEqual(scrolls, [{ top: 0, behavior: 'smooth' }, { top: 0, behavior: 'instant' }]);
  p.close();
});

test('没有回顶入口时不注册相关滚动监听或尺寸观察', () => {
  for (const body of ['', '<div id="article-content">普通页面正文</div>']) {
    const events = [];
    let observers = 0;
    const p = page(body, (window) => {
      const listen = window.addEventListener.bind(window);
      window.addEventListener = (type, ...args) => { events.push(type); listen(type, ...args); };
      window.ResizeObserver = class { constructor() { observers++; } observe() {} };
    });
    assert.equal(events.includes('scroll'), false);
    assert.equal(events.includes('resize'), false);
    assert.equal(observers, 0);
    p.close();
  }
});

test('站内打开新页面才淡入，不让整页快照拦住下一次点击或干扰历史位置', () => {
  const bootstrap = layout.match(/<script>([^<]*victor-theme[^<]*)<\/script>/)[1];
  const referrer = 'https://blog.test/categories/';
  for (const [from, type, hash, animate] of [
    [referrer, 'navigate', '', true], [referrer, 'navigate', '#FAQ', false],
    [referrer, 'reload', '', false], [referrer, 'back_forward', '', false],
    ['https://other.test/', 'navigate', '', false],
  ]) {
    const { window } = new JSDOM('', {
      url: 'https://blog.test/post/demo/' + hash, referrer: from, runScripts: 'outside-only',
    });
    window.performance.getEntriesByType = () => [{ type }];
    window.eval(bootstrap);
    assert.equal(window.document.documentElement.classList.contains('page-arrival'), animate);
    window.close();
  }
  assert.doesNotMatch(layout, /@view-transition\s*\{\s*navigation:\s*auto/);
});

test('首次访问默认深色，首屏脚本和页面初始化都尊重已有偏好', () => {
  // 在主样式表之前执行真实的主题脚本，再检查主脚本是否改变了首屏配色。
  const head = layout.split('<link rel="stylesheet"')[0];
  const bootstrap = head.match(/<script>([^<]*victor-theme[^<]*)<\/script>/)[1];
  for (const [saved, systemDark, expected] of [
    [null, false, 'dark'], [null, true, 'dark'], ['dark', false, 'dark'],
    ['light', true, 'light'], ['system', false, 'light'], ['system', true, 'dark'],
  ]) {
    const p = page('', (window, media) => {
      media.matches = systemDark;
      if (saved) window.localStorage.setItem('victor-theme', saved);
      window.eval(bootstrap);
      assert.equal(window.document.documentElement.dataset.theme, expected);
    });
    assert.equal(p.document.documentElement.dataset.theme, expected);
    assert.equal(p.document.querySelector('input[name="theme-mode"]:checked').value, saved || 'dark');
    assert.equal(p.window.localStorage.getItem('victor-theme'), saved);
    p.close();
  }
});

test('主题偏好持久化，system 跟随系统，禁止存储时仍能工作', () => {
  const p = page();
  assert.deepEqual([...p.document.querySelectorAll('input[name="theme-mode"]')].map((input) => input.value), ['light', 'dark', 'system']);
  assert.equal(p.document.querySelector('legend').textContent, '配色模式');
  assert.equal(p.document.querySelectorAll('.theme-option svg[aria-hidden="true"]').length, 3);
  assert.equal(p.document.documentElement.dataset.theme, 'dark');
  assert.equal(p.document.querySelector('input[name="theme-mode"]:checked').value, 'dark');
  p.media.matches = true;
  p.media.change();
  assert.equal(p.document.documentElement.dataset.theme, 'dark');
  p.document.querySelector('input[value="light"]').click();
  assert.equal(p.window.localStorage.getItem('victor-theme'), 'light');
  p.media.change();
  assert.equal(p.document.documentElement.dataset.theme, 'light');
  p.document.querySelector('input[value="system"]').click();
  assert.equal(p.document.documentElement.dataset.theme, 'dark');
  assert.equal(p.window.localStorage.getItem('victor-theme'), 'system');
  p.media.matches = false;
  p.media.change();
  assert.equal(p.document.documentElement.dataset.theme, 'light');
  assert.equal(p.document.querySelectorAll('script[src*="mermaid"]').length, 0);
  p.close();
  const blocked = page('', (window) => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } });
  });
  assert.equal(blocked.document.documentElement.dataset.theme, 'dark');
  blocked.document.querySelector('input[value="light"]').click();
  assert.equal(blocked.document.documentElement.dataset.theme, 'light');
  blocked.close();
});

test('只有手动切换实际配色才从所选图标展开，减少动态时直接切换', async () => {
  const origins = [];
  const motion = { matches: false };
  const p = page('', (window, media) => {
    // 新访客默认深色，此处模拟已经选择跟随系统的读者。
    window.localStorage.setItem('victor-theme', 'system');
    window.matchMedia = query => query.includes('reduced-motion') ? motion : media;
    window.document.querySelector('[title="深色"]').getBoundingClientRect = () => ({
      left: 100, top: 30, width: 30, height: 30,
    });
    window.document.startViewTransition = update => {
      origins.push(window.document.documentElement.style.getPropertyValue('--theme-origin'));
      update();
      return { finished: Promise.resolve() };
    };
  });
  const { document } = p;
  document.querySelector('[value="light"]').click();
  assert.deepEqual(origins, [], '从跟随系统切到相同配色，只移动滑块');
  document.querySelector('[value="dark"]').click();
  assert.deepEqual(origins, ['115px 45px']);
  assert.equal(document.documentElement.dataset.theme, 'dark');
  assert.ok(document.documentElement.classList.contains('switching-theme'));
  await settle();
  assert.equal(document.documentElement.classList.contains('switching-theme'), false, '结束后站内跳转恢复普通过渡');
  assert.equal(document.documentElement.style.getPropertyValue('--theme-origin'), '');
  motion.matches = true;
  document.querySelector('[value="system"]').click();
  assert.equal(document.documentElement.dataset.theme, 'light');
  motion.matches = false;
  p.media.matches = true;
  p.media.change();
  assert.equal(document.documentElement.dataset.theme, 'dark');
  assert.equal(origins.length, 1);
  p.close();
});

test('标题在揭幕期间已可见时，揭幕结束后才开始第一次停留', () => {
  const delays = [];
  let arrival;
  const p = page('<div id="home-cover"></div><div class="home-shell">' + hero + '</div>', window => {
    arrival = new window.EventTarget();
    arrival.animationName = 'home-arrive';
    Object.defineProperty(window.document, 'hidden', { value: false });
    window.document.querySelector('.home-shell').getAnimations = () => [arrival];
    window.IntersectionObserver = class { observe() {} };
    window.setTimeout = (_, delay) => delays.push(delay);
  });
  try {
    // 首次相交可能早于揭幕结束，之后位置不变，浏览器不会再通知一次。
    const word = p.document.querySelector('#hero-word');
    word.dispatchEvent(new p.window.CustomEvent('home-visibility', { detail: true }));
    assert.deepEqual(delays, []);
    arrival.dispatchEvent(new p.window.Event('finish'));
    assert.deepEqual(delays, [1200]);
  } finally {
    p.close();
  }
});

test('标题按 1200ms 停留和 400ms 翻转轮换，被页头遮住、离屏、后台或减少动态效果时停止', () => {
  const timers = new Map();
  let timerId = 0;
  let wordBottom;
  let headerHeight = 75;
  let resize;
  let hidden = false;
  const reducedMotion = { matches: false, addEventListener: (_, callback) => { reducedMotion.change = callback; } };
  const header = '<header class="site-header"><input type="checkbox" id="home-motion" checked></header>';
  const p = page(header + hero, (window, media) => {
    window.matchMedia = (query) => query.includes('reduced-motion') ? reducedMotion : media;
    Object.defineProperty(window.document, 'hidden', { get: () => hidden });
    window.setTimeout = (callback, delay) => {
      timers.set(++timerId, { callback, delay });
      return timerId;
    };
    window.clearTimeout = (id) => timers.delete(id);
    Object.defineProperty(window.document.querySelector('header'), 'offsetHeight', { get: () => headerHeight });
    window.ResizeObserver = class {
      constructor(callback) { resize = callback; }
      observe() {}
    };
    window.IntersectionObserver = class {
      constructor(callback, options) {
        const inset = -parseInt(options?.rootMargin || '0', 10);
        // 用实际传给浏览器的页头偏移计算交集，复现标题仍在窗口内但已被遮住的情况。
        this.observe = target => {
          wordBottom = bottom => callback([{ target, isIntersecting: bottom > inset }], this);
        };
      }
      disconnect() {}
    };
    window.eval(readFileSync(require.resolve('../source/js/home.js'), 'utf8'));
  });
  p.document.dispatchEvent(new p.window.Event('DOMContentLoaded'));
  const word = p.document.querySelector('#hero-word');
  const current = word.querySelector('.hero-word-current');
  const stableTitle = p.document.querySelector('#home-title .sr-only');

  // 手动推进唯一计时器，校验节奏而不等待真实时间。
  function advance(delay) {
    assert.equal(timers.size, 1);
    const [id, timer] = [...timers][0];
    assert.equal(timer.delay, delay);
    timers.delete(id);
    timer.callback();
  }

  assert.equal(timers.size, 0, '尚未进入视口时不计时');
  assert.equal(current.textContent, '生活');
  assert.equal([...p.document.querySelectorAll('.hero-char')].map(span => span.textContent).join(''), '写代码，也记录');
  assert.ok(word.closest('[aria-hidden="true"]'));
  wordBottom(99);
  advance(1200);
  wordBottom(47);
  assert.equal(timers.size, 0, '被页头完全遮住时取消翻转中途的计时器');
  assert.equal(word.classList.contains('is-flipping'), false);
  wordBottom(99);
  assert.equal(timers.size, 1);
  headerHeight = 108;
  resize();
  wordBottom(99);
  assert.equal(timers.size, 0, '页头变为两行后应立即使用新的可见范围');
  wordBottom(180);
  const control = p.document.querySelector('#home-motion');
  // 关掉首页自动动效后，标题不再轮换。
  control.click();
  assert.equal(timers.size, 0);
  control.click();
  for (const expected of ['想法', '日常', '生活']) {
    advance(1200);
    assert.ok(word.classList.contains('is-flipping'));
    assert.equal(word.querySelector('.hero-word-next').textContent, expected);
    advance(400);
    assert.equal(current.textContent, expected);
    assert.equal(word.classList.contains('is-flipping'), false);
    assert.equal(stableTitle.textContent, '写代码，也记录生活。');
  }
  wordBottom(-1);
  assert.equal(timers.size, 0);
  wordBottom(180);
  hidden = true;
  p.document.dispatchEvent(new p.window.Event('visibilitychange'));
  assert.equal(timers.size, 0);
  hidden = false;
  p.document.dispatchEvent(new p.window.Event('visibilitychange'));
  advance(1200);
  reducedMotion.matches = true;
  reducedMotion.change();
  assert.equal(timers.size, 0, '翻转中开启减少动态效果也应取消提交计时器');
  assert.equal(word.classList.contains('is-flipping'), false);
  assert.equal(current.textContent, '生活');
  reducedMotion.matches = false;
  reducedMotion.change();
  assert.equal([...timers.values()][0].delay, 1200);
  wordBottom(-1);
  p.document.dispatchEvent(new p.window.Event('visibilitychange'));
  assert.equal(timers.size, 0, '页面回到前台但标题仍离屏时不恢复动画');
  p.close();
});

test('从大图或目录打开搜索只保留一个弹窗，选择本篇章节后焦点留在标题', async () => {
  for (const id of ['media-viewer', 'mobile-toc-dialog']) {
    const p = page(search + '<article id="article-content"><h2 id="问答">问答</h2></article>' +
      `<dialog id="${id}" open><button>关闭</button></dialog>`, window => {
      window.requestAnimationFrame = () => {};
      window.fetch = async () => ({ ok: true, json: async () => [
        { title: '并发', heading: '问答', text: '内容', url: '/post/test.html#问答' },
      ] });
    });
    const input = p.document.querySelector('#site-search');
    const viewer = p.document.getElementById(id);
    viewer.querySelector('button').focus();
    input.value = '问答';
    p.document.dispatchEvent(new p.window.KeyboardEvent('keydown', { key: 'k', metaKey: true }));
    assert.equal(viewer.open, false);
    assert.equal(p.document.querySelectorAll('dialog[open]').length, 1);
    assert.equal(p.document.activeElement, input);
    await settle();
    const link = p.document.querySelector('.search-snippet');
    link.addEventListener('click', event => event.preventDefault());
    link.click();
    assert.equal(p.document.querySelector('dialog[open]'), null);
    assert.equal(p.document.activeElement, p.document.getElementById('问答'));
    p.close();
  }
});

test('有搜索词时按一次 Esc 就关闭并还原焦点，中文选词时留给输入法', () => {
  const p = page(search);
  const trigger = p.document.querySelector('[data-open-search]');
  const dialog = p.document.querySelector('#search-dialog');
  const input = p.document.querySelector('#site-search');
  trigger.click();
  input.value = '点评';
  const composing = new p.window.KeyboardEvent('keydown', {
    key: 'Escape', isComposing: true, bubbles: true, cancelable: true,
  });
  input.dispatchEvent(composing);
  assert.equal(composing.defaultPrevented, false);
  assert.equal(dialog.open, true);

  const escape = new p.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  input.dispatchEvent(escape);
  assert.equal(dialog.open, false);
  assert.ok(escape.defaultPrevented, '避免浏览器先清空搜索框');
  assert.equal(p.document.activeElement, trigger);
  assert.equal(input.value, '点评');
  p.close();
});

test('搜索取消时恢复原控件且不滚动，修饰键打开链接时保留搜索窗口', () => {
  const p = page(search);
  const trigger = p.document.querySelector('[data-open-search]');
  const dialog = p.document.querySelector('#search-dialog');
  let preventScroll;
  trigger.focus = options => { preventScroll = options?.preventScroll; };
  trigger.click();
  const link = p.document.createElement('a');
  link.href = '/post/test.html#FAQ';
  link.addEventListener('click', event => event.preventDefault());
  p.document.querySelector('#search-results').append(link);
  link.dispatchEvent(new p.window.MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
  assert.equal(dialog.open, true);
  dialog.close();
  assert.equal(preventScroll, true);
  p.close();
});

test('搜索正文与章节、保留锚点，并转义 HTML 和正则特殊字符', async () => {
  let fetches = 0;
  const p = page(search, (window) => {
    window.fetch = async () => {
      fetches++;
      return { ok: true, json: async () => [
        { title: 'C++ 与前端', heading: '线程池', text: 'Worker pool 实践 <img src=x onerror=alert(1)>', url: '/post/a.html#线程池' },
        { title: 'C++ 不安全链接', heading: '', text: 'worker', url: 'javascript:alert(1)' },
        { title: 'C++ 站外链接', heading: '', text: 'worker', url: 'https://other.example/' },
      ] };
    };
  });
  const trigger = p.document.querySelector('[data-open-search]');
  trigger.click();
  const input = p.document.querySelector('#site-search');
  input.value = 'C++ WORKER';
  input.dispatchEvent(new p.window.Event('input'));
  await settle();
  const result = p.document.querySelector('#search-results');
  assert.equal(result.querySelectorAll('.search-result-link').length, 1);
  assert.equal(result.querySelectorAll('.search-snippet').length, 1);
  assert.equal(result.querySelector('.search-snippet').getAttribute('href'), '/post/a.html#线程池');
  assert.equal(result.querySelector('a').getAttribute('href'), '/post/a.html#线程池');
  assert.equal(result.querySelectorAll('img').length, 0);
  assert.ok(result.textContent.includes('<img src=x onerror=alert(1)>'));
  assert.deepEqual([...result.querySelectorAll('mark')].map((mark) => mark.textContent), ['C++', 'Worker']);
  input.value = '线程池';
  input.dispatchEvent(new p.window.Event('input'));
  await settle();
  assert.ok(result.textContent.includes('找到 1 篇文章'));
  assert.equal(fetches, 1);
  p.document.querySelector('[data-close-search]').click();
  assert.equal(p.document.activeElement, trigger);
  p.document.dispatchEvent(new p.window.KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true }));
  assert.equal(p.document.querySelector('dialog').open, true);
  await settle();
  result.querySelector('a').addEventListener('click', (event) => event.preventDefault());
  result.querySelector('a').click();
  assert.equal(p.document.querySelector('dialog').open, false);
  p.close();
});

test('搜索英文按整词、词首、词中排序，三段匹配原文逐条显示并可跳转', async () => {
  const p = page(search, window => {
    window.fetch = async () => ({ ok: true, json: async () => [
      { title: '表格全选', heading: '前言', url: '/table/#a', text: '使用 rowSelection.selections 配置' },
      { title: '表格全选', heading: '代码', url: '/table/#b', text: 'const [selectedRowKeys, setSelectedRowKeys] = useState([]);' },
      { title: '表格全选', heading: '总结', url: '/table/#c', text: '关键在于 rowSelection 里的 onChange' },
      { title: '提效工具', heading: '技术栈', url: '/app/#stack', text: '先介绍 select。再介绍 Electron 和 Puppeteer。' },
      { title: 'ELEC 词条', heading: '', url: '/word/', text: '这段没有关键词' },
    ] });
  });
  const input = p.document.querySelector('#site-search');
  input.value = 'EleC';
  input.dispatchEvent(new p.window.Event('input'));
  await settle();
  const results = p.document.querySelector('#search-results');
  const [word, app, table] = results.querySelectorAll('li');
  assert.deepEqual([...results.querySelectorAll('.search-result-link')].map(a => a.textContent),
    ['ELEC 词条', '提效工具', '表格全选']);
  assert.equal(word.querySelector('.search-snippet'), null);
  assert.match(app.querySelector('.search-snippet').textContent, /Electron/);
  assert.equal(table.querySelector('details'), null);
  const snippets = [...table.querySelectorAll('.search-snippet')];
  assert.deepEqual(snippets.map(a => a.hash), ['#a', '#b', '#c']);
  assert.ok(snippets.every(a => a.querySelector('span mark')?.textContent.toLowerCase() === 'elec'));
  assert.match(snippets[1].textContent, /setSelectedRowKeys/);
  assert.equal(snippets[2].querySelector('small').textContent, '总结');
  assert.match(snippets[2].textContent, /rowSelection 里的 onChange/);
  p.close();
});

test('章节与正文分别命中时保留两者，带标点的标题不会截断', async () => {
  const p = page(search, window => {
    window.fetch = async () => ({ ok: true, json: async () => [
      { title: '工具', heading: 'Excel 话术导入', url: '/app/#excel', text: '先读 Excel。participant M as Electron 主进程 participant F as 对话框' },
      { title: '国拍', heading: 'TL;DR', url: '/auction/#summary', text: '' },
    ] });
  });
  const input = p.document.querySelector('#site-search');
  input.value = 'Excel elec';
  input.dispatchEvent(new p.window.Event('input'));
  await settle();
  const snippet = p.document.querySelector('.search-snippet');
  assert.equal(snippet.querySelector('span').textContent, 'Electron 主进程');
  assert.equal(snippet.querySelector('small mark').textContent, 'Excel');
  input.value = 'TL;DR';
  input.dispatchEvent(new p.window.Event('input'));
  await settle();
  assert.equal(p.document.querySelector('.search-snippet mark').textContent, 'TL;DR');
  p.close();
});

test('搜索按文章分组，只列真实命中的章节，不让长文挤掉其他文章', async () => {
  const index = [
    { title: '手记', heading: '细节', url: '/other/#detail', text: '数据' },
    { title: '数据同步', heading: '', url: '/data/', text: '' },
    { title: '数据同步', heading: '无关章节', url: '/data/#skip', text: '前言' },
    ...Array.from({ length: 22 }, (_, i) => ({
      title: '数据同步', heading: '第 ' + i + ' 章', url: '/data/#s' + i, text: '如何同步数据',
    })),
    { title: '复盘', heading: '背景', url: '/last/#intro', text: '存储数据' },
    { title: '复盘', heading: '数据类型', url: '/last/#types', text: '说明' },
  ];
  const p = page(search, window => {
    window.fetch = async () => ({ ok: true, json: async () => index });
  });
  const input = p.document.querySelector('#site-search');
  input.value = '数据';
  input.dispatchEvent(new p.window.Event('input'));
  await settle();
  const results = p.document.querySelector('#search-results');
  assert.match(results.textContent, /找到 3 篇文章/);
  const main = [...results.querySelectorAll('.search-result-link')];
  assert.equal(main.length, 3);
  assert.equal(main[0].getAttribute('href'), '/data/');
  assert.equal(main[1].getAttribute('href'), '/last/#types');
  assert.equal((results.textContent.match(/数据同步/g) || []).length, 1);
  assert.equal(results.querySelectorAll('li:first-child > .search-snippet').length, 2);
  assert.equal(results.querySelector('summary').textContent, '查看其余 20 个章节');
  assert.equal(results.querySelectorAll('details a').length, 20);
  assert.ok([...results.querySelectorAll('details a')].every(a => a.querySelector('span mark').textContent === '数据'));
  const details = results.querySelector('details');
  details.open = true;
  details.dispatchEvent(new p.window.Event('toggle'));
  assert.equal(details.querySelector('summary').textContent, '收起其他章节');
  assert.equal(results.querySelector('a[href="/data/#skip"]'), null);
  assert.ok(results.querySelector('a[href="/data/#s21"]'));
  assert.ok(results.querySelector('a[href="/last/#intro"]'));
  p.close();
});

test('键盘只遍历当前可见结果，支持首项回车，不抢中文输入法按键', async () => {
  const p = page(search, window => {
    window.fetch = async () => ({ ok: true, json: async () => [
      { title: 'A', heading: '章节', url: '/a/#1', text: '搜索' },
      { title: 'A', heading: '另节', url: '/a/#2', text: '搜索' },
      { title: 'A', heading: '第三节', url: '/a/#3', text: '搜索' },
      { title: 'A', heading: '第四节', url: '/a/#4', text: '搜索' },
      { title: 'B', heading: '', url: '/b/', text: '搜索' },
    ] });
  });
  const input = p.document.querySelector('#site-search');
  input.value = '搜索';
  p.document.querySelector('[data-open-search]').click();
  await settle();
  // 从当前焦点分发按键，验证方向键导航与原生链接焦点同步。
  const press = (key, isComposing = false) => p.document.activeElement.dispatchEvent(
    new p.window.KeyboardEvent('keydown', { key, isComposing, bubbles: true, cancelable: true }));
  const [first, one, two, three, four, next] = p.document.querySelectorAll('#search-results a');
  let clicks = 0;
  first.addEventListener('click', e => { e.preventDefault(); clicks++; });
  press('Enter', true);
  press('ArrowDown', true);
  assert.equal(p.document.activeElement, input);
  assert.equal(clicks, 0);
  press('ArrowDown');
  assert.equal(p.document.activeElement, first);
  press('ArrowDown');
  assert.equal(p.document.activeElement, one);
  press('ArrowDown');
  assert.equal(p.document.activeElement, two);
  press('ArrowDown');
  assert.equal(p.document.activeElement, next);
  p.document.querySelector('details').open = true;
  for (const expected of [four, three, two, one, first, input]) {
    press('ArrowUp');
    assert.equal(p.document.activeElement, expected);
  }
  press('Enter');
  assert.equal(clicks, 1);
  assert.equal(p.document.querySelector('dialog').open, false);
  p.close();
});

test('较慢查询不会覆盖新输入，加载失败后可以重试', async () => {
  let resolveFetch;
  const p = page(search, (window) => {
    window.fetch = () => new Promise((resolve) => { resolveFetch = resolve; });
  });
  const input = p.document.querySelector('#site-search');
  input.value = '旧查询';
  input.dispatchEvent(new p.window.Event('input'));
  input.value = '';
  input.dispatchEvent(new p.window.Event('input'));
  resolveFetch({ ok: false });
  await settle();
  assert.ok(p.document.querySelector('#search-results').textContent.startsWith('输入关键词'));
  p.window.fetch = async () => ({ ok: true, json: async () => [] });
  input.value = '新查询';
  input.dispatchEvent(new p.window.Event('input'));
  await settle();
  assert.ok(p.document.querySelector('#search-results').textContent.includes('没有找到'));
  p.close();
});

test('复制保留换行和缩进、排除行号，长代码可折叠并报告权限失败', async () => {
  const lines = Array.from({ length: 17 }, (_, index) => `<span class="line">  line ${index + 1}</span><br>`).join('');
  let copied;
  const timers = new Map();
  let timerId = 0;
  const p = page(`<article id="article-content"><figure class="highlight js"><table><tr><td class="gutter">123</td><td class="code"><pre>${lines}</pre></td></tr></table></figure></article>`, (window) => {
    window.navigator.clipboard = { writeText: async (text) => { copied = text; } };
    window.setTimeout = (callback) => { timers.set(++timerId, callback); return timerId; };
    window.clearTimeout = id => timers.delete(id);
  });
  const figure = p.document.querySelector('figure');
  const toggle = p.document.querySelector('.code-toggle');
  assert.ok(figure.classList.contains('is-collapsed'));
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.ok(!figure.classList.contains('is-collapsed'));
  const copy = p.document.querySelector('.code-copy');
  copy.click();
  await settle();
  assert.equal(copied, Array.from({ length: 17 }, (_, index) => `  line ${index + 1}`).join('\n'));
  assert.equal(copy.textContent, '已复制');
  p.window.navigator.clipboard.writeText = async () => { throw new Error('permission denied'); };
  copy.click();
  await settle();
  assert.ok(copy.textContent.includes('复制失败'));
  assert.equal(copy.disabled, false);
  assert.equal(timers.size, 1, '重复操作取消旧反馈计时，不能提前清掉新提示');
  [...timers.values()][0]();
  assert.equal(copy.textContent, '复制代码');
  p.close();
});

test('代码块语言显示完整名称并规范兜底与无障碍标签', () => {
  const p = page(`
    <article id="article-content">
      <figure class="highlight ts"><table><tr><td class="code"><pre>const x: number = 1;</pre></td></tr></table></figure>
      <figure class="highlight tsx"><table><tr><td class="code"><pre>export const App = () => &lt;div /&gt;;</pre></td></tr></table></figure>
      <figure class="highlight zig"><table><tr><td class="code"><pre>const std = @import("std");</pre></td></tr></table></figure>
      <figure class="highlight"><table><tr><td class="code"><pre>plain text</pre></td></tr></table></figure>
    </article>
  `);
  const languages = [...p.document.querySelectorAll('.code-language')].map((el) => el.textContent);
  assert.deepEqual(languages, ['TypeScript', 'TSX', 'Zig', 'Text']);

  const contents = [...p.document.querySelectorAll('.code-content')];
  assert.equal(contents[0].getAttribute('aria-label'), 'TypeScript 代码内容');
  assert.equal(contents[3].getAttribute('aria-label'), 'Text 代码内容');
  p.close();
});

test('收起长代码只在开头已离屏时回到代码块，保留键盘滚动入口', () => {
  const lines = Array.from({ length: 60 }, () => 'const value = 1;').join('<br>');
  const p = page(`<article id="article-content"><figure class="highlight js"><table><tr><td class="code"><pre>${lines}</pre></td></tr></table></figure></article>`);
  const figure = p.document.querySelector('figure');
  const toggle = p.document.querySelector('.code-toggle');
  const scrolls = [];
  let top = 40;
  figure.getBoundingClientRect = () => ({ top });
  figure.scrollIntoView = options => scrolls.push({ behavior: options.behavior, block: options.block });
  assert.equal(p.document.querySelector('.code-content').tabIndex, 0);
  toggle.click();
  toggle.click();
  assert.equal(scrolls.length, 0, '代码块开头仍在屏幕内时不额外滚动');
  toggle.click();
  top = -900;
  toggle.click();
  assert.deepEqual(scrolls, [{ behavior: 'instant', block: 'start' }]);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  p.close();
});

test('图表样式不算开场段落，首屏目录高亮完整包住换行后的标题', () => {
  const content = '<style>figure { margin:0 }</style><h2 id="intro">前言</h2>';
  const toc = require('hexo/lib/plugins/helper/toc')(content, { list_number: false });
  const p = page('<nav class="site-nav"></nav>' + renderPost({ content }, toc), (window) => {
    const nav = window.document.querySelector('.desktop-toc nav');
    window.document.querySelector('#intro').getBoundingClientRect = () => ({ top: 420 });
    nav.getBoundingClientRect = () => ({ top: 100, height: 400, bottom: 500 });
    nav.querySelector('.toc').getBoundingClientRect = () => ({ top: 100 });
    nav.querySelector('a').getBoundingClientRect = () => ({ top: 100, bottom: 152, height: 52 });
  });
  const list = p.document.querySelector('.desktop-toc .toc');
  assert.equal(list.querySelector('[aria-current]')?.hash, '#intro');
  assert.equal(list.style.getPropertyValue('--marker-top'), '0px');
  assert.equal(list.style.getPropertyValue('--marker-height'), '52px');
  assert.ok(p.document.querySelector('.site-nav .mobile-toc-trigger'));
  p.close();
});

test('开场不选中目录，章节到达判定线才同步高亮，回滚开场后清除', () => {
  const frames = [];
  let firstTop = 600;
  const toc = '<ol class="toc"><li><a class="toc-link" href="#one">一</a></li><li><a class="toc-link" href="#two">二</a></li></ol>';
  const p = page(renderPost({ content: '<p>开场</p><h2 id="one">一</h2><h2 id="two">二</h2>' }, toc), (window) => {
    window.requestAnimationFrame = callback => frames.push(callback);
    window.document.querySelector('#one').getBoundingClientRect = () => ({ top: firstTop });
    window.document.querySelector('#two').getBoundingClientRect = () => ({ top: firstTop + 400 });
  });
  assert.equal(p.document.querySelectorAll('.toc-link[aria-current]').length, 0);

  // 覆盖判定线前后及回滚，确保桌面和手机不会残留旧章节的高亮。
  for (const [top, expected] of [[121, []], [120, ['#one', '#one']], [-280, ['#two', '#two']], [121, []]]) {
    firstTop = top;
    p.window.dispatchEvent(new p.window.Event('scroll'));
    frames.shift()();
    assert.deepEqual([...p.document.querySelectorAll('.toc-link[aria-current="location"]')].map(link => link.hash), expected);
  }
  p.close();
});

test('桌面与手机目录同步高亮，滚动落点跨过判定线时无需新的交叉事件', () => {
  const frames = [];
  let secondTop = 140;
  const p = page('<a class="toc-link" href="#第二节">桌面目录</a><details class="mobile-toc" open><a class="toc-link" href="#第二节">手机目录</a></details><article id="article-content"><h2 id="第一节">一</h2><h2 id="第二节">二</h2></article>', (window) => {
    window.requestAnimationFrame = callback => frames.push(callback);
    window.document.querySelector('#第一节').getBoundingClientRect = () => ({ top: -200 });
    window.document.querySelector('#第二节').getBoundingClientRect = () => ({ top: secondTop });
  });
  assert.equal(p.document.querySelectorAll('[aria-current="location"]').length, 0);
  secondTop = 76;
  p.window.dispatchEvent(new p.window.Event('scroll'));
  p.window.dispatchEvent(new p.window.Event('scroll'));
  assert.equal(frames.length, 1, '同一帧的滚动事件只计算一次');
  frames.shift()();
  assert.equal(p.document.querySelectorAll('[aria-current="location"]').length, 2);
  p.document.querySelector('details a').click();
  assert.equal(p.document.querySelector('details').open, false);
  p.close();
});

// 用文档坐标模拟浏览器滚动，让标题和正文底部随同一帧的滚动位置变化。
function tocPage(positions, height, configure = () => {}) {
  const content = positions.map((_, i) => `<h2 id="s${i}">章节 ${i}</h2>`).join('');
  const toc = require('hexo/lib/plugins/helper/toc')(content, { list_number: false });
  return page(renderPost({ content }, toc), (window) => {
    window.innerHeight = 800;
    Object.defineProperty(window.document.documentElement, 'scrollHeight', { value: height });
    window.requestAnimationFrame = callback => callback();
    window.document.querySelector('#article-content').getBoundingClientRect = () => ({ bottom: height - 120 - window.scrollY });
    positions.forEach((_, i) => {
      window.document.querySelector(`#s${i}`).getBoundingClientRect = () => ({ top: positions[i] - window.scrollY });
    });
    configure(window);
  });
}

test('点击目录直接高亮目标，经过中间章节保持选中，滚轮接管后恢复跟随', () => {
  const p = tocPage([100, 600, 1200], 2300);
  const links = p.document.querySelectorAll('.desktop-toc .toc-link');
  // 让点击先经过文档级锚点处理，再阻止 jsdom 自行修改 hash。
  p.window.addEventListener('click', event => event.preventDefault());
  links[2].click();
  assert.equal(links[2].getAttribute('aria-current'), 'location');
  p.window.scrollY = 520;
  p.window.dispatchEvent(new p.window.Event('scroll'));
  assert.equal(links[2].getAttribute('aria-current'), 'location');
  p.document.body.dispatchEvent(new p.window.WheelEvent('wheel', { bubbles: true, deltaY: 40 }));
  p.window.scrollY += 40;
  p.window.dispatchEvent(new p.window.Event('scroll'));
  assert.equal(links[1].getAttribute('aria-current'), 'location');
  assert.equal(links[2].hasAttribute('aria-current'), false);
  p.close();
});

test('同页后退和前进以浏览器恢复的阅读位置为准，不锁定地址里的旧章节', () => {
  const p = tocPage([100, 600, 1200, 1800], 3100);
  const { window, document } = p;
  const links = document.querySelectorAll('.desktop-toc .toc-link');
  // 由测试控制地址与滚动位置，保留站点实际的点击处理。
  window.addEventListener('click', event => event.preventDefault());
  window.scrollTo = () => assert.fail('同页历史导航不应改写浏览器的滚动位置');

  // 模拟先更新地址、再恢复正文、最后派发 hashchange 的原生导航顺序。
  function navigate(hash, y) {
    window.history.replaceState(null, '', hash);
    window.dispatchEvent(new window.PopStateEvent('popstate'));
    window.scrollY = y;
    window.dispatchEvent(new window.Event('scroll'));
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
  }

  links[0].click();
  navigate('#s0', 0);
  document.body.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true }));
  window.scrollY = 520;
  window.dispatchEvent(new window.Event('scroll'));
  assert.equal(links[1].getAttribute('aria-current'), 'location');
  links[2].click();
  navigate('#s2', 520);
  assert.equal(links[2].getAttribute('aria-current'), 'location', '主动跳转中经过其他章节时保持目标高亮');
  window.scrollY = 1120;
  window.dispatchEvent(new window.Event('scroll'));

  for (const [hash, y, expected] of [['#s0', 520, '#s1'], ['#s2', 1720, '#s3']]) {
    navigate(hash, y);
    const selected = document.querySelectorAll('.toc-link[aria-current="location"]');
    assert.deepEqual([...selected].map(link => link.hash), [expected, expected], '桌面和手机目录都应跟随正文');
  }
  p.close();
});

test('同页历史若只回到旧锚点，按每次离开的阅读位置纠正，前进和重复章节互不覆盖', t => {
  const positions = [100, 600, 1200, 1800];
  let headerHeight = 108;
  const first = { hash: '#s0' }, second = { hash: '#s2' }, repeat = { hash: '#s0' };
  const { window, document, close } = tocPage(positions, 3100, w => {
    const header = w.document.createElement('header');
    header.className = 'site-header';
    header.getBoundingClientRect = () => ({ height: headerHeight });
    w.document.body.prepend(header);
    w.navigation = new w.EventTarget();
    w.navigation.currentEntry = first;
    w.history.replaceState(null, '', first.hash);
  });
  t.after(close);
  const scrolls = [];
  window.scrollTo = ({ top, behavior }) => {
    assert.equal(behavior, 'instant');
    scrolls.push(top);
    window.scrollY = top;
  };
  // 先手动阅读，再切换历史项。浏览器在 popstate 和 hashchange 之间滚回地址栏的标题。
  function jump(fromY, destination, browserY, type, clickTarget) {
    window.scrollY = fromY;
    document.body.dispatchEvent(new window.WheelEvent('wheel', { bubbles: true }));
    clickTarget?.click();
    const event = Object.assign(new window.Event('navigate'), { hashChange: true, navigationType: type });
    window.navigation.dispatchEvent(event);
    window.navigation.currentEntry = destination;
    window.history.replaceState(null, '', destination.hash);
    window.dispatchEvent(new window.PopStateEvent('popstate'));
    window.scrollY = browserY;
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    return window.scrollY;
  }
  assert.equal(jump(537, second, 1120, 'push'), 1120);
  assert.equal(jump(1740, first, 20, 'traverse'), 537);
  assert.deepEqual([...document.querySelectorAll('.toc-link[aria-current]')].map(a => a.hash), ['#s1', '#s1']);
  assert.equal(jump(648, second, 1120, 'traverse'), 1740);
  assert.equal(jump(1790, repeat, 20, 'push'), 20, '新点的同名章节不套用旧位置');
  assert.equal(jump(210, second, 1790, 'traverse'), 1790, '浏览器恢复正确时不重复滚动');
  assert.equal(jump(1720, first, 20, 'traverse'), 648, '再次离开后以后一次位置为准');
  assert.deepEqual(scrolls, [537, 1740, 648]);

  // 点击先把目录高亮切到目标，保存离开位置时仍要按正文实际显示的章节计算。
  window.addEventListener('click', event => event.preventDefault());
  const link = document.querySelector('.desktop-toc a[href="#s2"]');
  assert.equal(jump(452, { hash: '#s2' }, 1120, 'push', link), 1120);
  positions[1] += 130;
  positions[2] += 280;
  headerHeight = 75;
  assert.equal(jump(1120, first, 20, 'traverse'), 615, '排版改变后，标题仍离导航下沿 40 像素');
  assert.equal(document.querySelector('.desktop-toc [aria-current]').hash, '#s1');
});

test('没有 Navigation API 时，从带锚点的文章点击目录也能恢复阅读点，保留其他历史数据', t => {
  const { window, document, close } = tocPage([100, 600, 1200], 2500);
  t.after(close);
  window.addEventListener('click', event => event.preventDefault());
  window.history.replaceState({ other: 7 }, '', '#s0');
  window.scrollY = 545;
  document.querySelector('.desktop-toc a[href="#s2"]').click();
  const saved = window.history.state;
  window.history.replaceState(null, '', '#s2');
  window.dispatchEvent(new window.HashChangeEvent('hashchange'));
  window.history.replaceState(saved, '', '#s0');
  window.scrollY = 20;
  window.scrollTo = ({ top }) => { window.scrollY = top; };
  window.dispatchEvent(new window.HashChangeEvent('hashchange'));
  assert.equal(window.scrollY, 545);
  assert.equal(window.history.state.other, 7);
  assert.equal(window.history.length, 1, '保存位置不应添加额外的历史记录');
});

test('短文滚到底时，末节标题无法到达判定线也能高亮', () => {
  const p = tocPage([100, 700], 1000);
  const links = p.document.querySelectorAll('.desktop-toc .toc-link');
  assert.equal(links[0].getAttribute('aria-current'), 'location');
  p.window.scrollY = 200;
  p.window.dispatchEvent(new p.window.Event('scroll'));
  assert.equal(links[1].getAttribute('aria-current'), 'location');
  p.close();
});

test('当前目录项越界时只移动目录自身，已经可见时保持不动', () => {
  const frames = [];
  let secondTop = 140;
  const p = page('<aside class="desktop-toc"><a class="toc-link" href="#one">一</a><a class="toc-link" href="#two">二</a></aside><article id="article-content"><h2 id="one">一</h2><h2 id="two">二</h2></article>', (window) => {
    window.requestAnimationFrame = callback => frames.push(callback);
    window.scrollTo = () => assert.fail('目录跟随不应滚动正文');
    window.HTMLElement.prototype.scrollIntoView = () => assert.fail('不能通过 scrollIntoView 拉动正文');
    window.document.querySelector('#one').getBoundingClientRect = () => ({ top: -100 });
    window.document.querySelector('#two').getBoundingClientRect = () => ({ top: secondTop });
    window.document.querySelector('aside').getBoundingClientRect = () => ({ top: 32, bottom: 500, height: 468 });
    window.document.querySelector('[href="#one"]').getBoundingClientRect = () => ({ top: 90, bottom: 120 });
    window.document.querySelector('[href="#two"]').getBoundingClientRect = () => ({ top: 540, bottom: 570 });
  });
  const toc = p.document.querySelector('aside');
  assert.equal(toc.scrollTop, 0);
  secondTop = 76;
  p.window.dispatchEvent(new p.window.Event('scroll'));
  frames.shift()();
  assert.equal(toc.scrollTop, 78);
  p.window.dispatchEvent(new p.window.Event('scroll'));
  frames.shift()();
  assert.equal(toc.scrollTop, 78, '同一章节不重复拉动目录');
  p.close();
});

test('手机目录复用原有列表，关闭和选章保留背景位置并返回触发入口', () => {
  const toc = '<ol class="toc"><li><a class="toc-link" href="#section">章节</a></li></ol>';
  const p = page(renderPost({ content: '<h2 id="section">章节</h2>' }, toc), (window) => {
    window.requestAnimationFrame = () => {};
    window.scrollTo = () => assert.fail('打开或关闭目录不应滚动正文');
    window.scrollY = 1600;
  });
  const dialog = p.document.querySelector('#mobile-toc-dialog');
  const trigger = p.document.querySelector('.mobile-toc-trigger');
  const summary = p.document.querySelector('.mobile-toc summary');
  assert.equal(p.document.querySelector('.mobile-toc nav'), null);
  assert.equal(p.document.querySelectorAll('.toc-link').length, 2, '只有桌面和手机各一份列表');
  trigger.click();
  assert.equal(dialog.open, true);
  assert.ok(p.document.documentElement.classList.contains('toc-open'));
  p.document.querySelector('[data-close-toc]').click();
  assert.equal(dialog.open, false);
  assert.equal(p.document.activeElement, trigger);
  assert.ok(!p.document.documentElement.classList.contains('toc-open'));
  assert.equal(p.window.scrollY, 1600);
  summary.click();
  assert.equal(dialog.open, true);
  assert.equal(summary.parentElement.open, false);
  dialog.querySelector('a').click();
  assert.equal(dialog.open, false);
  assert.equal(p.document.activeElement, summary);
  p.close();
});

test('无目录文章不输出入口，缺少原生弹层支持时保留页首 details', () => {
  const toc = '<ol class="toc"><li><a class="toc-link" href="#section">章节</a></li></ol>';
  for (const [options, contents] of [[{}, ''], [{ no_toc: true }, toc]]) {
    const p = page(renderPost(options, contents));
    assert.equal(p.document.querySelector('.mobile-toc-trigger'), null);
    assert.equal(p.document.querySelector('#mobile-toc-dialog'), null);
    p.close();
  }
  const p = page(renderPost({}, toc), (window) => {
    window.HTMLDialogElement.prototype.showModal = undefined;
  });
  assert.ok(p.document.querySelector('.mobile-toc nav'));
  assert.ok(!p.document.documentElement.classList.contains('mobile-toc-ready'));
  p.close();
});

test('Mermaid 切换主题时丢弃过期渲染，保留原始图表源', async () => {
  let releaseFirst;
  let renders = 0;
  const themes = [];
  const sources = [];
  const p = page('<pre class="mermaid">graph LR\nA[第一行<br/>第二行] --> B</pre>', (window) => {
    window.mermaid = {
      initialize: (config) => { themes.push(config.theme); },
      render: async (id, source) => {
        sources.push(source);
        renders++;
        if (renders === 1) await new Promise((resolve) => { releaseFirst = resolve; });
        return { svg: `<svg data-render="${id}"></svg>` };
      },
    };
  });
  await settle();
  p.document.querySelector('input[value="light"]').click();
  releaseFirst();
  await settle();
  assert.deepEqual(themes, ['dark', 'default']);
  assert.equal(p.document.querySelector('.mermaid svg').dataset.render, 'diagram-2-0');
  assert.equal(sources[0], sources[1]);
  assert.ok(sources[0].includes('<br/>'));
  p.close();
});

test('只有主动点击当前页锚点才在导航开始时启用平滑滚动，后退保持浏览器默认行为', () => {
  const frames = [];
  const p = page('<a href="#intro">本页</a><a href="/other/#intro">其他文章</a><h2 id="intro">开头</h2>', window => {
    window.requestAnimationFrame = fn => frames.push(fn);
  });
  const [local, other] = p.document.links;
  const root = p.document.documentElement;
  // 让事件经过站点监听后再取消实际导航，核对默认动作没有被脚本接管。
  p.window.addEventListener('click', e => e.preventDefault());
  other.click();
  local.dispatchEvent(new p.window.MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
  assert.equal(frames.length, 0);
  local.click();
  assert.ok(root.classList.contains('anchor-jump'));
  frames.shift()();
  p.window.dispatchEvent(new p.window.Event('popstate'));
  assert.equal(root.classList.contains('anchor-jump'), false);
  p.close();
});

test('后退到含旧锚点的长文时，异步绘图不能把阅读位置拉回旧章节', async () => {
  const frames = [];
  let scrolls = 0;
  const p = page('<article id="article-content"><pre class="mermaid">graph LR; A --> B</pre><h2 id="faq">FAQ</h2></article>', window => {
    window.performance.getEntriesByType = () => [{ type: 'back_forward' }];
    window.history.replaceState(null, '', '#faq');
    window.requestAnimationFrame = fn => frames.push(fn);
    window.document.querySelector('h2').scrollIntoView = () => scrolls++;
    window.mermaid = { initialize() {}, render: async () => ({ svg: '<svg></svg>' }) };
  });
  await settle();
  while (frames.length) frames.shift()();
  assert.equal(scrolls, 0);
  p.close();
});

test('初始 hash 等绘图与布局帧完成后仅校准一次', async () => {
  const frames = [];
  const scrolls = [];
  let finishDiagram;
  const p = page('<article id="article-content"><pre class="mermaid">graph LR; A --> B</pre><h2 id="常见问题">FAQ</h2></article>', (window) => {
    window.history.replaceState(null, '', '#常见问题');
    window.requestAnimationFrame = (callback) => frames.push(callback);
    window.document.querySelector('h2').scrollIntoView = (options) => scrolls.push(options);
    window.mermaid = {
      initialize() {},
      render: () => new Promise((resolve) => { finishDiagram = () => resolve({ svg: '<svg></svg>' }); }),
    };
  });
  await settle();
  assert.equal(frames.length, 0);
  assert.equal(scrolls.length, 0);
  finishDiagram();
  await settle();
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.equal(scrolls.length, 0);
  frames.shift()();
  assert.equal(scrolls.length, 1);
  assert.equal(scrolls[0].behavior, 'instant');
  assert.equal(scrolls[0].block, 'start');
  p.window.dispatchEvent(new p.window.Event('load'));
  await settle();
  assert.equal(scrolls.length, 1);
  p.close();
});

test('读者已操作或 hash 已改变时，不抢回初始章节位置', async () => {
  for (const interaction of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'hashchange', 'changed-hash']) {
    const frames = [];
    let scrolls = 0;
    const p = page('<article id="article-content"><pre class="mermaid">graph LR; A --> B</pre><h2 id="faq">FAQ</h2></article>', (window) => {
      window.history.replaceState(null, '', '#faq');
      window.requestAnimationFrame = (callback) => frames.push(callback);
      window.document.querySelector('h2').scrollIntoView = () => scrolls++;
      window.mermaid = { initialize() {}, render: async () => ({ svg: '<svg></svg>' }) };
    });
    await settle();
    if (interaction === 'changed-hash') p.window.history.replaceState(null, '', '#another-section');
    else p.window.dispatchEvent(new p.window.Event(interaction));
    while (frames.length) frames.shift()();
    assert.equal(scrolls, 0, interaction);
    p.close();
  }
});

test('留言深链接也在正文绘图后校准，页脚锚点不受影响', async () => {
  for (const target of ['article-comments-title', 'footer']) {
    const frames = [];
    let scrolls = 0;
    const p = page('<article class="reading-article"><div id="article-content"><pre class="mermaid">graph LR; A --> B</pre></div><h2 id="article-comments-title">留言</h2></article><footer id="footer">页脚</footer>', (window) => {
      window.history.replaceState(null, '', `#${target}`);
      window.requestAnimationFrame = (callback) => frames.push(callback);
      window.document.getElementById(target).scrollIntoView = () => scrolls++;
      window.mermaid = { initialize() {}, render: async () => ({ svg: '<svg></svg>' }) };
    });
    await settle();
    while (frames.length) frames.shift()();
    assert.equal(scrolls, target === 'article-comments-title' ? 1 : 0);
    p.close();
  }
});

// 模拟导航换行后的实际高度，确认锚点偏移随布局更新。
test('吸顶导航将初始高度和换行后的高度同步到滚动偏移', () => {
  let resizeHeader;
  let height = 91;
  const p = page('<header class="site-header"></header>', (window) => {
    window.document.querySelector('.site-header').getBoundingClientRect = () => ({ height });
    window.ResizeObserver = class {
      constructor(callback) { resizeHeader = callback; }
      observe() {}
    };
  });
  assert.equal(p.document.documentElement.style.getPropertyValue('--header-height'), '91px');
  height = 160;
  resizeHeader();
  assert.equal(p.document.documentElement.style.getPropertyValue('--header-height'), '160px');
  p.close();
});
