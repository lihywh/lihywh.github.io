"""Canonical site and the legacy storage origin shared by both deployments."""
import os
from urllib.parse import urlsplit

LEGACY = 'https://lihywh.github.io'
BRAND = 'https://amaoapps.com'
SITE = BRAND
WEB_APP = '/paperfold-studio/app/'


def localized_paths(paths):
    """Pin the auto-detecting first entry to its language, just like a manual link."""
    default = next(iter(paths))
    return {lang: path + ('?lang=' + lang if lang == default else '')
            for lang, path in paths.items()}


def production_build():
    """The same build command runs on production and PR preview branches."""
    return (SITE == BRAND and os.getenv('CF_PAGES') == '1'
            and os.getenv('CF_PAGES_BRANCH') == 'main')


def app_links(links, config, origin):
    if origin not in (LEGACY, BRAND):
        raise ValueError('Unrecognized official origin')
    # An explicit HTTPS policy can belong to another Pages repository.
    return {
        'official_url': origin + urlsplit(links['official_url']).path,
        'privacy_url': (origin + config['privacy_policy'] if config['privacy_policy'].startswith('/')
                        else links['privacy_url']),
    }

def profile_locale_path(page, package, lang):
    """Keep Domino Chime's existing case-sensitive public Chinese routes."""
    if (page, package) == ('/download/domino-chime/', 'com.amao.dominochime'):
        if lang in {'zh-Hans', 'zh-Hant'}:
            return page + lang + '/'
    return page + lang.lower() + '/'
