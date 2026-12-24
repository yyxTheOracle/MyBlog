const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

const script = readFileSync(require.resolve('../source/js/project-video.js'), 'utf8');
const videoMarkup = readFileSync(require.resolve('../layout/index.ejs'), 'utf8').match(/<figure class="project-demo">[\s\S]*?<\/figure>/)[0];

// 只模拟媒体播放和可见性边界，不读取视频文件或访问网络。
function player({ reduced = false, observer = true, opening = false, playResult = () => Promise.resolve() } = {}) {
  const dom = new JSDOM(`<header class="site-header"><input type="checkbox" id="home-motion" checked></header><div class="home-shell">${videoMarkup}</div>`, {
    url: 'http://localhost:4302/', runScripts: 'outside-only',
  });
  const { window } = dom;
  const video = window.document.querySelector('video');
  const state = { paused: true, hidden: false, plays: 0, headerHeight: 75 };
  const header = window.document.querySelector('header');
  Object.defineProperty(header, 'offsetHeight', { get: () => state.headerHeight });
  let resize, topInset;
  window.ResizeObserver = class {
    constructor(callback) { resize = callback; }
    observe() {}
  };
  let observe;
  const arrival = new window.EventTarget();
  arrival.animationName = 'home-arrive';
  window.document.querySelector('.home-shell').getAnimations = () => opening ? [arrival] : [];
  const media = { matches: reduced, addEventListener: (_, callback) => { media.change = callback; } };
  window.matchMedia = () => media;
  Object.defineProperty(window.document, 'hidden', { get: () => state.hidden });
  Object.defineProperty(video, 'paused', { get: () => state.paused });
  video.play = () => {
    state.plays++;
    state.paused = false;
    video.dispatchEvent(new window.Event('play'));
    return playResult();
  };
  video.pause = () => {
    if (state.paused) return;
    state.paused = true;
    video.dispatchEvent(new window.Event('pause'));
  };
  if (observer) {
    window.IntersectionObserver = class {
      constructor(callback, options) {
        observe = entries => callback(entries, this);
        topInset = -parseInt(options.rootMargin, 10);
      }
      observe() {}
      disconnect() {}
    };
  }
  window.eval(readFileSync(require.resolve('../source/js/home.js'), 'utf8'));
  window.eval(script);
  window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
  return {
    video, state, media, motion: window.document.querySelector('#home-motion'),
    reveal(type) { arrival.dispatchEvent(new window.Event(type)); },
    // 同一帧可能既记录初始位置，也记录锚点跳转后的位置。
    visible(...ratios) { observe(ratios.map(ratio => ({ target: video, isIntersecting: ratio > 0, intersectionRatio: ratio }))); },
    // 视频底边固定在第 99 像素，模拟页头换行后完全覆盖视频、再恢复单行。
    resizeHeader(height) {
      state.headerHeight = height;
      resize?.();
      this.visible(99 > topInset ? 0.1 : 0);
    },
    hidden(value) {
      state.hidden = value;
      window.document.dispatchEvent(new window.Event('visibilitychange'));
    },
    close() { window.close(); },
  };
}

// 等待播放 Promise 的结果处理，不使用真实播放时长。
async function settle() {
  await new Promise(setImmediate);
}

test('没有 IntersectionObserver 时只显示静态封面', () => {
  const p = player({ observer: false });
  assert.equal(p.video.controls, false);
  assert.equal(p.video.getAttribute('poster'), '/assets/electron-tiangong/reply-demo-poster.webp');
  assert.equal(p.state.plays, 0);
  p.close();
});

test('页头从单行变双行挡住视频时暂停，切回宽屏时恢复', () => {
  const p = player();
  try {
    p.resizeHeader(75);
    assert.equal(p.video.paused, false);
    p.resizeHeader(108);
    assert.equal(p.video.paused, true);
    p.resizeHeader(75);
    assert.equal(p.video.paused, false);
  } finally {
    p.close();
  }
});

test('直达精选时按同一批回调的最后位置播放，点击封面不会切换播放', async () => {
  const p = player();
  p.visible(0, 0.5);
  await settle();
  assert.equal(p.video.paused, false);
  p.video.click();
  assert.equal(p.video.paused, false);
  p.visible(1, 0);
  assert.equal(p.video.paused, true);
  p.close();
});

test('首页统一开关在切换视口或标签后仍然有效', async () => {
  const p = player();
  p.visible(1);
  await settle();
  p.motion.click();
  assert.equal(p.video.paused, true);
  p.visible(0);
  p.visible(1);
  p.hidden(true);
  p.hidden(false);
  assert.equal(p.state.plays, 1);
  p.motion.click();
  await settle();
  assert.equal(p.video.paused, false);
  assert.equal(p.state.plays, 2);
  p.close();
});

test('可见性回调之前已有 WebP 封面，不预取视频或触发播放', () => {
  const p = player();
  assert.equal(p.video.getAttribute('poster'), '/assets/electron-tiangong/reply-demo-poster.webp');
  assert.equal(p.video.preload, 'none');
  assert.equal(p.state.plays, 0);
  p.close();
});

test('首屏可见时等揭幕结束或跳过才自动播放，期间已离屏则不播放', () => {
  for (const type of ['finish', 'cancel']) {
    const p = player({ opening: true });
    p.visible(1);
    assert.equal(p.state.plays, 0);
    p.reveal(type);
    assert.equal(p.state.plays, 1);
    p.close();
  }
  const p = player({ opening: true });
  p.visible(1);
  p.visible(0);
  p.reveal('finish');
  assert.equal(p.state.plays, 0);
  p.close();
});

test('进入视口即静音循环播放，离屏和后台暂停，回来后恢复', async () => {
  const p = player();
  assert.equal(p.video.controls, false);
  p.visible(0.01);
  await settle();
  assert.equal(p.video.muted, true);
  assert.equal(p.video.loop, true);
  assert.equal(p.video.paused, false);
  p.visible(0);
  assert.equal(p.video.paused, true);
  p.visible(1);
  await settle();
  p.hidden(true);
  assert.equal(p.video.paused, true);
  p.hidden(false);
  await settle();
  assert.equal(p.video.paused, false);
  assert.equal(p.state.plays, 3);
  p.close();
});

test('未完成的播放晚返回，也不能让离屏、后台或用户暂停的视频继续播放', async () => {
  for (const leave of [p => p.visible(0), p => p.hidden(true), p => p.motion.click()]) {
    let complete;
    const p = player({ playResult: () => new Promise(resolve => { complete = resolve; }) });
    p.visible(1);
    leave(p);
    assert.equal(p.video.paused, true);
    // 模拟底层播放晚完成，媒体状态被旧请求改回播放。
    p.state.paused = false;
    complete();
    await settle();
    assert.equal(p.video.paused, true);
    p.close();
  }
});

test('系统减少动态效果时保持静态封面，偏好变化立即生效', async () => {
  const p = player({ reduced: true });
  p.visible(0.1);
  assert.equal(p.state.plays, 0);
  assert.equal(p.video.controls, false);
  p.motion.click();
  p.motion.click();
  assert.equal(p.state.plays, 0);
  p.media.matches = false;
  p.media.change();
  await settle();
  assert.equal(p.video.paused, false);
  p.media.matches = true;
  p.media.change();
  assert.equal(p.video.controls, false);
  assert.equal(p.video.paused, true);
  p.close();
});

test('自动播放被拒后不显示播放器也不重复尝试播放', async () => {
  const p = player({ playResult: () => Promise.reject(new Error('NotAllowedError')) });
  p.visible(1);
  await settle();
  assert.equal(p.video.paused, true);
  assert.equal(p.video.controls, false);
  assert.equal(p.video.getAttribute('poster'), '/assets/electron-tiangong/reply-demo-poster.webp');
  p.visible(0);
  p.visible(1);
  assert.equal(p.state.plays, 1);
  p.close();
});

test('旧播放请求晚失败，不影响重新进入视口后的正常播放', async () => {
  let reject;
  let calls = 0;
  const p = player({ playResult: () => calls++ === 0 ? new Promise((_, fail) => { reject = fail; }) : Promise.resolve() });
  p.visible(1);
  p.visible(0);
  p.visible(1);
  await settle();
  reject(new Error('AbortError'));
  await settle();
  assert.equal(p.video.paused, false);
  assert.equal(p.video.controls, false);
  p.close();
});
