const languageMenu = document.querySelector('[data-detect-language]');
if (languageMenu && !new URLSearchParams(location.search).has('lang')) {
  const language = navigator.language;
  const locale = /^(?:yue|zh-(?:hant|tw|hk|mo))(?:-|$)/i.test(language) ? 'zh-Hant'
    : /^zh(?:-|$)/i.test(language) ? 'zh-Hans' : 'en';
  const alternate = languageMenu.querySelector(`a[hreflang="${locale}"]`);
  if (alternate) {
    const target = new URL(alternate.href);
    target.search = location.search;
    target.hash = location.hash;
    languageMenu.dataset.redirecting = '';
    location.replace(target.href);
  }
}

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
