/* Quiet one-signature guestbook state (staging).
   After a successful sign the form closes into a thank-you state.
   The signed state is remembered locally, so a revisit shows the
   thank-you state instead of the form again. No scolding, no
   change to the book's flip, order or design. */
(function () {
  'use strict';
  var KEY = 'guestbookSignedV1';
  var pendingEmailSubmitted = false;
  var endpointBase = '';

  function readState() {
    try { return JSON.parse(window.localStorage.getItem(KEY)) || null; }
    catch (e) { return null; }
  }
  function saveState(state) {
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  /* Remember which endpoint the existing guestbook form posts to,
     so the optional newsletter signup can use its /subscribe route. */
  if (window.fetch) {
    var originalFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      try {
        var url = typeof input === 'string' ? input : (input && input.url) || '';
        if (/\/guestbook(\?|$)/.test(url)) {
          endpointBase = url.replace(/\/guestbook(\?.*)?$/, '');
        }
      } catch (e) {}
      return originalFetch(input, init);
    };
  }

  function showThankYou(form, state) {
    if (!form || form.dataset.quietThankYou) return;
    form.dataset.quietThankYou = '1';
    form.style.display = 'none';

    var box = document.createElement('div');
    box.className = 'guestbook-thanks';
    var html =
      '<p style="font-family:var(--serif);font-style:italic;font-size:1.05rem;' +
      'color:var(--ink);margin:0 0 .6rem">Thank you \u2014 your words are in the book.</p>';

    if (!state.emailSubmitted && !state.newsletterSubmitted) {
      html +=
        '<form class="guestbook-newsletter" novalidate>' +
        '<label style="display:block;font-size:.72rem;letter-spacing:.14em;' +
        'text-transform:uppercase;color:var(--ink-soft);margin:.9rem 0 .35rem" ' +
        'for="gb-thanks-email">Email for the newsletter (optional)</label>' +
        '<input id="gb-thanks-email" type="email" autocomplete="email" ' +
        'placeholder="you@example.com" style="width:100%;box-sizing:border-box;' +
        'background:transparent;border:1px solid var(--line);border-radius:4px;' +
        'padding:.65rem .8rem;font:inherit;color:var(--ink);margin-bottom:.6rem">' +
        '<label style="display:flex;gap:.55rem;align-items:flex-start;font-size:.85rem;' +
        'color:var(--ink-soft);margin-bottom:.9rem;cursor:pointer">' +
        '<input type="checkbox" class="gb-thanks-consent" style="margin-top:.2rem">' +
        '<span>Email me occasional letters when new music arrives, and about ' +
        'Cosmin\'s products.</span></label>' +
        '<button type="submit" style="background:var(--ink);color:var(--paper);' +
        'border:none;border-radius:999px;padding:.7rem 1.6rem;font:inherit;' +
        'cursor:pointer">Join the newsletter</button>' +
        '<p class="gb-thanks-msg" role="status" style="min-height:1.2em;' +
        'font-size:.88rem;color:var(--ink-soft);margin:.6rem 0 0"></p></form>';
    }
    box.innerHTML = html;
    form.parentNode.insertBefore(box, form.nextSibling);

    var nlForm = box.querySelector('.guestbook-newsletter');
    if (!nlForm) return;
    nlForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var emailEl = box.querySelector('#gb-thanks-email');
      var consentEl = box.querySelector('.gb-thanks-consent');
      var msg = box.querySelector('.gb-thanks-msg');
      var email = emailEl ? emailEl.value.trim() : '';
      if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        msg.textContent = 'Please add a valid email address.';
        return;
      }
      if (!consentEl || !consentEl.checked) {
        msg.textContent = 'Please tick the box so we may email you.';
        return;
      }
      var base = endpointBase || state.endpointBase || '';
      msg.textContent = 'One moment\u2026';
      window.fetch(base + '/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, source: 'artist', marketingConsent: true })
      }).then(function (r) {
        if (!r.ok) throw new Error('subscribe failed');
        state.newsletterSubmitted = true;
        saveState(state);
        box.innerHTML =
          '<p style="font-family:var(--serif);font-style:italic;font-size:1.05rem;' +
          'color:var(--ink);margin:0">Thank you \u2014 your words are in the book, ' +
          'and you are on the list for occasional letters.</p>';
      }).catch(function () {
        msg.textContent = 'That did not go through just now. Please try again in a moment.';
      });
    });
  }

  function apply() {
    var form = document.getElementById('guestbook-form');
    if (!form) return;
    var state = readState();
    if (state && state.signed) { showThankYou(form, state); return; }
    if (form.dataset.quietWatched) return;
    form.dataset.quietWatched = '1';

    form.addEventListener('submit', function () {
      var emailEl = document.getElementById('gb-email');
      pendingEmailSubmitted = !!(emailEl && emailEl.value.trim());
    }, true);

    var msg = document.getElementById('guestbook-msg');
    if (!msg || !window.MutationObserver) return;
    new MutationObserver(function () {
      if (/^Thank you/.test((msg.textContent || '').trim())) {
        var signedState = {
          signed: true,
          emailSubmitted: pendingEmailSubmitted,
          newsletterSubmitted: false,
          endpointBase: endpointBase,
          signedAt: new Date().toISOString()
        };
        saveState(signedState);
        showThankYou(form, signedState);
      }
    }).observe(msg, { childList: true, characterData: true, subtree: true });
  }

  /* The book builds its pages dynamically, so watch for the form. */
  if (window.MutationObserver && document.documentElement) {
    new MutationObserver(apply).observe(document.documentElement, {
      childList: true, subtree: true
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
})();
