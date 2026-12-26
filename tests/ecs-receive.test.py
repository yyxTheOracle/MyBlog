"""在临时目录中模拟强制命令，不访问 SSH 或真实部署目录。"""

import hashlib
import io
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / 'tools/ecs-receive.py'
RELEASE = '0123456789abcdef' * 2
FILES = {'index.html': b'home', 'robots.txt': b'User-agent: *\nDisallow: /\n',
         'blog-release.txt': RELEASE.encode() + b'\n'}
WWW = {**FILES, 'index.html': b'<a href="https://beian.miit.gov.cn/">ICP</a>',
       'robots.txt': b'User-agent: *\n\nAllow: /\n\nSitemap: https://www.victoryeah.com/sitemap.xml\n',
       '404.html': b'404', 'search-index.json': b'[]', 'atom.xml': b'<feed/>',
       'sitemap.xml': b'<urlset/>', 'baidusitemap.xml': b'<urlset/>'}

# 仅在子进程中替换部署路径、用户和可选的测试限额，生产入口不接受这些参数。
RUN = """
import pathlib, runpy, sys, types
main = runpy.run_path(sys.argv[1])['main']
settings = main.__globals__
settings['ROOTS'] = {user: pathlib.Path(sys.argv[2]).parent / path.name for user, path in settings['ROOTS'].items()}
settings['pwd'] = types.SimpleNamespace(getpwuid=lambda uid: types.SimpleNamespace(pw_name=sys.argv[3]))
if sys.argv[4]:
    settings[sys.argv[4]] = 2
main()
"""


def package(files=FILES, extra=None):
    """构造普通预览包，并可额外嵌入一个异常条目。"""
    data = io.BytesIO()
    with tarfile.open(mode='w:gz', fileobj=data) as archive:
        for name, body in files.items():
            entry = tarfile.TarInfo('./' + name)
            entry.size = len(body)
            archive.addfile(entry, io.BytesIO(body))
        if extra is not None:
            archive.addfile(extra)
    return data.getvalue()


class ReceiverTest(unittest.TestCase):
    def setUp(self):
        """建立独立的初始软链，给每个测试一份干净的部署目录。"""
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name) / 'deploy'
        self.root.mkdir()
        self.www = self.root.parent / 'www'
        self.www.mkdir()
        self.initial = self.root.parent / '5c88be1-test'
        self.initial.mkdir()
        self.live = self.root / 'live'
        self.live.symlink_to(self.initial)

    def tearDown(self):
        """恢复测试目录的写权限，便于清理只读版本。"""
        for directory, _, _ in os.walk(self.temp.name):
            os.chmod(directory, 0o700)
        self.temp.cleanup()

    def invoke(self, command, data=b'', success=True, limit='', user='blogdeploy'):
        """模拟 SSH 传入原始命令和二进制流，核对退出状态。"""
        result = subprocess.run([sys.executable, '-I', '-c', RUN, str(SCRIPT), str(self.root), user, limit],
                                env=dict(os.environ, SSH_ORIGINAL_COMMAND=command), input=data,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        self.assertEqual(result.returncode == 0, success, (command, result.stdout, result.stderr))
        return result.stdout.decode()

    def upload(self, data, success=True, limit='', user='blogdeploy'):
        """以包的实际摘要上传，并确认失败时没有留下可激活的目录。"""
        sha = hashlib.sha256(data).hexdigest()
        response = self.invoke('stage ' + sha, data, success, limit, user)
        if success:
            self.assertEqual(response, 'staged ' + sha + '\n')
        else:
            root = self.www if user == 'blogwww' else self.root
            self.assertFalse((root / 'releases' / sha).exists())
            self.assertEqual(os.readlink(self.live), str(self.initial))
        return sha

    def test_release(self):
        """用部署命令相同的 tar 参数验证中文路径、权限、重试、切换与回退。"""
        source = self.root.parent / 'preview'
        (source / '文章').mkdir(parents=True)
        for name, body in {**FILES, '文章/首页.html': b'example'}.items():
            (source / name).write_bytes(body)
        data = subprocess.check_output(['tar', '-czf', '-', '-C', str(source), '.'],
                                       env=dict(os.environ, COPYFILE_DISABLE='1'))
        sha = self.upload(data)
        self.upload(data)
        self.assertEqual(self.invoke('status'), 'live={}\nprevious=-\n'.format(self.initial))
        release = self.root / 'releases' / sha
        file = release / '文章/首页.html'
        self.assertEqual(file.read_bytes(), b'example')
        self.assertEqual(file.stat().st_mode & 0o777, 0o444)
        self.assertEqual(file.parent.stat().st_mode & 0o777, 0o555)
        activate = 'activate ' + sha + ' ' + RELEASE
        for _ in range(2):
            self.assertEqual(self.invoke(activate), 'active ' + sha + '\n')
            self.assertEqual(self.invoke('status'), 'live={}\nprevious={}\n'.format(release, self.initial))
        second = self.upload(package({**FILES, 'blog-release.txt': b'a' * 32 + b'\n'}))
        for suffix in ['', ' ' + RELEASE, ' ' + 'A' * 32, ' ' + 'a' * 31, ' ' + 'a' * 33]:
            self.invoke('activate ' + second + suffix, success=False)
            self.assertEqual(self.invoke('status'), 'live={}\nprevious={}\n'.format(release, self.initial))
        self.invoke('activate ' + second + ' ' + 'a' * 32)
        self.assertEqual(os.readlink(self.root / 'previous'), str(release))
        self.invoke(activate)
        self.assertEqual(os.readlink(self.live), str(release))
        self.assertEqual(os.readlink(self.root / 'previous'), str(self.root / 'releases' / second))

    def test_commands_and_limits(self):
        """拒绝越权、异常命令、未暂存版本、摘要不符、损坏归档和各类超限。"""
        self.invoke('status', success=False, user='root')
        for cmd in ['', 'status\n', 'status; whoami', 'stage ' + 'A' * 64, 'activate ' + '0' * 64 + ' ' + RELEASE]:
            self.invoke(cmd, success=False)
        data = package()
        self.invoke('stage ' + '0' * 64, data, success=False)
        self.upload(data[:-8], success=False)
        for limit in ['PACKED', 'UNPACKED', 'ENTRIES']:
            self.upload(data, success=False, limit=limit)

    def test_bad_files(self):
        """拒绝逃逸、隐藏、非法文件、重复项及可能替换静态资源的链接。"""
        for name in ['../out.txt', './a/../b.js', str(self.initial / 'out.txt'), './/out.txt',
                     '.env.txt', 'a/.private/b.css', 'a\\b.md', 'run.php', 'index.html']:
            self.upload(package(extra=tarfile.TarInfo(name)), success=False)
        for kind in [tarfile.SYMTYPE, tarfile.LNKTYPE, tarfile.FIFOTYPE, tarfile.CHRTYPE]:
            entry = tarfile.TarInfo('link.txt')
            entry.type = kind
            entry.linkname = './index.html'
            self.upload(package(extra=entry), success=False)
        self.assertFalse((self.initial / 'out.txt').exists())
        self.assertEqual(set(os.listdir(self.root)), {'releases', '.lock', 'live'})

    def test_bad_preview(self):
        """拒绝缺少首页、允许收录或版本标记不合规的预览。"""
        self.upload(package({name: body for name, body in FILES.items() if name != 'index.html'}), False)
        for name, value in [('robots.txt', FILES['robots.txt'] + b'Allow: /\n'),
                            ('blog-release.txt', b'A' * 32 + b'\n'), ('blog-release.txt', b'a' * 32)]:
            self.upload(package({**FILES, name: value}), success=False)

    def test_production_release(self):
        """正式站空目录首次启用、幂等重试、版本不匹配、升级及按原摘要回退均不影响测试站。"""
        before = self.invoke('status')
        self.assertEqual(self.invoke('status', user='blogwww'), 'live=-\nprevious=-\nlive_id=-\nprevious_id=-\n')
        first = self.upload(package(WWW), user='blogwww')
        second = self.upload(package({**WWW, 'blog-release.txt': b'b' * 32 + b'\n'}), user='blogwww')
        a, b = [str(self.www / 'releases' / sha) for sha in (first, second)]
        activate = 'activate ' + first + ' ' + RELEASE
        self.invoke(activate, user='blogwww')
        self.assertEqual(self.invoke('status', user='blogwww'),
                         'live={}\nprevious=-\nlive_id={}\nprevious_id=-\n'.format(a, RELEASE))
        self.invoke('activate ' + second + ' ' + RELEASE, success=False, user='blogwww')
        self.assertEqual(os.readlink(self.www / 'live'), a)
        for _ in range(2):
            self.invoke('activate ' + second + ' ' + 'b' * 32, user='blogwww')
            self.assertEqual(self.invoke('status', user='blogwww'),
                             'live={}\nprevious={}\nlive_id={}\nprevious_id={}\n'.format(b, a, 'b' * 32, RELEASE))
        self.invoke(activate, user='blogwww')
        self.assertEqual(self.invoke('status', user='blogwww'),
                         'live={}\nprevious={}\nlive_id={}\nprevious_id={}\n'.format(a, b, RELEASE, 'b' * 32))
        self.assertEqual(before, self.invoke('status'))

    def test_isolation(self):
        """不能用另一站的归档、已知摘要或命令参数越过账号边界。"""
        preview, production = package(), package(WWW)
        test = self.upload(preview)
        www = self.upload(production, user='blogwww')
        self.upload(production, False)
        self.upload(preview, False, user='blogwww')
        self.upload(package({**WWW, 'robots.txt': FILES['robots.txt']}), False)
        self.invoke('activate ' + www + ' ' + RELEASE, success=False)
        self.invoke('activate ' + test + ' ' + RELEASE, success=False, user='blogwww')
        self.invoke('status www', success=False)
        self.invoke('status deploy', success=False, user='blogwww')
        self.assertFalse((self.www / 'live').is_symlink())
        (self.www / 'live').symlink_to(self.root / 'releases' / test)
        self.invoke('status', success=False, user='blogwww')
        self.invoke('activate ' + www + ' ' + RELEASE, success=False, user='blogwww')
        self.assertEqual(os.readlink(self.live), str(self.initial))

    def test_bad_production(self):
        """拒绝混入预览标记、丢失备案链接或漏掉正式站关键静态文件的包。"""
        for name, value in [('robots.txt', FILES['robots.txt']), ('robots.txt', WWW['robots.txt'] + b'Disallow: /\n'),
                            ('index.html', b'<meta name="robots" content="noindex">' + WWW['index.html']),
                            ('index.html', WWW['index.html'] + b'<script src="/_vercel/insights"></script>'),
                            ('index.html', b'home'), ('blog-release.txt', b'bad\n'), ('search-index.json', b'')]:
            self.upload(package({**WWW, name: value}), False, user='blogwww')
        self.upload(package({k: v for k, v in WWW.items() if k != 'sitemap.xml'}), False, user='blogwww')
        self.assertFalse((self.www / 'live').is_symlink())


if __name__ == '__main__':
    unittest.main()
