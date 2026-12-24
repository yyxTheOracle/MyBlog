const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const ejs = require('ejs');
const { JSDOM } = require('jsdom');

const layout = readFileSync(require.resolve('../layout/layout.ejs'), 'utf8');

test('只有首页首屏提前下载标题字体和对应尺寸的海景，分页和其他页面仍按需加载', () => {
  for (const [home, current, path, type] of [
    [true, 1, '', ''], [true, undefined, '', ''], [true, 2, 'page/2/', ''],
    [false, undefined, 'archives/', ''], [false, undefined, 'about/', 'about'],
    [false, undefined, 'post/example.html', ''],
  ]) {
    // 通过真实模板验证页面范围，避免把首页字体也强制下载到文章阅读页。
    const dom = new JSDOM(ejs.render(layout, {
      body: '', page: { path, current, type }, config: { title: '博客', description: '' }, home_styles: () => '', partial: () => '',
      is_home: () => home, is_post: () => false, is_archive: () => path === 'archives/',
      is_category: () => false, is_tag: () => false, open_graph: () => '', date: () => '2026',
    }));
    try {
      const links = [...dom.window.document.querySelectorAll('link[rel="preload"][as="font"]')];
      const firstPage = home && current !== 2;
      const expected = firstPage ? ['/fonts/victor-serif-home-v1.woff2'] : [];
      assert.deepEqual(links.map(link => link.getAttribute('href')), expected);
      const fullFontCss = dom.window.document.querySelector('link[href="/css/fonts.css"]');
      assert.equal(Boolean(fullFontCss), current === 2 || path === 'archives/' || type === 'about');
      const css = readFileSync(require.resolve('../source/css/home.css'), 'utf8');
      const scenes = [...dom.window.document.querySelectorAll('link[rel="preload"][as="image"]')];
      assert.deepEqual(scenes.map(link => link.media), firstPage ? ['(max-width:800px)', '(width > 800px)'] : []);
      assert.equal(Boolean(dom.window.document.querySelector('script[src="/js/ocean.js"]')), firstPage);
      assert.equal(Boolean(dom.window.document.querySelector('#home-motion[role="switch"]:checked')), firstPage);
      for (const link of scenes) {
        assert.ok(css.includes(`url(${link.getAttribute('href')})`), '海景图与预加载使用同一地址');
      }
      for (const link of links) {
        const href = link.getAttribute('href');
        assert.equal(link.getAttribute('type'), 'font/woff2');
        assert.ok(link.hasAttribute('crossorigin'), '预加载必须与实际字体请求使用相同的 CORS 模式');
        const font = readFileSync(resolve(__dirname, '../source', href.slice(1)));
        assert.equal(font.toString('ascii', 0, 4), 'wOF2');
        assert.ok(font.length < 161820, '首页字体应小于原先四个预加载分片的总大小');
        assert.ok(css.includes(`url(${href})`), '预加载与 CSS 复用同一 URL，避免重复下载');
        assert.ok(dom.window.document.head.contains(link));
      }
    } finally {
      dom.window.close();
    }
  }
});
