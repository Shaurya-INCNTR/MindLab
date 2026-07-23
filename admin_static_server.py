#!/usr/bin/env python3
"""
Simple HTTP Server for  Dashboard
Serves static files and proxies API calls to main Flask app
"""

import http.server
import socketserver
import urllib.request
import urllib.parse
import json
import os
from urllib.error import HTTPError

class AdminDashboardHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=os.getcwd(), **kwargs)
    
    def do_GET(self):
        # Serve admin dashboard on root
        if self.path == '/' or self.path == '/admin':
            self.path = '/admin_dashboard.html'
        
        # Handle API calls - proxy to main Flask app
        if self.path.startswith('/admin/'):
            self.handle_api_request('GET')
            return
        
        # Serve static files
        return super().do_GET()
    
    def do_POST(self):
        # Handle API calls - proxy to main Flask app
        if self.path.startswith('/admin/'):
            self.handle_api_request('POST')
            return
        
        self.send_error(404)
    
    def handle_api_request(self, method):
        """Proxy API requests to main Flask app"""
        try:
            # Main Flask app URL (update this to your main app's URL)
            main_app_url = "http://localhost:5000"  # or your EC2 IP
            
            # Build full URL
            full_url = f"{main_app_url}{self.path}"
            
            # Prepare request
            headers = {}
            for header, value in self.headers.items():
                headers[header] = value
            
            data = None
            if method == 'POST':
                content_length = int(self.headers.get('Content-Length', 0))
                data = self.rfile.read(content_length)
            
            # Make request to main app
            req = urllib.request.Request(full_url, data=data, headers=headers, method=method)
            
            with urllib.request.urlopen(req) as response:
                # Send response back
                self.send_response(response.getcode())
                
                # Copy headers
                for header, value in response.headers.items():
                    self.send_header(header, value)
                self.end_headers()
                
                # Copy response body
                self.wfile.write(response.read())
        
        except HTTPError as e:
            self.send_response(e.code)
            self.end_headers()
            self.wfile.write(e.read())
        
        except Exception as e:
            self.send_error(500, f"Proxy error: {str(e)}")

def run_server(port=8080):
    """Run the admin dashboard server"""
    print(f"🚀 Starting  Dashboard Server on port {port}...")
    print(f"📊 Dashboard will be available at: http://your-ec2-ip:{port}")
    print("📝 Make sure your main Flask app is running on port 5000")
    print("🔐 Press Ctrl+C to stop the server")
    
    with socketserver.TCPServer(("0.0.0.0", port), AdminDashboardHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n🛑 Server stopped by user")

if __name__ == "__main__":
    run_server(8080)