function browserLanguage() {
  const preferences = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of preferences) {
    try {
      const { language, script, region } = new Intl.Locale(tag);
      if (language === 'en') return 'en';
      if (language === 'zh' || language === 'yue') {
        if (script === 'Hans') return 'zh-Hans';
        return script === 'Hant' || language === 'yue' || ['TW', 'HK', 'MO'].includes(region)
          ? 'zh-Hant' : 'zh-Hans';
      }
    } catch { /* Skip malformed tags and try the next language. */ }
  }
  return 'en';
}

function preferredLanguage(page, saved, supported) {
  const requested = page.searchParams.get('lang');
  return supported(requested) ? requested : supported(saved) ? saved : browserLanguage();
}
// End of shared entry policy.

function setupLanguageMenu(menu) {
  const key = 'amao-website-language-v1';
  const current = menu.querySelector('[aria-current]');
  const active = current.lang;
  const links = new Map([...menu.querySelectorAll('a[hreflang]')].map(a => [a.hreflang, a]));
  const supported = lang => lang === active || links.has(lang);
  const page = new URL(location.href);
  let saved;
  try { saved = localStorage.getItem(key); } catch { /* Explicit links still work. */ }

  // Only unqualified entry pages detect language. Direct links override this visit only.
  if ('detectLanguage' in menu.dataset) {
    const preferred = preferredLanguage(page, saved, supported);
    const alternate = links.get(preferred);
    if (alternate) {
      const target = new URL(alternate.href);
      target.search = page.search;
      target.hash = page.hash;
      menu.dataset.redirecting = '';
      location.replace(target.href);
      return;
    }
  }

  const [rememberLabel, resetLabel] = {
    'zh-Hans': ['记住简体中文', '跟随浏览器'],
    'zh-Hant': ['記住繁體中文', '跟隨瀏覽器'],
    en: ['Remember English', 'Use browser language'],
  }[active];
  const remember = document.createElement('button');
  remember.type = 'button';
  remember.lang = active;
  remember.textContent = current.textContent;
  remember.title = rememberLabel;
  remember.setAttribute('aria-label', rememberLabel);
  remember.setAttribute('aria-current', 'true');
  current.replaceWith(remember);

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = resetLabel;
  reset.hidden = !supported(saved);
  menu.append(reset);

  function save(lang) {
    try {
      localStorage.setItem(key, lang);
      reset.hidden = false;
    } catch { /* A blocked write must not interrupt navigation. */ }
  }

  // Keep this page's campaign parameters and fragment, but use the target's language pin.
  function destination(link, manual) {
    const target = new URL(link?.href || location.href);
    const pin = manual && target.searchParams.get('lang');
    target.search = location.search;
    target.searchParams.delete('lang');
    if (pin) target.searchParams.set('lang', pin);
    target.hash = location.hash;
    return target.href;
  }

  remember.addEventListener('click', () => save(active));
  for (const [lang, link] of links) {
    link.addEventListener('click', () => {
      link.href = destination(link, true);
      save(lang);
    });
  }
  reset.addEventListener('click', () => {
    try { localStorage.removeItem(key); } catch { return; }
    reset.hidden = true;
    const alternate = links.get(browserLanguage());
    const url = destination(alternate, false);
    if (alternate) location.replace(url);
    else history.replaceState(history.state, '', url);
  });
}

const languageMenu = document.querySelector('.directory-languages, .app-languages');
if (languageMenu) setupLanguageMenu(languageMenu);

const sharePanel = document.querySelector('.share-panel');

if (sharePanel) {
  const address = sharePanel.querySelector('input');
  const status = sharePanel.querySelector('[role="status"]');
  const nativeShare = sharePanel.querySelector('[data-native-share]');
  const copy = sharePanel.querySelector('[data-copy-share]');
  const appName = sharePanel.dataset.appName;

  if (typeof navigator.share === 'function') {
    nativeShare.hidden = false;
    nativeShare.addEventListener('click', async () => {
      status.textContent = '';
      try {
        await navigator.share({ title: appName, text: appName, url: address.value });
      } catch (error) {
        if (error.name !== 'AbortError') {
          status.textContent = copy.hidden ? sharePanel.dataset.copyError : sharePanel.dataset.shareError;
        }
      }
    });
  }

  if (typeof navigator.clipboard?.writeText === 'function') {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(address.value);
        status.textContent = sharePanel.dataset.copyOk;
      } catch {
        address.focus();
        address.select();
        status.textContent = sharePanel.dataset.copyError;
      }
    });
  }
}
