"""Precondiciones del servicio transitorio. Ninguna ruta o comando procede del agente."""
import ctypes
import errno
import hashlib
import os
from pathlib import Path
import socket
import signal
import stat
import sys
import time

ROOT = Path('/run/reborn')
MODES = ('success', '429', 'duplicate', 'invalid', 'cancel', 'eof', 'startup', 'timeout')
ENV = dict(LC_CTYPE='C.UTF-8', HOME='/tmp', NODE_ENV='test', DO_NOT_TRACK='1', MASTRA_TELEMETRY_DISABLED='1')


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def digest(files, root):
    result = hashlib.sha256()
    for name in sorted(files):
        path = root / name
        info = path.lstat()
        require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and
                path.resolve(strict=True) == path and not info.st_mode & 0o6022, 'archivo inseguro')
        with path.open('rb') as f:
            result.update(str(name).encode() + b'\0' + hashlib.file_digest(f, 'sha256').digest())
    return result.hexdigest()


def denied(action):
    try:
        action()
    except OSError as exc:
        if exc.errno in (errno.EACCES, errno.EPERM, errno.ENOENT, errno.EROFS, errno.ENOTDIR):
            return
        raise
    raise RuntimeError('acceso inesperado')


def guard():
    mode, owner, group, pid, home, user_ns, net, fingerprint = sys.argv[1:]
    require(mode in MODES and dict(os.environ) == ENV, 'entorno')
    uid, gid = os.getuid(), os.getgid()
    require(61184 <= uid <= 65519 and 61184 <= gid <= 65519 and
            uid != int(owner) and gid != int(group) and set(os.getgroups()) <= {gid} and
            os.getresuid() == (uid,)*3 and os.getresgid() == (gid,)*3, 'identidad')
    status = dict(line.split(':', 1) for line in Path('/proc/self/status').read_text().splitlines())
    require(all(int(status['Cap' + k], 16) == 0 for k in ('Inh', 'Prm', 'Eff', 'Bnd', 'Amb'))
            and int(status['NoNewPrivs']) == 1 and int(status['Seccomp']) == 2, 'privilegios')
    require(os.stat('/proc/self/ns/user').st_ino == int(user_ns), 'UID no comparable')
    require(os.stat('/proc/self/ns/net').st_ino != int(net), 'red compartida')
    for fd in (0, 1, 2):
        require(stat.S_ISFIFO(os.fstat(fd).st_mode), 'no es pipe')
    for fd in os.listdir('/proc/self/fd'):
        if int(fd) > 2:
            try:
                os.fstat(int(fd))
            except OSError as exc:
                if exc.errno == errno.EBADF:
                    continue
                raise
            raise RuntimeError('descriptor heredado')
    for family in (socket.AF_INET, socket.AF_INET6, socket.AF_UNIX):
        denied(lambda: socket.socket(family))
    denied(socket.socketpair)
    libc = ctypes.CDLL(None, use_errno=True)
    for fn, args in [(libc.connect, (-1, None, 0)), (libc.bind, (-1, None, 0)),
                     (libc.syscall, (425, 0, None)), (libc.unshare, (0,))]:
        require(fn(*args) == -1 and ctypes.get_errno() == errno.EPERM, 'filtro')
    for name in ('/home', '/mnt', '/mnt/c', '/init', '/run/WSL', '/run/systemd/private',
                 '/run/dbus/system_bus_socket', '/usr/lib/wsl', '/dev/dxg', '/tmp/.X11-unix',
                 '/proc/' + pid, '/proc/' + pid + '/fd', '/proc/' + pid + '/root'):
        require(not os.access(name, os.R_OK) and not os.access(name, os.X_OK), 'ruta visible ' + name)
    denied(lambda: os.kill(int(pid), 0))
    phase = 'eof' if mode in ('startup', 'timeout') else mode
    for path in (Path(home)/'fixture', Path(home)/('nim-' + phase + '.sqlite'),
                 Path('/proc')/pid/'environ', Path('/proc')/pid/'fd/0'):
        for flag in (os.O_RDONLY, os.O_WRONLY):
            denied(lambda: os.open(path, flag | os.O_NONBLOCK))
    require(os.statvfs(ROOT).f_flag & os.ST_RDONLY, 'montaje escribible')
    files = []
    for path in ROOT.rglob('*'):
        require(not path.is_symlink() and not path.stat().st_mode & 0o222, 'permisos de staging')
        if not path.is_dir():
            files.append(path.relative_to(ROOT))
    require(digest(files, ROOT) == fingerprint, 'integridad')
    for name in ('node', 'calibration.js', 'guard.py'):
        denied(lambda: os.open(ROOT/name, os.O_WRONLY))
    print(f'Guard OK uid={uid} gid={gid} broker={owner}:{group} pid={pid} modo={mode}', file=sys.stderr, flush=True)
    if mode == 'startup':
        try:
            os.execve(ROOT/'missing-node', ['missing-node'], ENV)
        except FileNotFoundError:
            sys.exit(127)
    if mode == 'timeout':
        def expired(*_):
            print('SIGTERM recibido', file=sys.stderr, flush=True)
            sys.exit(124)
        signal.signal(signal.SIGTERM, expired)
        time.sleep(60)
        raise RuntimeError('faltó RuntimeMaxSec')
    os.execve(ROOT/'node', ['node', str(ROOT/'calibration.js'), 'agent', mode, 'nim'], ENV)


if __name__ == '__main__':
    try:
        guard()
    except RuntimeError as exc:
        print('STOP guard:', exc, file=sys.stderr, flush=True)
        sys.exit(1)
