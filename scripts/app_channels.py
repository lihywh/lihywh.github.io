"""Resolve the approved install channels declared in an app homepage manifest."""

import re
from urllib.parse import parse_qs, urlsplit


def https_link(url):
    parts = urlsplit(url)
    if (parts.scheme != 'https' or not parts.hostname or parts.username or parts.password
            or any(ord(char) <= 32 or char == '\\' for char in url)):
        raise ValueError(f'Expected a public HTTPS URL: {url}')
    return url


def install_channels(config):
    stores = []
    for store in config.get('stores', []):
        url = https_link(store['url'])
        parts = urlsplit(url)
        if parts.hostname == 'play.google.com' and (
            parts.path != '/store/apps/details' or parse_qs(parts.query).get('id') != [config['package_id']]
        ):
            raise ValueError('Google Play URL must match package_id')
        if parts.hostname == 'galaxystore.samsung.com' and parts.path.rstrip('/') != f'/detail/{config["package_id"]}':
            raise ValueError('Galaxy Store URL must match package_id')
        status = store.get('status', 'pending')
        if status == 'public':
            stores.append(store)
        elif status != 'pending':
            raise ValueError(f'Unknown store status: {status}')

    apk = config.get('apk')
    if not apk:
        return None, stores

    repo, asset, tag = apk['repo'], apk['asset'], apk.get('tag')
    if not re.fullmatch(r'[a-zA-Z0-9-]+/[a-zA-Z0-9][a-zA-Z0-9._-]*', repo):
        raise ValueError('Expected apk.repo in owner/repo format')
    if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9._-]*\.apk', asset):
        raise ValueError('Expected a GitHub Release APK asset name')
    if tag is not None and not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9._-]*', tag):
        raise ValueError('Invalid GitHub Release tag')
    if repo.lower() == 'lihywh/lihywh.github.io' and tag is None:
        raise ValueError('Use an explicit tag in the shared site release repository')
    if tag:
        sha, size = apk['sha256'], apk['size_bytes']
        if not re.fullmatch(r'[a-fA-F0-9]{64}', sha) or type(size) is not int or size <= 0:
            raise ValueError('Expected APK size in bytes and a SHA-256 digest')
    releases = f'https://github.com/{repo}/releases'
    return {
        **apk,
        'url': f'{releases}/download/{tag}/{asset}' if tag else f'{releases}/latest/download/{asset}',
        'notes': f'{releases}/tag/{tag}' if tag else f'{releases}/latest',
    }, stores
