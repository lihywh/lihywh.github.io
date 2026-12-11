(() => {
  const settings = document.querySelector('[data-analytics-settings]');
  if (!settings || location.hostname !== 'lihywh.github.io'
      || document.querySelector('[data-detect-language][data-redirecting]')) return;

  const productionId = 'G-R1W5GKRBRT';
  const testId = 'G-SSJB2NWSM2';
  const testKey = 'amao-website-analytics-test';
  const testCookiePrefix = 'amao_qa';
  const testParameter = new URLSearchParams(location.search).get('ga_test');

  function testMode() {
    try {
      if (testParameter === '0') sessionStorage.removeItem(testKey);
      else if (testParameter !== null) sessionStorage.setItem(testKey, '1');
      return sessionStorage.getItem(testKey) === '1';
    } catch {
      return testParameter !== null && testParameter !== '0';
    }
  }

  const testing = testMode();
  // The page used to exit QA is also part of the QA workflow.
  if (testParameter === '0') return;
  const measurementId = testing ? testId : productionId;
  const preferenceKey = 'amao-website-analytics-v1';
  const disableKey = `ga-disable-${measurementId}`;
  const countEndpoint = 'https://script.google.com/macros/s/AKfycbyKCjzvRsrl3XYV4NnDcW6a5qs8cTGX_7ehRpHprzWmBtsa5GdbeBVNZ_9X3nsJBjDb/exec';
  const options = settings.querySelector('details');
  const buttons = [...settings.querySelectorAll('[data-analytics-choice]')];
  const app = document.querySelector('main[data-analytics-app]');
  const context = { page_location: location.origin + location.pathname, page_title: document.title };
  const campaigns = {
    'gopad-jp-review': {
      app: 'com.amao.gopad',
      sources: { x: 'organic_social', youtube: 'organic_social', website: 'referral' },
    },
    'apkmanager-tw-backup': {
      app: 'aMao.apkManager',
      sources: { youtube: 'organic_social', website: 'referral' },
    },
    'apkmanager-en-bluetooth': {
      app: 'aMao.apkManager',
      sources: { reddit: 'organic_social' },
    },
  };
  const query = new URLSearchParams(location.search);
  const campaignId = query.get('utm_campaign');
  const source = query.get('utm_source');
  const medium = query.get('utm_medium');
  const campaign = Object.hasOwn(campaigns, campaignId) ? campaigns[campaignId] : null;
  const campaignActive = campaign && campaign.app === app?.dataset.analyticsApp
    && Object.hasOwn(campaign.sources, source) && campaign.sources[source] === medium;
  const campaignSettings = campaignActive ? {
    campaign_source: source, campaign_medium: medium, campaign_name: campaignId,
    campaign_id: campaignId,
  } : {};
  const campaignFields = campaignActive ? { app_campaign: campaignId, app_campaign_source: source } : {};
  const playLinks = [];
  if (campaignActive) {
    const params = new URLSearchParams({ utm_source: source, utm_medium: medium, utm_campaign: campaignId });
    if (testing) params.set('analytics_traffic', 'test');
    for (const link of app.querySelectorAll('.install-actions a.install-link')) {
      const target = new URL(link.href);
      if (target.origin !== 'https://play.google.com' || target.pathname !== '/store/apps/details'
          || target.searchParams.get('id') !== campaign.app || target.searchParams.has('referrer')) continue;
      const original = link.href;
      target.searchParams.set('referrer', params.toString());
      playLinks.push({ link, original, attributed: target.href });
    }
  }
  if (testing) context.analytics_traffic = 'test';
  if (app) context.app_package = app.dataset.analyticsApp;
  if (document.referrer) context.page_referrer = new URL(document.referrer).origin;
  const noAds = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
  let choice;
  let tagLoaded = false;
  let counted = false;

  function recordPageOpen() {
    const page = app?.dataset.analyticsApp || 'home';
    fetch(countEndpoint, {
      method: 'POST', body: `${testing ? 'test' : 'site'}:${page}`,
      credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'no-cors', keepalive: true,
    }).catch(() => {});
  }

  function enableAnalytics() {
    window[disableKey] = false;
    if (!tagLoaded) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('consent', 'default', { ...noAds, analytics_storage: 'denied' });
      // Suppress the tag's initialization view before sending our own page_view.
      window.gtag('set', 'send_page_view', false);
      if (testing) window.gtag('set', 'cookie_prefix', testCookiePrefix);
    }
    window.gtag('consent', 'update', { ...noAds, analytics_storage: 'granted' });
    if (!tagLoaded) {
      tagLoaded = true;
      window.gtag('js', new Date());
      window.gtag('config', measurementId, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        cookie_expires: 90 * 24 * 60 * 60,
        ...context,
        ...campaignSettings,
      });
      const tag = document.createElement('script');
      tag.async = true;
      tag.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
      document.head.append(tag);
    }
    if (!counted) {
      counted = true;
      window.gtag('event', 'page_view', { ...context, ...campaignFields });
    }
  }

  function applyChoice(value) {
    choice = value;
    for (const { link, original, attributed } of playLinks) {
      link.href = choice === 'allow' ? attributed : original;
    }
    settings.toggleAttribute('data-pending', !choice);
    options.open = !choice;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.analyticsChoice === choice));
    if (choice === 'allow') {
      enableAnalytics();
    } else {
      window[disableKey] = true;
      if (tagLoaded) window.gtag('consent', 'update', { ...noAds, analytics_storage: 'denied' });
      if (choice === 'decline') {
        const testCookies = document.cookie.split(';').map(cookie => cookie.trim().split('=')[0])
          .filter(name => name.startsWith(`${testCookiePrefix}_`));
        for (const name of ['_ga', `_ga_${productionId.slice(2)}`, `_ga_${testId.slice(2)}`, ...testCookies]) {
          const expired = `${name}=; Max-Age=0; path=/; Secure; SameSite=Lax`;
          document.cookie = expired;
          document.cookie = `${expired}; Domain=${location.hostname}`;
        }
      }
    }
  }

  function readChoice() {
    try { return localStorage.getItem(preferenceKey); }
    catch { return null; }
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const value = button.dataset.analyticsChoice;
      try { localStorage.setItem(preferenceKey, value); } catch { /* This page still honors the choice. */ }
      applyChoice(value);
      options.querySelector('summary').focus({ preventScroll: true });
    });
  }
  window.addEventListener('storage', event => {
    if (event.key === preferenceKey || event.key === null) applyChoice(readChoice());
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      if (testMode() !== testing) {
        window[disableKey] = true;
        location.reload();
        return;
      }
      counted = false;
      applyChoice(readChoice());
    }
  });

  function recordInstallClick(event) {
    if (choice !== 'allow' || event.defaultPrevented || (event.type === 'auxclick' && event.button !== 1)) return;
    const link = event.target.closest('.app-downloads a.app-download, .install-actions a.install-link');
    if (!link) return;
    const url = new URL(link.href);
    const events = { 'play.google.com': 'google_play_click', 'galaxystore.samsung.com': 'galaxy_store_click' };
    const name = url.hostname === 'github.com' && url.pathname.endsWith('.apk') ? 'apk_click' : events[url.hostname];
    const appPackage = link.closest('[data-analytics-app]')?.dataset.analyticsApp;
    if (!name || !appPackage) return;
    const attribution = campaignActive && appPackage === campaign.app ? campaignFields : {};
    window.gtag('event', name, { ...context, ...attribution, app_package: appPackage });
  }
  document.addEventListener('click', recordInstallClick);
  document.addEventListener('auxclick', recordInstallClick);
  if (document.prerendering) {
    document.addEventListener('prerenderingchange', recordPageOpen, { once: true });
  } else {
    recordPageOpen();
  }
  applyChoice(readChoice());
  settings.hidden = false;
})();
