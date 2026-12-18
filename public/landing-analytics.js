(() => {
  'use strict';
  const origin = 'https://hr.arrowsolutions-eg.com';
  const {pathname, href} = window.location;
  if (window.location.origin !== origin || !['/', '/ar/'].includes(pathname) || href.includes('?')) return;
  const key = 'arrow-hr-analytics-consent-v1';
  const id = 'G-Y5G6MC1ZS7';
  const disable = 'ga-disable-' + id;
  const region = document.getElementById('analytics-preferences');
  if (!region) return;
  const allow = region.querySelector('[data-ga-allow]');
  const deny = region.querySelector('[data-ga-deny]');
  const status = region.querySelector('[role="status"]');
  const arabic = pathname === '/ar/';
  let choice = null;
  try { choice = window.localStorage.getItem(key); } catch {}
  let loaded = false;
  window[disable] = true;

  function render() {
    status.textContent = arabic
      ? (choice === 'allow' ? 'التحليلات مفعّلة.' : 'التحليلات غير مفعّلة.')
      : (choice === 'allow' ? 'Analytics is on.' : 'Analytics is off.');
    region.hidden = false;
  }

  function gtag() { window.dataLayer.push(arguments); }

  function enable() {
    if (choice !== 'allow' || window.location.origin !== origin ||
        window.location.pathname !== pathname || window.location.href.includes('?')) return;
    window[disable] = false;
    if (loaded) return;
    loaded = true;
    const page = {page_location: origin + pathname, page_referrer: '', page_title: '', ignore_referrer: true};
    const denied = {ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'};
    window.dataLayer = window.dataLayer || [];
    gtag('consent', 'default', {...denied, analytics_storage: 'denied'});
    gtag('consent', 'update', {...denied, analytics_storage: 'granted'});
    gtag('set', {...page, allow_google_signals: false, allow_ad_personalization_signals: false, send_page_view: false});
    gtag('js', new Date());
    gtag('config', id, {
      ...page, allow_google_signals: false, allow_ad_personalization_signals: false,
      send_page_view: false, cookie_domain: 'none', cookie_prefix: 'arrow_hr',
      cookie_flags: 'SameSite=Lax;Secure', cookie_expires: 15552000
    });
    gtag('event', 'page_view', {...page, send_to: id});
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(script);
  }

  function setChoice(next) {
    choice = next;
    try { window.localStorage.setItem(key, next); } catch {}
    if (next === 'allow') enable();
    else {
      window[disable] = true;
      if (loaded && window.dataLayer) gtag('consent', 'update', {
        analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'
      });
      try {
        for (const cookie of document.cookie.split(';')) {
          const name = cookie.split('=')[0].trim();
          if (/^arrow_hr_ga(?:_[A-Z0-9]+)?$/.test(name)) {
            document.cookie = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
          }
        }
      } catch {}
    }
    render();
  }
  allow.addEventListener('click', () => setChoice('allow'));
  deny.addEventListener('click', () => setChoice('deny'));
  render();
  enable();
})();
