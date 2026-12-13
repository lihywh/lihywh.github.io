"""Shared icons for the directory, reading library and unbranded documents."""

HEAD = """  <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
  <link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" sizes="any">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">"""

MARK = '<img src="/favicon.svg" width="36" height="36" alt="">'
ICONS = {
    '/favicon.ico': {'image/vnd.microsoft.icon', 'image/x-icon', 'image/ico'},
    '/favicon.svg': {'image/svg+xml'},
    '/apple-touch-icon.png': {'image/png'},
    '/icon-192.png': {'image/png'},
    '/icon-512.png': {'image/png'},
    '/site.webmanifest': {'application/manifest+json', 'application/json'},
}
