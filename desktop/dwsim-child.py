"""Ejecuta el motor Linux con el mismo tiempo de vida que el gateway."""
import ctypes
import os
import signal
import sys


def main():
    parent_pid = int(sys.argv[1])
    command = sys.argv[2:]
    # Linux PR_SET_PDEATHSIG cubre también el cierre forzado del gateway.
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.prctl(1, signal.SIGKILL, 0, 0, 0) != 0:
        raise OSError(ctypes.get_errno(), 'No se pudo vincular el motor al gateway')
    # El padre pudo terminar antes de registrar la señal.
    if os.getppid() != parent_pid:
        return 1
    os.execv(command[0], command)


if __name__ == '__main__':
    sys.exit(main())
