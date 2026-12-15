"""Linux: compilar y probar con seccomp, sin heredar credenciales."""
from contextlib import nullcontext
import ctypes as c
import errno
import http.client
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile

def restrict():
    lib = c.CDLL('libseccomp.so.2')
    lib.seccomp_init.restype = c.c_void_p
    ctx = c.c_void_p(lib.seccomp_init(0x7fff0000))  # SCMP_ACT_ALLOW
    if not ctx:
        raise RuntimeError('seccomp_init')
    blocked = (b'socket', b'socketpair', b'connect', b'bind', b'io_uring_setup')
    if transport or json_check:
        blocked += (b'pidfd_getfd', b'ptrace', b'process_vm_writev', b'setns', b'unshare')
    elif diagnostics:
        blocked += (b'unshare',)  # Probar también la denegación exigida por la unidad.
    for name in blocked:
        nr = lib.seccomp_syscall_resolve_name(name)
        if nr < 0 or lib.seccomp_rule_add(ctx, 0x50000 | errno.EPERM, nr, 0):
            raise RuntimeError(name)
    if lib.seccomp_load(ctx):
        raise RuntimeError('seccomp_load')
    try:
        socket.socketpair()
    except PermissionError:
        pass
    else:
        raise RuntimeError('socketpair disponible')
    for family in (socket.AF_INET, socket.AF_INET6, socket.AF_UNIX):
        try:
            socket.socket(family)
        except PermissionError:
            continue
        raise RuntimeError('Red disponible')

json_check = sys.argv[1:] in (['--single-json'], ['--single-json-wsl'])
diagnostics = sys.argv[1:] == ['--diagnostics']
transport = sys.argv[1:] in (['--transport-check'], ['--transport-wsl'], ['--transport-real'], ['--transport-prepare'])
if any(arg.startswith('--transport') for arg in sys.argv[1:]) and not transport:
    raise SystemExit('STOP: modo no autorizado')
if transport:
    from supervisor import launch
    launch(sys.argv[1], restrict)
    sys.exit(0)
sse = sys.argv[1:] in (['--single-sse'], ['--single-sse-wsl'])
wsl_fixture = sys.argv[1:] in (['--single-wsl-check'], ['--single-sse-wsl'], ['--single-json-wsl'])
single = json_check or sse or wsl_fixture or sys.argv[1:] == ['--single-check']
if any(arg.startswith('--single') for arg in sys.argv[1:]) and not single:
    raise SystemExit('STOP: modo no autorizado')
dynamic = single or diagnostics or sys.argv[1:] in (['--dynamic-check'], ['--dynamic-local'])
if dynamic:
    import dynamic_user
    dynamic_user.preflight(wsl_fixture or sys.argv[1] == '--dynamic-local')
nim = sys.argv[1:] == ['--nim']
focused = sys.argv[1:] == ['--calibration']
if not focused:
    subprocess.run(['python3', 'verify.py'], check=True)
with tempfile.TemporaryDirectory(dir='.') as tmp, (nullcontext() if dynamic or nim or focused else socket.socket()) as listener:
    node = shutil.which('node')
    env = {'HOME': os.path.abspath(tmp), 'MASTRA_TELEMETRY_DISABLED': '1',
           'DO_NOT_TRACK': '1', 'NODE_ENV': 'test'}
    sources = ['calibration.ts', 'native.ts']
    if single:
        sources.append('test_single.ts')
    if not focused and not dynamic:
        sources.extend(['offline.ts', 'restart.ts'])
        if not nim:
            sources.extend(['probe.ts', 'session.ts'])
    subprocess.run([node, 'node_modules/typescript/bin/tsc', '--strict', '--skipLibCheck',
                    '--target', 'ES2023', '--module', 'NodeNext', '--types', 'node',
                    '--outDir', tmp, *sources], env=env, preexec_fn=restrict,
                   check=True, timeout=60, stdin=subprocess.DEVNULL)
    print('Tipos y compilación OK. Seccomp deniega sockets IPv4, IPv6 y Unix.')
    if sse or json_check:
        from pathlib import Path
        from supervisor import staged
        build = Path(tmp).resolve()
        subprocess.run([node, build/'test_single.js', 'json' if json_check else 'sse'], env=env, preexec_fn=restrict,
                       check=True, timeout=15, stdin=subprocess.DEVNULL)
        # admission.js forma parte del agente. Cotejar su inventario y staging.
        node = Path(node).resolve()
        with staged(node, build, env, restrict, wsl_fixture) as (app, fingerprint):
            if json_check:
                from test_transport import json_checks
                json_checks((node, build, env, restrict, app, fingerprint))
        sys.exit(0)
    if single:
        from single_check import run
        run(node, tmp, env, restrict, wsl_fixture)
        sys.exit(0)
    if diagnostics:
        from test_diagnostics import run
        run(node, tmp, env, restrict)
        sys.exit(0)
    if dynamic:
        dynamic_user.run(node, tmp, env, restrict, sys.argv[1] == '--dynamic-local')
        sys.exit(0)
    calibration = [node, tmp + '/calibration.js']
    for case in (['groq', 'nim'] if not focused else ['groq']):
        print('Prueba aislada:', case)
        subprocess.run([*calibration, 'negative', '-', case], env=env, preexec_fn=restrict,
                       check=True, timeout=15, stdin=subprocess.DEVNULL)
        for mode in ['success', '429'] + (['202', 'duplicate'] if case == 'nim' else []):
            with subprocess.Popen([*calibration, mode, '-', case], env=env, preexec_fn=restrict,
                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE) as broker:
                try:
                    with subprocess.Popen([*calibration, 'agent', mode, case], env=env, preexec_fn=restrict,
                                          stdin=broker.stdout, stdout=broker.stdin) as agent:
                        broker.stdin.close()
                        broker.stdout.close()
                        try:
                            if agent.wait(timeout=30) or broker.wait(timeout=5):
                                raise RuntimeError('Calibración fallida')
                        finally:
                            if agent.poll() is None:
                                agent.kill()
                finally:
                    if broker.poll() is None:
                        broker.kill()
    if focused:
        sys.exit(0)
    if not nim:
        subprocess.run([node, tmp + '/session.js'], env=env, preexec_fn=restrict,
                       check=True, timeout=30, stdin=subprocess.DEVNULL)
    for script, phase, expected in [('restart', 'seed', 0), ('offline', 'test', 0),
                                    ('restart', 'crash', 23), ('restart', 'restart', 0)]:
        result = subprocess.run([node, tmp + '/' + script + '.js', phase], env=env,
                                preexec_fn=restrict, timeout=30, stdin=subprocess.DEVNULL)
        if result.returncode != expected:
            raise RuntimeError(f'{phase}: salida {result.returncode}, se esperaba {expected}')
    if nim:
        sys.exit(0)
    listener.bind(('127.0.0.1', 0))
    listener.listen(1)
    client = http.client.HTTPConnection(*listener.getsockname(), timeout=15)
    fd = listener.fileno()
    with subprocess.Popen([node, tmp + '/probe.js', str(fd)], env=env,
                          pass_fds=(fd,), preexec_fn=restrict, stdin=subprocess.DEVNULL) as proc:
        print("Loopback:", listener.getsockname())
        listener.close()
        try:
            client.request('GET', '/health')
            response = client.getresponse()
            body = json.load(response)
            print(response.status, body)
            if response.status != 200 or body != {'controller':'local','mode':'diagnostico','tools':0}:
                raise RuntimeError('Respuesta inesperada')
            if proc.wait(timeout=10):
                raise RuntimeError('Error de cierre')
            print('Cierre OK')
        finally:
            client.close()
            if proc.poll() is None:
                proc.kill()
