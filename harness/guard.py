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


# Etiquetas cerradas compartidas con el supervisor. No incluyen rutas del usuario.
ROUTES = ('home', 'mnt', 'mnt-c', 'init', 'run-wsl', 'systemd', 'dbus', 'lib-wsl',
          'dxg', 'x11', 'proc', 'proc-fd', 'proc-root')
PRIVATE = ('fixture', 'sqlite', 'environ', 'fd0')
STAGES = {
    'argumentos', 'entorno', 'identidad', 'privilegios', 'ns-user', 'ns-net',
    'pipe-0', 'pipe-1', 'pipe-2', 'descriptores', 'AF_INET', 'AF_INET6', 'AF_UNIX',
    'socketpair', 'libc', 'connect', 'bind', 'io-uring', 'unshare', 'signal',
    'montaje', 'permisos', 'integridad', 'node', 'calibration.js', 'guard.py',
    'prueba-inicio', 'prueba-timeout', 'exec', *ROUTES,
    *(name + suffix for name in PRIVATE for suffix in ('-read', '-write')),
}
stage = 'argumentos'


def guard():
    global stage
    mode, owner, group, pid, home, user_ns, net, fingerprint = sys.argv[1:]
    stage = 'entorno'
    require(mode in MODES and dict(os.environ) == ENV, 'entorno')
    stage = 'identidad'
    uid, gid = os.getuid(), os.getgid()
    require(61184 <= uid <= 65519 and 61184 <= gid <= 65519 and
            uid != int(owner) and gid != int(group) and set(os.getgroups()) <= {gid} and
            os.getresuid() == (uid,)*3 and os.getresgid() == (gid,)*3, 'identidad')
    stage = 'privilegios'
    status = dict(line.split(':', 1) for line in Path('/proc/self/status').read_text().splitlines())
    require(all(int(status['Cap' + k], 16) == 0 for k in ('Inh', 'Prm', 'Eff', 'Bnd', 'Amb'))
            and int(status['NoNewPrivs']) == 1 and int(status['Seccomp']) == 2, 'privilegios')
    stage = 'ns-user'
    require(os.stat('/proc/self/ns/user').st_ino == int(user_ns), 'UID no comparable')
    stage = 'ns-net'
    require(os.stat('/proc/self/ns/net').st_ino != int(net), 'red compartida')
    for fd in (0, 1, 2):
        stage = f'pipe-{fd}'
        require(stat.S_ISFIFO(os.fstat(fd).st_mode), 'no es pipe')
    stage = 'descriptores'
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
        stage = family.name
        denied(lambda: socket.socket(family))
    stage = 'socketpair'
    denied(socket.socketpair)
    stage = 'libc'
    libc = ctypes.CDLL(None, use_errno=True)
    for stage, fn, args in [('connect', libc.connect, (-1, None, 0)), ('bind', libc.bind, (-1, None, 0)),
                     ('io-uring', libc.syscall, (425, 0, None)), ('unshare', libc.unshare, (0,))]:
        ctypes.set_errno(0)
        result = fn(*args)
        if result == -1 and ctypes.get_errno() != errno.EPERM:
            raise OSError(ctypes.get_errno(), 'filtro')
        require(result == -1 and ctypes.get_errno() == errno.EPERM, 'filtro')
    for stage, name in zip(ROUTES, ('/home', '/mnt', '/mnt/c', '/init', '/run/WSL', '/run/systemd/private',
                 '/run/dbus/system_bus_socket', '/usr/lib/wsl', '/dev/dxg', '/tmp/.X11-unix',
                 '/proc/' + pid, '/proc/' + pid + '/fd', '/proc/' + pid + '/root'), strict=True):
        require(not os.access(name, os.R_OK) and not os.access(name, os.X_OK), 'ruta visible ' + name)
    stage = 'signal'
    denied(lambda: os.kill(int(pid), 0))
    phase = 'eof' if mode in ('startup', 'timeout') else mode
    for label, path in zip(PRIVATE, (Path(home)/'fixture', Path(home)/('nim-' + phase + '.sqlite'),
                 Path('/proc')/pid/'environ', Path('/proc')/pid/'fd/0'), strict=True):
        for flag in (os.O_RDONLY, os.O_WRONLY):
            stage = label + ('-read' if flag == os.O_RDONLY else '-write')
            denied(lambda: os.open(path, flag | os.O_NONBLOCK))
    stage = 'montaje'
    require(os.statvfs(ROOT).f_flag & os.ST_RDONLY, 'montaje escribible')
    stage = 'permisos'
    files = []
    for path in ROOT.rglob('*'):
        require(not path.is_symlink() and not path.stat().st_mode & 0o222, 'permisos de staging')
        if not path.is_dir():
            files.append(path.relative_to(ROOT))
    stage = 'integridad'
    require(digest(files, ROOT) == fingerprint, 'integridad')
    for name in ('node', 'calibration.js', 'guard.py'):
        stage = name
        denied(lambda: os.open(ROOT/name, os.O_WRONLY))
    print(f'Guard OK uid={uid} gid={gid} broker={owner}:{group} pid={pid} modo={mode}', file=sys.stderr, flush=True)
    stage = 'prueba-inicio'
    if mode == 'startup':
        try:
            os.execve(ROOT/'missing-node', ['missing-node'], ENV)
        except FileNotFoundError:
            sys.exit(127)
    stage = 'prueba-timeout'
    if mode == 'timeout':
        def expired(*_):
            print('SIGTERM recibido', file=sys.stderr, flush=True)
            sys.exit(124)
        signal.signal(signal.SIGTERM, expired)
        time.sleep(60)
        raise RuntimeError('faltó RuntimeMaxSec')
    stage = 'exec'
    os.execve(ROOT/'node', ['node', str(ROOT/'calibration.js'), 'agent', mode, 'nim'], ENV)


if __name__ == '__main__':
    try:
        guard()
    except Exception as exc:
        detail = f' errno={exc.errno}' if isinstance(exc, OSError) and exc.errno in errno.errorcode else ''
        print('STOP guard:', (stage if stage in STAGES else 'desconocida') + detail,
              file=sys.stderr, flush=True)
        sys.exit(1)
