import http.server
import json
import os
import re
import socket

PHOTO_POST = re.compile(r'^/__photo/([a-f0-9]{32})/([0-3])$')
MAX_PHOTO_BYTES = 1_500_000

PORT = 8766
DIRECTORY = os.path.dirname(os.path.abspath(__file__))


def lan_ipv4s():
    ips = []
    try:
        probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        probe.connect(('223.5.5.5', 80))
        ips.append(probe.getsockname()[0])
        probe.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip not in ips and not ip.startswith('127.'):
                ips.append(ip)
    except OSError:
        pass
    return ips


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def do_GET(self):
        if self.path.split('?', 1)[0] == '/__lan.json':
            payload = json.dumps({'port': PORT, 'ips': lan_ipv4s()}).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        return super().do_GET()

    def do_POST(self):
        match = PHOTO_POST.match(self.path.split('?', 1)[0])
        if not match:
            self.send_error(404)
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_PHOTO_BYTES:
            self.send_error(413)
            return
        body = self.rfile.read(length)
        if not body.startswith(b'\xff\xd8\xff'):
            self.send_error(415)
            return
        card_id, index = match.group(1), match.group(2)
        photos_root = os.path.abspath(os.path.join(DIRECTORY, 'photos'))
        target = os.path.abspath(os.path.join(photos_root, card_id, f'{index}.jpg'))
        if os.path.commonpath([photos_root, target]) != photos_root:
            self.send_error(400)
            return
        os.makedirs(os.path.dirname(target), exist_ok=True)
        temporary = target + '.tmp'
        with open(temporary, 'wb') as handle:
            handle.write(body)
        os.replace(temporary, target)
        payload = json.dumps({'path': f'photos/{card_id}/{index}.jpg'}).encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


class DualStackThreadingServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def server_bind(self):
        if self.address_family == socket.AF_INET6:
            try:
                self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
            except OSError:
                pass
        return super().server_bind()


if __name__ == '__main__':
    try:
        DualStackThreadingServer.address_family = socket.AF_INET6
        httpd = DualStackThreadingServer(('::', PORT), NoCacheHandler)
    except OSError:
        DualStackThreadingServer.address_family = socket.AF_INET
        httpd = DualStackThreadingServer(('0.0.0.0', PORT), NoCacheHandler)

    with httpd:
        print(f'Serving (Multi-Threaded IPv4+IPv6) at http://127.0.0.1:{PORT} and http://localhost:{PORT}', flush=True)
        for ip in lan_ipv4s():
            print(f'  same Wi-Fi: http://{ip}:{PORT}', flush=True)
        httpd.serve_forever()
