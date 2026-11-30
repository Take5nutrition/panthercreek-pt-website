/* Cloudflare Turnstile: the "Verify you are human" check on the appointment
   request form (every page) and the contact form (Nov 2026).

   It asks /api/turnstile-config for the site key and does nothing until both
   keys (TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY) are set in Vercel. The box
   goes just above the form's submit button, and its token rides along with
   the form as "cf-turnstile-response"; api/_turnstile.js checks it before
   anything is emailed. Each token works once, so the box starts over after
   every send. */
(function () {
  var FORMS = { apptForm: 'appointment', contactForm: 'contact' };
  var MSG = 'Please finish the “Verify you are human” check, then send it again.';
  var api = null;
  var widgets = {};

  function siteKey() {
    return fetch('/api/turnstile-config')
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (j) { return (j && j.siteKey) || ''; })
      .catch(function () { return ''; });
  }

  function loadApi() {
    return new Promise(function (resolve, reject) {
      if (window.turnstile) return resolve(window.turnstile);
      var s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = function () { window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not start')); };
      s.onerror = function () { reject(new Error('Turnstile did not load')); };
      document.head.appendChild(s);
    });
  }

  function token(form) {
    var input = form.querySelector('[name="cf-turnstile-response"]');
    return input ? input.value : '';
  }

  function note(form, show) {
    var p = form.querySelector('.cf-human-msg');
    if (!p) {
      if (!show) return;
      p = document.createElement('p');
      p.className = 'cf-human-msg';
      p.setAttribute('role', 'alert');
      p.style.cssText = 'margin:-6px 0 0;color:#B3261E;font:500 .85rem/1.5 var(--sans, inherit)';
      p.textContent = MSG;
      var box = form.querySelector('.cf-human');
      box.parentNode.insertBefore(p, box.nextSibling);
    }
    p.style.display = show ? '' : 'none';
  }

  function mount(form, key) {
    var btn = form.querySelector('button[type="submit"]');
    var anchor = btn;
    while (anchor && anchor.parentNode !== form) anchor = anchor.parentNode;
    var box = document.createElement('div');
    box.className = 'cf-human';
    box.style.cssText = 'min-height:65px';
    form.insertBefore(box, anchor || null);
    widgets[form.id] = api.render(box, {
      sitekey: key,
      action: FORMS[form.id],
      theme: 'light',
      size: 'flexible',
      callback: function () { note(form, false); },
    });
  }

  // Runs before the page's own submit handler (capture on the document comes
  // first). No token yet: stop the send and say so. With one: let it go, then
  // start the check over for the next send once the page has read the token.
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || !(form.id in widgets)) return;
    if (!token(form)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      note(form, true);
      return;
    }
    note(form, false);
    var id = widgets[form.id];
    setTimeout(function () { try { api.reset(id); } catch (err) { /* already gone */ } }, 0);
  }, true);

  function start() {
    var forms = Object.keys(FORMS).map(function (id) { return document.getElementById(id); }).filter(Boolean);
    if (!forms.length) return;
    siteKey().then(function (key) {
      if (!key) return; // not set up yet: the forms work as before
      return loadApi().then(function (t) {
        api = t;
        forms.forEach(function (f) { mount(f, key); });
      });
    }).catch(function (err) { console.error(err); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
