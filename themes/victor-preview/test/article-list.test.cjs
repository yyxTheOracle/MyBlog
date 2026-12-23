const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

// JSDOM 不执行布局与真实输入模式，只模拟浏览器返回的几何和伪类状态。
function page(kind) {
  const links = ['甲', '乙', '丙'].map(title =>
    `<a class="${kind}-row" ${kind === 'browse' ? 'data-browse-row' : ''} href="/${title}"><span>${title}</span></a>`);
  const dom = new JSDOM(`<div class="${kind}-list"><div class="${kind}-marker"></div>${links.join('')}</div>`, { runScripts: 'outside-only' });
  const { window } = dom;
  const document = window.document;
  const list = document.querySelector('div');
  const rows = [...document.querySelectorAll('a')];
  const state = { hover: null, keyboard: false, height: 80, top: 100 };
  const nativeMatches = window.Element.prototype.matches;
  window.Element.prototype.matches = function (selector) {
    if (selector === ':hover') return state.hover === this;
    if (selector === ':focus-visible') return state.keyboard && document.activeElement === this;
    return nativeMatches.call(this, selector);
  };
  let resized;
  window.ResizeObserver = class { constructor(callback) { resized = callback; } observe() {} };
  document.fonts = { ready: Promise.resolve() };
  rows.forEach((row, index) => {
    Object.defineProperty(row, 'offsetTop', { get: () => index * state.top });
    Object.defineProperty(row, 'offsetHeight', { get: () => state.height });
  });
  window.eval(readFileSync(require.resolve('../source/js/article-list.js'), 'utf8'));
  return {
    window, document, rows, list, state, resize: () => resized(), close: () => window.close(),
    // 行间移动时，关联目标可能是另一行里的标题或箭头。
    pointer(row, type, pointerType = 'mouse', relatedTarget = null) {
      state.hover = type === 'pointerenter' && pointerType !== 'touch' ? row : null;
      const event = new window.MouseEvent(type, { relatedTarget });
      Object.defineProperty(event, 'pointerType', { value: pointerType });
      row.dispatchEvent(event);
    },
  };
}

test('底色只在相邻文章间滑动，跨行、重新进入和首次聚焦时直接定位', () => {
  for (const kind of ['cursor', 'browse']) {
    const p = page(kind);
    const [first, second, last] = p.rows;
    // 只检查是否启用行间过渡，实际运动由浏览器和系统动效偏好决定。
    const tracking = () => p.list.classList.contains('tracking-row');
    p.pointer(last, 'pointerenter');
    assert.equal(tracking(), false);
    p.pointer(last, 'pointerleave', 'mouse', second.firstElementChild);
    p.pointer(second, 'pointerenter', 'mouse', last.firstElementChild);
    assert.equal(tracking(), true);
    p.pointer(second, 'pointerleave');
    p.pointer(first, 'pointerenter');
    assert.equal(tracking(), false);
    p.pointer(first, 'pointerleave', 'mouse', last);
    p.pointer(last, 'pointerenter', 'mouse', first);
    assert.equal(tracking(), false);
    assert.equal(p.list.style.getPropertyValue('--marker-y'), '200px');
    p.pointer(last, 'pointerleave');
    p.state.keyboard = true;
    second.focus();
    assert.equal(tracking(), false);
    first.focus();
    assert.equal(tracking(), true);
    last.focus();
    assert.equal(tracking(), false);
    p.close();
  }
});

test('精选光斑相对卡片定位，每帧取最后一次移动，触屏和减少动态不跟随', () => {
  const dom = new JSDOM('<a class="featured-post" href="/a"><h3>随笔</h3></a>', { runScripts: 'outside-only' });
  const { window } = dom;
  const card = window.document.querySelector('a');
  card.getBoundingClientRect = () => ({ left: 50, top: 90 });
  const frames = [];
  const canFollow = { matches: true };
  window.matchMedia = () => canFollow;
  window.requestAnimationFrame = callback => frames.push(callback);
  window.eval(readFileSync(require.resolve('../source/js/article-list.js'), 'utf8'));
  // 在子元素上移动时也以整张卡片为坐标系。
  function move(x, pointerType = 'mouse') {
    const event = new window.MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: 140 });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    card.querySelector('h3').dispatchEvent(event);
  }
  move(80);
  move(110);
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.equal(card.style.getPropertyValue('--spot'), '60px 50px');
  move(130, 'touch');
  canFollow.matches = false;
  move(170);
  assert.equal(frames.length, 0);
  window.close();
});

test('两种文章列表默认不高亮，鼠标离开和普通点击焦点不会留下 hover', async () => {
  for (const kind of ['cursor', 'browse']) {
    const p = page(kind);
    assert.equal(p.document.querySelector('.is-active'), null);
    p.pointer(p.rows[1], 'pointerenter');
    assert.equal(p.document.querySelector('.is-active'), p.rows[1]);
    assert.equal(p.list.style.getPropertyValue('--marker-y'), '100px');
    assert.equal(p.list.style.getPropertyValue('--marker-height'), '80px');
    p.rows[1].focus();
    p.pointer(p.rows[1], 'pointerleave');
    assert.equal(p.document.activeElement, p.rows[1]);
    assert.equal(p.document.querySelector('.is-active'), null);
    assert.equal(p.list.style.getPropertyValue('--marker-opacity'), '0');
    p.resize();
    await Promise.resolve();
    assert.equal(p.document.querySelector('.is-active'), null, '字体或布局更新不能恢复已离开的高亮');
    p.rows[0].focus();
    assert.equal(p.document.querySelector('.is-active'), null, '普通脚本或鼠标 focus 不等于键盘焦点');
    p.close();
  }
});

test('键盘焦点在鼠标离开后恢复，尺寸变化重新对齐；触屏不模拟 hover', async () => {
  for (const kind of ['cursor', 'browse']) {
    const p = page(kind);
    p.pointer(p.rows[1], 'pointerenter', 'touch');
    assert.equal(p.document.querySelector('.is-active'), null);
    p.state.keyboard = true;
    p.rows[0].focus();
    assert.equal(p.document.querySelector('.is-active'), p.rows[0]);
    p.pointer(p.rows[1], 'pointerenter');
    p.state.height = 130;
    p.state.top = 160;
    p.resize();
    assert.equal(p.list.style.getPropertyValue('--marker-y'), '160px');
    assert.equal(p.list.style.getPropertyValue('--marker-height'), '130px');
    p.pointer(p.rows[1], 'pointerleave');
    assert.equal(p.document.querySelector('.is-active'), p.rows[0]);
    p.rows[0].blur();
    assert.equal(p.document.querySelector('.is-active'), null);
    await Promise.resolve();
    assert.equal(p.list.style.getPropertyValue('--marker-opacity'), '0');
    p.close();
  }
});
