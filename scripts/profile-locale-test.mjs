// The historical route is case-sensitive and belongs to just this profile.
export function profileLocalePath(page, config, lang) {
  const legacy = page === '/download/domino-chime/' &&
    config.package_id === 'com.amao.dominochime' &&
    (lang === 'zh-Hans' || lang === 'zh-Hant');
  return page + (legacy ? lang : lang.toLowerCase()) + '/';
}
