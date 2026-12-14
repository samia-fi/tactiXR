from starlette.responses import JSONResponse


class UploadLimitMiddleware:
    """Bound the multipart request before Starlette spools files to disk."""

    def __init__(self, app, max_bytes=12 * 1024 * 1024):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http' or scope['path'] not in ('/api/board-vision/extract', '/api/ai-insights'):
            return await self.app(scope, receive, send)
        body = bytearray()
        while True:
            message = await receive()
            if message['type'] == 'http.disconnect':
                return
            body.extend(message.get('body', b''))
            limit = 1024 * 1024 if scope['path'] == '/api/ai-insights' else self.max_bytes
            if len(body) > limit:
                detail = {'code':'ai_request_too_large','message':'AI Insights analysis snapshot exceeds 1 MB.'} if scope['path'] == '/api/ai-insights' else 'Upload request exceeds 12 MB. Images must be under 10 MB.'
                return await JSONResponse({'detail': detail}, status_code=413)(scope, receive, send)
            if not message.get('more_body', False):
                break
        delivered = False

        async def limited_receive():
            nonlocal delivered
            if delivered:
                return await receive()
            delivered = True
            return {'type': 'http.request', 'body': bytes(body), 'more_body': False}

        await self.app(scope, limited_receive, send)
