# 标题字体：Noto Serif SC 700

页面以 `Victor Serif` 作为 CSS 别名。首页使用一份本地精简字体，其余使用宋体的页面按 `unicode-range` 加载 Google Fonts 官方分片。

## 首页字体

`victor-serif-home-v1.woff2` 由下方原版分片合并、裁剪，内部名称为 Victor Serif Home，沿用 SIL OFL 1.1，保留原版权信息和许可证地址。首页通过 `../css/home.css` 声明并预加载这一个文件。开屏、主标题、轮换词、精选文章和时间轴标题共用 223 个码位，共 39,632 bytes。标题里的 😝 和后续新增的未收录文字会回退到系统字体。

日常发布无需 Python。需要补字时，在仓库根目录执行以下命令。先构建首页，以便脚本提取最新标题。每次更新请使用新的版本号，同时更新 `home.css`、`layout.ejs` 和字体测试中的文件名，避免浏览器继续使用旧缓存。

```sh
npm run build
python3 -m venv /tmp/victor-blog-font
/tmp/victor-blog-font/bin/python -m pip install fonttools==4.60.2 brotli==1.2.1
/tmp/victor-blog-font/bin/python tools/subset-home-font.py themes/victor-preview/source/fonts/victor-serif-home-v2.woff2
```

## 官方分片

- CSS 来源：https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@700&display=swap
- 字体来源：`https://fonts.gstatic.com/s/notoserifsc/v36/`（各文件精确地址见下表）
- 许可证来源：https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifsc/OFL.txt
- 许可证原文：`OFL.txt`（SIL Open Font License 1.1）
- 获取日期：2026-11-05
- 分片数量：101
- WOFF2 总大小：3,257,732 bytes
- 本地样式：`../css/fonts.css`

只将官方 CSS 的字体 family 改为本地别名、src 改为本地地址；保留全部官方 unicode-range、700 字重和 `font-display: swap`。更新时重新获取上述无 text 参数的 CSS 及完整分片，避免仅按现有文章标题生成字体。

文件名中的 `v36` 标识这套官方字体版本。`source/vercel.json` 为这些版本化字体设置一年浏览器缓存；修改字体二进制时必须使用新版本的文件名，并同步 CSS、预加载与缓存规则，不能覆盖原 URL。

校验时，101 个文件均为有效 WOFF2，使用 Node 内置 Brotli 解压并读取实际 cmap，同时核对 CSS unicode-range。原首页的字形共涉及 14 个范围分片，合计 557,172 bytes，其中 `093 / 095 / 096 / 097` 四个预加载分片合计 161,820 bytes。

| 本地文件 | 官方 URL |
| --- | --- |
| `noto-serif-sc-v36-700-001.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.4.woff2 |
| `noto-serif-sc-v36-700-002.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.5.woff2 |
| `noto-serif-sc-v36-700-003.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.6.woff2 |
| `noto-serif-sc-v36-700-004.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.21.woff2 |
| `noto-serif-sc-v36-700-005.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.22.woff2 |
| `noto-serif-sc-v36-700-006.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.23.woff2 |
| `noto-serif-sc-v36-700-007.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.24.woff2 |
| `noto-serif-sc-v36-700-008.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.25.woff2 |
| `noto-serif-sc-v36-700-009.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.26.woff2 |
| `noto-serif-sc-v36-700-010.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.27.woff2 |
| `noto-serif-sc-v36-700-011.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.28.woff2 |
| `noto-serif-sc-v36-700-012.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.29.woff2 |
| `noto-serif-sc-v36-700-013.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.30.woff2 |
| `noto-serif-sc-v36-700-014.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.31.woff2 |
| `noto-serif-sc-v36-700-015.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.32.woff2 |
| `noto-serif-sc-v36-700-016.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.33.woff2 |
| `noto-serif-sc-v36-700-017.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.34.woff2 |
| `noto-serif-sc-v36-700-018.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.35.woff2 |
| `noto-serif-sc-v36-700-019.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.36.woff2 |
| `noto-serif-sc-v36-700-020.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.37.woff2 |
| `noto-serif-sc-v36-700-021.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.38.woff2 |
| `noto-serif-sc-v36-700-022.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.39.woff2 |
| `noto-serif-sc-v36-700-023.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.40.woff2 |
| `noto-serif-sc-v36-700-024.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.41.woff2 |
| `noto-serif-sc-v36-700-025.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.42.woff2 |
| `noto-serif-sc-v36-700-026.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.43.woff2 |
| `noto-serif-sc-v36-700-027.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.44.woff2 |
| `noto-serif-sc-v36-700-028.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.45.woff2 |
| `noto-serif-sc-v36-700-029.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.46.woff2 |
| `noto-serif-sc-v36-700-030.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.47.woff2 |
| `noto-serif-sc-v36-700-031.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.48.woff2 |
| `noto-serif-sc-v36-700-032.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.49.woff2 |
| `noto-serif-sc-v36-700-033.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.50.woff2 |
| `noto-serif-sc-v36-700-034.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.51.woff2 |
| `noto-serif-sc-v36-700-035.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.52.woff2 |
| `noto-serif-sc-v36-700-036.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.53.woff2 |
| `noto-serif-sc-v36-700-037.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.54.woff2 |
| `noto-serif-sc-v36-700-038.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.55.woff2 |
| `noto-serif-sc-v36-700-039.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.56.woff2 |
| `noto-serif-sc-v36-700-040.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.57.woff2 |
| `noto-serif-sc-v36-700-041.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.58.woff2 |
| `noto-serif-sc-v36-700-042.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.59.woff2 |
| `noto-serif-sc-v36-700-043.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.60.woff2 |
| `noto-serif-sc-v36-700-044.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.61.woff2 |
| `noto-serif-sc-v36-700-045.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.62.woff2 |
| `noto-serif-sc-v36-700-046.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.63.woff2 |
| `noto-serif-sc-v36-700-047.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.64.woff2 |
| `noto-serif-sc-v36-700-048.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.65.woff2 |
| `noto-serif-sc-v36-700-049.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.66.woff2 |
| `noto-serif-sc-v36-700-050.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.67.woff2 |
| `noto-serif-sc-v36-700-051.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.68.woff2 |
| `noto-serif-sc-v36-700-052.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.69.woff2 |
| `noto-serif-sc-v36-700-053.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.70.woff2 |
| `noto-serif-sc-v36-700-054.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.71.woff2 |
| `noto-serif-sc-v36-700-055.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.72.woff2 |
| `noto-serif-sc-v36-700-056.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.73.woff2 |
| `noto-serif-sc-v36-700-057.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.74.woff2 |
| `noto-serif-sc-v36-700-058.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.75.woff2 |
| `noto-serif-sc-v36-700-059.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.76.woff2 |
| `noto-serif-sc-v36-700-060.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.77.woff2 |
| `noto-serif-sc-v36-700-061.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.78.woff2 |
| `noto-serif-sc-v36-700-062.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.79.woff2 |
| `noto-serif-sc-v36-700-063.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.80.woff2 |
| `noto-serif-sc-v36-700-064.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.81.woff2 |
| `noto-serif-sc-v36-700-065.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.82.woff2 |
| `noto-serif-sc-v36-700-066.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.83.woff2 |
| `noto-serif-sc-v36-700-067.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.84.woff2 |
| `noto-serif-sc-v36-700-068.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.85.woff2 |
| `noto-serif-sc-v36-700-069.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.86.woff2 |
| `noto-serif-sc-v36-700-070.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.87.woff2 |
| `noto-serif-sc-v36-700-071.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.88.woff2 |
| `noto-serif-sc-v36-700-072.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.89.woff2 |
| `noto-serif-sc-v36-700-073.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.90.woff2 |
| `noto-serif-sc-v36-700-074.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.91.woff2 |
| `noto-serif-sc-v36-700-075.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.97.woff2 |
| `noto-serif-sc-v36-700-076.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.98.woff2 |
| `noto-serif-sc-v36-700-077.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.99.woff2 |
| `noto-serif-sc-v36-700-078.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.100.woff2 |
| `noto-serif-sc-v36-700-079.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.101.woff2 |
| `noto-serif-sc-v36-700-080.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.102.woff2 |
| `noto-serif-sc-v36-700-081.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.103.woff2 |
| `noto-serif-sc-v36-700-082.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.104.woff2 |
| `noto-serif-sc-v36-700-083.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.105.woff2 |
| `noto-serif-sc-v36-700-084.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.106.woff2 |
| `noto-serif-sc-v36-700-085.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.107.woff2 |
| `noto-serif-sc-v36-700-086.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.108.woff2 |
| `noto-serif-sc-v36-700-087.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.109.woff2 |
| `noto-serif-sc-v36-700-088.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.110.woff2 |
| `noto-serif-sc-v36-700-089.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.111.woff2 |
| `noto-serif-sc-v36-700-090.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.112.woff2 |
| `noto-serif-sc-v36-700-091.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.113.woff2 |
| `noto-serif-sc-v36-700-092.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.114.woff2 |
| `noto-serif-sc-v36-700-093.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.115.woff2 |
| `noto-serif-sc-v36-700-094.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.116.woff2 |
| `noto-serif-sc-v36-700-095.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.117.woff2 |
| `noto-serif-sc-v36-700-096.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.118.woff2 |
| `noto-serif-sc-v36-700-097.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrCWq847hdT2CA1jAmiiiuJfoCtMAxzZkLgZ7h7p5Hl4XG6dexX-kEqg.119.woff2 |
| `noto-serif-sc-v36-700-098.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrBWs-Y_DcSWDUUfygQ.woff2 |
| `noto-serif-sc-v36-700-099.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrBWn-Y_DcSWDUUfygQ.woff2 |
| `noto-serif-sc-v36-700-100.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrBWm-Y_DcSWDUUfygQ.woff2 |
| `noto-serif-sc-v36-700-101.woff2` | https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7RlrBWo-Y_DcSWDUUc.woff2 |
