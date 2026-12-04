"""Pruebas sin DWSIM del acceso directo para el motor en la nube."""
import subprocess
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

import server
from server import Handler

SERVER = Path(server.__file__).resolve()


def handler_for(host, key=None, public_hosts=('sim-nube-abc.a.run.app', 'sim-nube-123.us-central1.run.app')):
    handler = object.__new__(Handler)
    handler.headers = {'Host': host, **({'X-Origin-Key': key} if key is not None else {})}
    handler.server = SimpleNamespace(origin_key='clave-secreta', server_port=8080, public_hosts=public_hosts)
    return handler


class CloudHostTests(unittest.TestCase):
    def test_public_host_needs_the_origin_key(self):
        self.assertTrue(handler_for('sim-nube-abc.a.run.app', 'clave-secreta').valid_host())
        self.assertTrue(handler_for('sim-nube-123.us-central1.run.app', 'clave-secreta').valid_host())
        self.assertFalse(handler_for('sim-nube-abc.a.run.app', 'otra-clave').valid_host())
        self.assertFalse(handler_for('sim-nube-abc.a.run.app').valid_host())

    def test_other_hosts_are_still_rejected(self):
        self.assertFalse(handler_for('otro.a.run.app', 'clave-secreta').valid_host())
        self.assertFalse(handler_for('sim-nube-abc.a.run.app', 'clave-secreta', public_hosts=()).valid_host())

    def test_existing_hosts_keep_working(self):
        self.assertTrue(handler_for('sim-engine.internal', 'clave-secreta', public_hosts=()).valid_host())
        self.assertTrue(handler_for('127.0.0.1:8080', public_hosts=()).valid_host())
        self.assertTrue(handler_for('localhost:8080', public_hosts=()).valid_host())

    def run_cli(self, *args):
        return subprocess.run([sys.executable, str(SERVER), '--mcp-token-file', 'no-existe.txt', *args],
                              capture_output=True, text=True, timeout=30, cwd=str(SERVER.parent))

    def test_bind_outside_localhost_requires_the_full_public_setup(self):
        for args in (['--bind', '0.0.0.0'],
                     ['--bind', '0.0.0.0', '--public-origin', 'https://sim.lemeit.ar'],
                     ['--bind', '0.0.0.0', '--public-origin', 'https://sim.lemeit.ar', '--origin-key-file', 'k', '--desktop']):
            result = self.run_cli(*args)
            self.assertEqual(result.returncode, 2, args)
            self.assertIn('--bind', result.stderr)

    def test_public_host_requires_bind_and_a_valid_name(self):
        result = self.run_cli('--public-host', 'sim.a.run.app')
        self.assertEqual(result.returncode, 2)
        self.assertIn('--public-host', result.stderr)
        result = self.run_cli('--bind', '0.0.0.0', '--public-origin', 'https://sim.lemeit.ar', '--origin-key-file', 'k', '--public-host', 'Mal Host/x')
        self.assertEqual(result.returncode, 2)
        self.assertIn('--public-host', result.stderr)


if __name__ == '__main__':
    unittest.main()
