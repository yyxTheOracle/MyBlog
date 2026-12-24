(() => {
  'use strict';

  const video = document.querySelector('#project-demo');
  if (!video) return;
  if (!('IntersectionObserver' in window)) {
    video.poster = video.dataset.poster;
    return;
  }

  // 只提前一小段准备静态封面，接近卡片时不预取视频。
  const posterObserver = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    video.poster = video.dataset.poster;
    posterObserver.disconnect();
  }, { rootMargin: '200px 0px' });
  posterObserver.observe(video);

  const control = document.querySelector('#home-motion');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let arrival = document.querySelector('.home-shell')?.getAnimations?.().find(item => item.animationName === 'home-arrive');
  let visible = false;
  let blocked = false;
  let request = 0;
  video.muted = true;

  // 只有画面可见、揭幕结束且读者允许动效时才播放。
  function shouldPlay() {
    return visible && !arrival && !document.hidden && !reducedMotion.matches && control?.checked !== false && !blocked;
  }

  // 离屏或切换偏好会中断播放请求。忽略过期结果，浏览器拒播时留在静态封面。
  async function syncPlayback() {
    if (!shouldPlay()) {
      request++;
      video.pause();
      return;
    }
    if (!video.paused) return;
    const current = ++request;
    try {
      await video.play();
      if (!shouldPlay()) video.pause();
    } catch {
      if (current !== request) return;
      blocked = true;
      video.pause();
    }
  }

  // 点击跳过揭幕和自然结束都按此刻的可见性决定是否播放。
  function finishArrival() {
    arrival = null;
    syncPlayback();
  }
  arrival?.addEventListener('finish', finishArrival);
  arrival?.addEventListener('cancel', finishArrival);
  control?.addEventListener('change', syncPlayback);
  document.addEventListener('visibilitychange', syncPlayback);
  reducedMotion.addEventListener('change', syncPlayback);

  // 直达 #featured 时，初始位置和锚点滚动可能在同一批回调内，取最后一次。
  const headerHeight = document.querySelector('.site-header')?.offsetHeight || 0;
  new IntersectionObserver(entries => {
    visible = entries.at(-1).isIntersecting;
    syncPlayback();
  }, { rootMargin: `-${headerHeight}px 0px 0px` }).observe(video);
})();
