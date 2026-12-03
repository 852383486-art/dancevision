# -*- coding: utf-8 -*-
"""本地预览服务器（仅用于开发和验证，正式部署用任何静态托管即可）"""
import http.server
import socketserver
import mimetypes
import os

# 关键：让 .mjs 以 JavaScript MIME 返回，否则浏览器拒绝加载 ES module
mimetypes.add_type('text/javascript', '.mjs')
mimetypes.add_type('text/javascript', '.js')
mimetypes.add_type('application/wasm', '.wasm')

PORT = int(os.environ.get('PORT', 8090))


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # WASM 需要正确的跨源隔离头（多线程版本需要，单线程不影响）
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def guess_type(self, path):
        base, ext = os.path.splitext(path)
        if ext.lower() == '.mjs':
            return 'text/javascript'
        if ext.lower() == '.wasm':
            return 'application/wasm'
        return super().guess_type(path)


if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    with socketserver.TCPServer(('127.0.0.1', PORT), Handler) as httpd:
        print(f'预览地址: http://127.0.0.1:{PORT}')
        httpd.serve_forever()
