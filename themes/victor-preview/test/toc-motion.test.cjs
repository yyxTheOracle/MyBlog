const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');
const toc = require('hexo/lib/plugins/helper/toc');

test('目录独立滚动后按列表坐标定位，父标题和当前子标题重排时同步更新整行高亮', () => {
  const content = '<h2 id="one">父章节的长标题</h2><h3 id="two">需要换行的子章节标题</h3><h2 id="three">后续章节</h2>';
  const sidebar = `<aside class="desktop-toc"><h2>本文目录</h2><nav>${toc(content, { list_number: false })}</nav></aside>`;
  const { window } = new JSDOM(`${sidebar}<article id="article-content">${content}</article>`, {
    url: 'https://example.com/post/demo/', runScripts: 'outside-only',
  });
  const { document } = window;
  const nav = document.querySelector('.desktop-toc nav');
  const list = nav.querySelector('.toc');
  const child = list.querySelector('.toc-child .toc-link');
  window.matchMedia = () => ({ matches: false, addEventListener() {} });
  window.requestAnimationFrame = callback => callback();
  let resize;
  window.ResizeObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(target) { if (target === list) resize = this.callback; }
  };
  // JSDOM 不做排版。正文固定在子章节，目录滚动时列表和子标题在视口中一起移动。
  document.querySelector('#one').getBoundingClientRect = () => ({ top: -500 });
  document.querySelector('#two').getBoundingClientRect = () => ({ top: 64 });
  document.querySelector('#three').getBoundingClientRect = () => ({ top: 700 });
  nav.getBoundingClientRect = () => ({ top: 100, bottom: 244, height: 144 });
  nav.scrollTop = 24;
  list.getBoundingClientRect = () => ({ top: 100 - nav.scrollTop });
  let parentHeight = 84;
  let childHeight = 56;
  child.getBoundingClientRect = () => {
    const top = list.getBoundingClientRect().top + parentHeight;
    return { top, bottom: top + childHeight, height: childHeight };
  };
  const marker = () => ['top', 'height'].map(key => list.style.getPropertyValue('--marker-' + key));

  window.eval(readFileSync(require.resolve('../source/js/site.js'), 'utf8'));
  assert.deepEqual(marker(), ['84px', '56px'], '从链接上沿开始，覆盖包含上下留白的整行');
  // 模拟目录变宽，父子标题各少换一行，正文仍然停在原来的子章节。
  parentHeight = 64;
  childHeight = 36;
  nav.scrollTop = 12;
  resize();
  assert.deepEqual(marker(), ['64px', '36px']);
  assert.equal(nav.scrollTop, 12, '子章节仍在可见区时不拉动目录');
  window.close();
});
