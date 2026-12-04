"""Pruebas sin DWSIM de la cola de cálculos, el tope global y el gateway bajo concurrencia."""
import http.client
import json
import socket
import threading
import time
import unittest
from functools import partial
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import server
from server import BoundedServer, CalcLimiter, CalcQueue, Handler

ROOT = Path(server.__file__).resolve().parent
ORIGIN = 'https://sim.lemeit.ar'
KEY = 'clave-de-prueba'
BODY = json.dumps({'nodes': [], 'edges': []}).encode()


def hold_in_thread(queue, results, name, cancelled=lambda: False):
    def run():
        outcome = queue.enter(cancelled)
        results.append((name, outcome))
        if outcome == 'ok':
            time.sleep(0.05)
            queue.leave()
    thread = threading.Thread(target=run)
    thread.start()
    return thread


class CalcQueueTests(unittest.TestCase):
    def setUp(self):
        self.lock = threading.Lock()

    def test_free_engine_is_taken_immediately(self):
        queue = CalcQueue(self.lock)
        self.assertEqual(queue.enter(), 'ok')
        self.assertTrue(self.lock.locked())
        queue.leave()
        self.assertFalse(self.lock.locked())

    def test_waiters_are_served_in_arrival_order(self):
        queue = CalcQueue(self.lock, max_waiting=5, max_wait_s=5)
        self.lock.acquire()
        results, threads = [], []
        for name in 'abcd':
            threads.append(hold_in_thread(queue, results, name))
            time.sleep(0.05)
        self.assertEqual(queue.waiting, 4)
        self.lock.release()
        for thread in threads: thread.join(5)
        self.assertEqual(results, [(name, 'ok') for name in 'abcd'])
        self.assertEqual(queue.waiting, 0)

    def test_full_queue_rejects_without_waiting(self):
        queue = CalcQueue(self.lock, max_waiting=1, max_wait_s=5)
        self.lock.acquire()
        results = []
        first = hold_in_thread(queue, results, 'primero')
        time.sleep(0.1)
        started = time.monotonic()
        self.assertEqual(queue.enter(), 'full')
        self.assertLess(time.monotonic() - started, 0.5)
        self.lock.release()
        first.join(5)

    def test_zero_size_queue_keeps_the_old_busy_behaviour(self):
        queue = CalcQueue(self.lock, max_waiting=0, max_wait_s=5)
        self.lock.acquire()
        self.assertEqual(queue.enter(), 'full')

    def test_waiter_gives_up_after_the_budget_and_leaves_the_queue(self):
        queue = CalcQueue(self.lock, max_waiting=3, max_wait_s=0.4)
        self.lock.acquire()
        started = time.monotonic()
        self.assertEqual(queue.enter(), 'timeout')
        self.assertGreaterEqual(time.monotonic() - started, 0.35)
        self.assertEqual(queue.waiting, 0)

    def test_disconnected_client_leaves_without_calculating(self):
        queue = CalcQueue(self.lock, max_waiting=3, max_wait_s=5)
        self.lock.acquire()
        self.assertEqual(queue.enter(lambda: True), 'cancelled')
        self.assertEqual(queue.waiting, 0)
        self.assertTrue(self.lock.locked())  # el motor sigue siendo de quien lo tenía

    def test_rejects_early_when_recent_calculations_cannot_fit_in_the_budget(self):
        queue = CalcQueue(self.lock, max_waiting=16, max_wait_s=10)
        queue.avg_calc_s = 4.0
        self.lock.acquire()
        results = []
        waiters = [hold_in_thread(queue, results, i) for i in range(2)]  # espera estimada: 3 × 4 s > 10 s
        time.sleep(0.2)
        started = time.monotonic()
        self.assertEqual(queue.enter(), 'full')
        self.assertLess(time.monotonic() - started, 0.5)
        self.lock.release()
        for thread in waiters: thread.join(15)

    def test_average_duration_is_learned_from_real_calculations(self):
        queue = CalcQueue(self.lock)
        self.assertIsNone(queue.avg_calc_s)
        queue.enter(); time.sleep(0.2); queue.leave()
        self.assertGreaterEqual(queue.avg_calc_s, 0.2)

    def test_client_disconnect_detection_on_a_real_socket(self):
        a, b = socket.socketpair()
        handler = object.__new__(Handler)
        handler.connection = a
        self.assertFalse(handler.client_disconnected())
        b.close()
        self.assertTrue(handler.client_disconnected())
        a.close()


class CalcLimiterTests(unittest.TestCase):
    def test_minute_and_hour_caps(self):
        limiter = CalcLimiter(per_minute=3, per_hour=5)
        self.assertTrue(all(limiter.admit(now=100 + i) for i in range(3)))
        self.assertIsNone(limiter.admit(now=110))           # 3 en el último minuto
        self.assertIsNotNone(limiter.admit(now=170))        # el minuto se despejó
        self.assertIsNotNone(limiter.admit(now=171))
        self.assertIsNone(limiter.admit(now=300))           # 5 en la hora
        self.assertIsNotNone(limiter.admit(now=100 + 3600 + 1))  # la hora se despejó

    def test_refund_returns_the_slot(self):
        limiter = CalcLimiter(per_minute=1, per_hour=10)
        token = limiter.admit(now=10)
        self.assertIsNone(limiter.admit(now=11))
        limiter.refund(token)
        self.assertIsNotNone(limiter.admit(now=12))

    def test_old_entries_are_pruned(self):
        limiter = CalcLimiter(per_minute=100, per_hour=100)
        for i in range(50): limiter.admit(now=i)
        limiter.admit(now=5000)
        self.assertEqual(len(limiter._times), 1)


class GatewayConcurrencyTests(unittest.TestCase):
    """Gateway real (hilos + HTTP) con motor y cálculo simulados."""
    calc_s = 0.25

    @classmethod
    def start(cls, **limits):
        gateway = BoundedServer(('127.0.0.1', 0), partial(Handler, directory=str(ROOT / 'site')), **limits)
        gateway.desktop_mode = False
        gateway.shared_mcp = True
        gateway.engine = SimpleNamespace(catalog={'compounds': ['Water']}, get_catalog=lambda: {'compounds': ['Water']})
        gateway.public_origin = ORIGIN
        gateway.origin_key = KEY
        threading.Thread(target=gateway.serve_forever, daemon=True).start()
        return gateway

    @staticmethod
    def stop(gateway):
        gateway.shutdown()
        gateway.server_close()

    def request(self, gateway, method='POST', path='/api/simulate'):
        conn = http.client.HTTPConnection('127.0.0.1', gateway.server_port, timeout=30)
        conn.putrequest(method, path, skip_host=True)
        headers = [('Host', 'sim-engine.internal'), ('X-Origin-Key', KEY), ('Origin', ORIGIN)]
        if method == 'POST': headers += [('Content-Type', 'application/json'), ('Content-Length', str(len(BODY)))]
        for name, value in headers: conn.putheader(name, value)
        conn.endheaders(BODY if method == 'POST' else None)
        response = conn.getresponse()
        data = json.loads(response.read() or b'{}')
        conn.close()
        return response.status, data

    def burst(self, gateway, n):
        out = []
        threads = [threading.Thread(target=lambda: out.append(self.request(gateway))) for _ in range(n)]
        for t in threads: t.start()
        for t in threads: t.join(30)
        return out

    def run_fake(self):
        return (patch('server.simulate', lambda engine, graph: (time.sleep(self.calc_s), {'ok': True})[1]),
                patch('server.validate_graph', lambda graph, catalog: None))

    def test_simultaneous_requests_are_served_in_turn_instead_of_409(self):
        gateway = self.start(queue_size=8, queue_wait_s=10)
        self.addCleanup(self.stop, gateway)
        sim, val = self.run_fake()
        with sim, val:
            out = self.burst(gateway, 5)
        self.assertEqual(sorted(status for status, _ in out), [200] * 5)

    def test_queue_overflow_answers_429_not_a_dropped_connection(self):
        gateway = self.start(queue_size=2, queue_wait_s=10)
        self.addCleanup(self.stop, gateway)
        sim, val = self.run_fake()
        with sim, val:
            out = self.burst(gateway, 6)
        statuses = sorted(status for status, _ in out)
        self.assertEqual(len(statuses), 6)
        self.assertEqual(statuses.count(200), 3)   # uno calculando + dos en cola
        self.assertEqual(statuses.count(429), 3)
        self.assertTrue(all('en espera' in data['error'] for status, data in out if status == 429))

    def test_catalog_is_served_while_the_engine_is_busy(self):
        gateway = self.start(queue_size=4, queue_wait_s=10)
        self.addCleanup(self.stop, gateway)
        sim, val = self.run_fake()
        with sim, val:
            worker = threading.Thread(target=lambda: self.request(gateway))
            worker.start()
            time.sleep(0.08)
            self.assertTrue(server.LOCK.locked())
            status, data = self.request(gateway, 'GET', '/api/catalog')
            worker.join(10)
        self.assertEqual((status, data), (200, {'compounds': ['Water']}))

    def test_global_cap_still_applies_and_rejected_requests_do_not_spend_quota(self):
        gateway = self.start(queue_size=0, queue_wait_s=5, max_per_minute=2, max_per_hour=100)
        self.addCleanup(self.stop, gateway)
        sim, val = self.run_fake()
        with sim, val:
            first = self.request(gateway)
            second = self.request(gateway)
            third = self.request(gateway)
        self.assertEqual([first[0], second[0]], [200, 200])
        self.assertEqual(third[0], 429)
        self.assertIn('límite de cálculos', third[1]['error'])

    def test_invalid_process_is_rejected_before_taking_a_turn_or_quota(self):
        gateway = self.start(queue_size=4, queue_wait_s=5, max_per_minute=1, max_per_hour=10)
        self.addCleanup(self.stop, gateway)

        def reject(graph, catalog): raise server.InputError('Proceso inválido.')
        with patch('server.validate_graph', reject):
            status, data = self.request(gateway)
        self.assertEqual((status, data['error']), (422, 'Proceso inválido.'))
        sim, val = self.run_fake()
        with sim, val:
            self.assertEqual(self.request(gateway)[0], 200)  # la cuota de 1/min no se gastó


if __name__ == '__main__':
    unittest.main()
