'use strict';

const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// 构建时按原先的覆盖顺序内联首页样式，浏览器收到 HTML 就能绘制开屏。
function homeStyles() {
  return ['site', 'avatar-dive', 'home'].map(name =>
    readFileSync(join(__dirname, '../source/css', name + '.css'), 'utf8')
  ).join('\n');
}

if (typeof hexo !== 'undefined') hexo.extend.helper.register('home_styles', homeStyles);
module.exports = homeStyles;
