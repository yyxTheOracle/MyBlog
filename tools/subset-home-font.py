"""从已构建首页提取宋体文字，用仓库内的官方分片离线生成 WOFF2。"""

from pathlib import Path
from subprocess import check_output
import sys

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
fonts = root / "themes/victor-preview/source/fonts"
output = Path(sys.argv[1])

# 复用博客测试所用的 DOM 解析器，计入轮换词中当前未展示的字。
text = check_output(["node", "-e", """
  const { JSDOM } = require('jsdom');
  const html = require('node:fs').readFileSync('public/index.html', 'utf8');
  const doc = new JSDOM(html).window.document;
  const headings = doc.querySelectorAll('.cover-signature, #home-title, .section-heading h2, .featured-post h3, .cursor-row h3, .year-jump, .year-rail a:first-child');
  console.log([...headings].map(el => el.textContent).join(' '), doc.querySelector('#hero-word').dataset.words.split(',').join(''));
"""], cwd=root, text=True)

# 按 CSS 中分片的逆序选择字形，重叠时沿用浏览器原本优先使用的分片。
remaining = set(map(ord, " ".join(text.split())))
parts = []
for path in sorted(fonts.glob("noto-serif-sc-v36-700-*.woff2"), reverse=True):
    with TTFont(path) as part:
        covered = remaining.intersection(part.getBestCmap())
    if covered:
        parts.append(str(path))
        remaining -= covered

font = Merger().merge(parts)
options = subset.Options()
options.name_IDs.append(14)  # 保留 OFL 许可证地址和原版权声明。
subsetter = subset.Subsetter(options=options)
subsetter.populate(text=text)
subsetter.subset(font)

# 衍生字库使用独立名称，避免与原版字体冲突。
for key, value in {1: "Victor Serif Home", 3: "VictorSerifHome-Bold;2.003", 4: "Victor Serif Home Bold", 6: "VictorSerifHome-Bold"}.items():
    font["name"].setName(value, key, 3, 1, 0x409)
font.flavor = "woff2"
# 沿用源文件时间戳，让同一组标题重复生成的二进制完全一致。
with TTFont(parts[0]) as source:
    font["head"].created = source["head"].created
    font["head"].modified = source["head"].modified
font.recalcTimestamp = False
font.save(output)
print(f"{output}: {len(font.getBestCmap())} 个字符，{output.stat().st_size} bytes，系统回退 {''.join(map(chr, sorted(remaining)))}")
