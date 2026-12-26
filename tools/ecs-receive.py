"""供 SSH 强制命令使用。由系统账号隔离上海测试站和正式站的静态版本。"""

import fcntl
import gzip
import hashlib
import os
from pathlib import Path
import pwd
import re
import shutil
import sys
import tarfile
import tempfile

ROOTS = {'blogdeploy': Path('/srv/blog/deploy'), 'blogwww': Path('/srv/blog/www')}
PACKED, UNPACKED, ENTRIES = 150 << 20, 450 << 20, 5000
STATIC = re.compile(r'\.(?:html?|css|m?js|json|xml|txt|md|svg|ico|png|jpe?g|gif|webp|avif|woff2?|mp4|webm|lrc)\Z', re.I)


def receive(source, output, limit):
    """按块限制实际流量，解压时连 tar 头和额外元数据一起计入限额。"""
    digest = hashlib.sha256()
    for chunk in iter(lambda: source.read(65536), b''):
        limit -= len(chunk)
        if limit < 0:
            sys.exit('size limit exceeded')
        output.write(chunk)
        digest.update(chunk)
    output.seek(0)
    return digest.hexdigest()


def validate(site, production, expected=None):
    """校验两种互斥的站点标记，切换前额外核对版本号，查询时返回可用于回退的 ID。"""
    if site.is_symlink() or not (site / 'index.html').is_file() or not (site / 'index.html').stat().st_size:
        sys.exit('missing release')
    with (site / 'robots.txt').open('rb') as robots, (site / 'blog-release.txt').open('rb') as marker:
        release = marker.read(34)
        if not re.fullmatch(b'[a-f0-9]{32}\n', release):
            sys.exit('invalid release')
        if expected is not None and release != expected.encode('ascii') + b'\n':
            sys.exit('release mismatch')
        if production:
            rules = robots.read()
            required = ('404.html', 'search-index.json', 'atom.xml', 'sitemap.xml', 'baidusitemap.xml')
            if (not re.search(br'^Allow:\s*/\s*$', rules, re.M | re.I)
                    or re.search(br'^Disallow:\s*/\s*$', rules, re.M | re.I)
                    or any(not (site / name).is_file() or not (site / name).stat().st_size for name in required)):
                sys.exit('invalid production markers')
            home = (site / 'index.html').read_bytes()
            if (re.search(br'<meta\b[^>]*noindex', home, re.I) or b'/_vercel/' in home
                    or b'https://beian.miit.gov.cn/' not in home):
                sys.exit('invalid production homepage')
        elif robots.read(64) != b'User-agent: *\nDisallow: /\n' or (site / 'sitemap.xml').exists():
            sys.exit('invalid preview markers')
        return release.decode('ascii').strip()


def stage(target, work, production):
    """先核对整个压缩包，再手动写入普通文件。忽略归档自带的权限和所有者。"""
    with tempfile.TemporaryFile(dir=str(work)) as packed, tempfile.TemporaryFile(dir=str(work)) as raw:
        if receive(sys.stdin.buffer, packed, PACKED) != target.name:
            sys.exit('checksum mismatch')
        if target.exists():
            return validate(target, production)
        with gzip.GzipFile(fileobj=packed, mode='rb') as stream:
            receive(stream, raw, UNPACKED)
        site = work / 'site'
        site.mkdir()
        remaining = UNPACKED
        with tarfile.open(fileobj=raw, mode='r:') as archive:
            for count, entry in enumerate(archive, 1):
                remaining -= entry.size
                if count > ENTRIES or remaining < 0 or entry.size < 0 or entry.sparse is not None:
                    sys.exit('invalid archive size or sparse file')
                if entry.isdir() and entry.name == '.':
                    continue
                name = re.sub(r'^\./', '', entry.name)
                parts = name.split('/')
                if len(parts) > 32 or any(not p or p.startswith('.') for p in parts) or re.search(r'[\\\x00-\x1f]', name):
                    sys.exit('invalid path')
                if entry.isdir():
                    continue
                if entry.type not in (tarfile.REGTYPE, tarfile.AREGTYPE) or not STATIC.search(name):
                    sys.exit('invalid file type')
                dest = site / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                with archive.extractfile(entry) as source, dest.open('xb') as output:
                    shutil.copyfileobj(source, output)
                dest.chmod(0o444)
        validate(site, production)
        # 跨父目录移动需要写入根目录的 ..，因此在锁内完成移动后再封住最后一级。
        for directory, children, _ in os.walk(str(site), topdown=False):
            for child in children:
                os.chmod(os.path.join(directory, child), 0o555)
        site.rename(target)
        target.chmod(0o555)


def production_link(link):
    """正式站允许首次无链接，已有链接只能指向自己 releases 内的摘要目录。"""
    if not link.is_symlink() and not link.exists():
        return '-'
    value = os.readlink(link)
    if not re.fullmatch(re.escape(str(link.parent / 'releases')) + r'/[a-f0-9]{64}', value):
        sys.exit('invalid production link')
    return value


def main():
    """仅按实际登录账号选择目录，每个站点独立加锁，SSH 命令不允许指定路径或站点。"""
    command = os.environ.get('SSH_ORIGINAL_COMMAND', '')
    match = re.fullmatch(r'stage ([a-f0-9]{64})|activate ([a-f0-9]{64}) ([a-f0-9]{32})|status', command)
    user = pwd.getpwuid(os.geteuid()).pw_name
    root = ROOTS.get(user)
    if not match or not root or root.is_symlink() or (root / 'releases').is_symlink() or (root / '.lock').is_symlink():
        sys.exit('forbidden')
    production = user == 'blogwww'
    os.umask(0o022)
    live, previous = root / 'live', root / 'previous'
    with (root / '.lock').open('a') as lock, tempfile.TemporaryDirectory(dir=str(root)) as tmp:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if command == 'status':
            if production:
                current, old = production_link(live), production_link(previous)
                print('live=' + current)
                print('previous=' + old)
                print('live_id=' + (validate(Path(current), True) if current != '-' else '-'))
                print('previous_id=' + (validate(Path(old), True) if old != '-' else '-'))
            else:
                print('live=' + os.readlink(live))
                print('previous=' + (os.readlink(previous) if previous.is_symlink() else '-'))
            return
        stage_sha, activate_sha, release = match.groups()
        sha = stage_sha or activate_sha
        target = root / 'releases' / sha
        if stage_sha:
            target.parent.mkdir(exist_ok=True)
            stage(target, Path(tmp), production)
            print('staged', sha)
            return
        validate(target, production, release)
        current = production_link(live) if production else os.readlink(live)
        if current != str(target):
            for link, value in [(previous, current), (live, target)]:
                if value == '-':
                    continue
                new = Path(tmp) / link.name
                new.symlink_to(value)
                new.replace(link)
        print('active', sha)


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        sys.exit('rejected: ' + type(error).__name__)
