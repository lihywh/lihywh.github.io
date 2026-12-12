"""Keep historical links valid while a second static deployment is verified."""
from urllib.parse import urlsplit

LEGACY = 'https://lihywh.github.io'
BRAND = 'https://amaoapps.com'
# Change only after the live cutover. Both generators consume the same value.
SITE = LEGACY
WEB_APP = '/paperfold-studio/app/'


def app_links(links, config, origin):
    if origin not in (LEGACY, BRAND):
        raise ValueError('Unrecognized official origin')
    # An explicit HTTPS policy can belong to another Pages repository.
    return {
        'official_url': origin + urlsplit(links['official_url']).path,
        'privacy_url': (origin + config['privacy_policy'] if config['privacy_policy'].startswith('/')
                        else links['privacy_url']),
    }
