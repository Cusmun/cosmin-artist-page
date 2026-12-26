/* Quiet one-signature guestbook state.
   After a successful sign the entry appears in Signatures immediately,
   the form closes into a thank-you note (with an optional newsletter
   email field if none was submitted), and later visits keep the form
   closed. Recognition is localStorage only: no IP tracking.
   Success is driven by the sign response itself, not by watching the
   status line, so cloned/re-rendered book pages cannot miss it. */
(function () {
  'use strict';
  var KEY = 'guestbookSignedV1';
  var endpointBase = '';
  var watchedForms = new WeakSet();
  var thankedForms = new WeakSet();
  var pendingEmailSubmitted = false;
  var pendingEntry = null;
  try {
    if (/[?&]guestbook-reset\b/.test(window.location.search)) window.localStorage.removeItem(KEY);
  } catch (e) {}
  function readState() {
    try {
      var raw = window.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function saveState(state) {
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fontFamily(font) {
    if (font === 'cinzel') return "'Cinzel',serif";
    if (font === 'cormorant') return "'Cormorant Garamond',serif";
    return "'Caveat',cursive";
  }
  /* Put the just-signed entry at the top of Signatures straight away.
     Re-applied after book re-renders/clones; skipped if the fetched
     list already contains it, so revisits never duplicate it. */
  function injectEntry(state) {
    if (!state || !state.entry || !state.entry.message) return;
    var notes = document.querySelectorAll('.bk-note');
    for (var i = 0; i < notes.length; i++) {
      if ((notes[i].textContent || '').trim() !== 'Signatures') continue;
      var inner = notes[i].parentNode;
      if (!inner || inner.querySelector('[data-gb-instant]')) continue;
      if ((inner.textContent || '').indexOf(state.entry.message) !== -1) continue;
      var p = document.createElement('p');
      p.setAttribute('data-gb-instant', '1');
      p.setAttribute('style', 'margin:0 0 14px');
      var when = '';
      try { when = new Date(state.entry.date || state.signedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) {}
      p.innerHTML = '<span style="display:block;font-family:' + fontFamily(state.entry.font) + ';font-size:20px;line-height:1.25;color:#3a2f22">\u201c' + esc(state.entry.message) + '\u201d</span>' +
        '<span style="display:block;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#8a7a5f;margin-top:2px">' + esc(state.entry.name || 'Anonymous') + (when ? ' \u00b7 ' + esc(when) : '') + '</span>';
      inner.insertBefore(p, notes[i].nextSibling);
    }
  }
  function handleSigned(entry, emailSubmitted) {
    var state = {
      signed: true,
      emailSubmitted: !!emailSubmitted,
      newsletterSubmitted: false,
      endpointBase: endpointBase,
      signedAt: new Date().toISOString(),
      entry: entry || pendingEntry || null
    };
    saveState(state);
    apply();
  }
  if (window.fetch && !window.__gbQuietFetchWrapped) {
    window.__gbQuietFetchWrapped = true;
    var originalFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      var isSign = false;
      var signBody = null;
      try {
        var url = typeof input === 'string' ? input : (input && input.url) || '';
        if (/\/guestbook(\?|$)/.test(url)) {
          endpointBase = url.replace(/\/guestbook.*$/, '');
          var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
          if (method === 'POST' && init && typeof init.body === 'string') {
            isSign = true;
            try { signBody = JSON.parse(init.body); } catch (e) {}
          }
        }
      } catch (e) {}
      var result = originalFetch(input, init);
      if (isSign) {
        result.then(function (r) {
          if (r && r.ok) {
            var entry = signBody ? { name: signBody.name || '', message: signBody.message || '', font: signBody.font || 'caveat', date: new Date().toISOString() } : pendingEntry;
            handleSigned(entry, !!(signBody && signBody.email));
          }
        }).catch(function () {});
      }
      return result;
    };
  }
  function showThankYou(form, state) {
    if (!form || thankedForms.has(form) || !form.parentNode) return; form.style.display = 'none'; if (form.parentNode.querySelector('.guestbook-thanks')) { thankedForms.add(form); return; }
    thankedForms.add(form);
    form.style.display = 'none';
    var box = document.createElement('div');
    box.className = 'guestbook-thanks';
    var html = '<p style="font-family:var(--serif);font-style:italic;font-size:1.15rem;color:var(--ink);margin:0 0 .4rem">Thank you \u2014 your words are in the book.</p>';
    if (state && state.newsletterSubmitted) {
      html += '<p style="font-size:.95rem;color:var(--ink-soft);margin:0">And you are on the list for occasional letters.</p>';
    } else if (!state || !state.emailSubmitted) {
      html += '<form class="guestbook-newsletter" novalidate>' +
        '<label style="display:block;font-size:.72rem;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-soft);margin:.9rem 0 .35rem">Email for the newsletter (optional)</label>' +
        '<input type="email" autocomplete="email" placeholder="you@example.com" class="gb-thanks-email" style="width:100%;box-sizing:border-box;background:transparent;border:1px solid var(--line);border-radius:4px;padding:.65rem .8rem;font:inherit;color:var(--ink);margin-bottom:.6rem">' +
        '<label style="display:flex;gap:.55rem;align-items:flex-start;font-size:.85rem;color:var(--ink-soft);margin-bottom:.9rem;cursor:pointer">' +
        '<input type="checkbox" class="gb-thanks-consent" style="margin-top:.2rem">' +
        '<span>Email me occasional letters when new music arrives, and about Cosmin\'s products.</span></label>' +
        '<button type="submit" style="background:var(--ink);color:var(--paper);border:none;border-radius:999px;padding:.7rem 1.6rem;font:inherit;cursor:pointer">Join the newsletter</button>' +
        '<p class="gb-thanks-msg" role="status" style="min-height:1.2em;font-size:.88rem;color:var(--ink-soft);margin:.6rem 0 0"></p></form>';
    }
    box.innerHTML = html;
    form.parentNode.insertBefore(box, form.nextSibling);
    var nlForm = box.querySelector('.guestbook-newsletter');
    if (!nlForm) return;
    nlForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var emailEl = box.querySelector('.gb-thanks-email');
      var consentEl = box.querySelector('.gb-thanks-consent');
      var msg = box.querySelector('.gb-thanks-msg');
      var email = emailEl ? emailEl.value.trim() : '';
      if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = 'Please add a valid email address.'; return; }
      if (!consentEl || !consentEl.checked) { msg.textContent = 'Please tick the box so we may email you.'; return; }
      var base = endpointBase || state.endpointBase || '';
      msg.textContent = 'One moment\u2026';
      window.fetch(base + '/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, source: 'artist', marketingConsent: true }) })
        .then(function (r) {
          if (!r.ok) throw new Error('subscribe failed');
          state.newsletterSubmitted = true;
          saveState(state);
          box.innerHTML = '<p style="font-family:var(--serif);font-style:italic;font-size:1.05rem;color:var(--ink);margin:0">Thank you \u2014 your words are in the book, and you are on the list for occasional letters.</p>';
        })
        .catch(function () { msg.textContent = 'That did not go through just now. Please try again in a moment.'; });
    });
  }
  function watchForm(form) {
    var state = readState();
    if (state && state.signed) { showThankYou(form, state); return; }
    if (watchedForms.has(form)) return;
    watchedForms.add(form);
    form.addEventListener('submit', function () {
      var emailEl = form.querySelector('#gb-email, [id="gb-email"]');
      var nameEl = form.querySelector('[name="name"]');
      var messageEl = form.querySelector('[name="message"]');
      pendingEmailSubmitted = !!(emailEl && emailEl.value.trim());
      pendingEntry = { name: nameEl ? nameEl.value.trim() : '', message: messageEl ? messageEl.value.trim() : '', font: 'caveat', date: new Date().toISOString() };
    }, true);
    var msg = form.querySelector('#guestbook-msg, [id="guestbook-msg"]');
    if (!msg || !window.MutationObserver) return;
    new MutationObserver(function () {
      if (/^Thank you/.test((msg.textContent || '').trim()) && !(readState() || {}).signed) {
        handleSigned(pendingEntry, pendingEmailSubmitted);
      }
    }).observe(msg, { childList: true, characterData: true, subtree: true });
  }
  function apply() {
    var state = readState();
    var forms = document.querySelectorAll('[id="guestbook-form"]');
    for (var i = 0; i < forms.length; i++) watchForm(forms[i]);
    if (state && state.signed) injectEntry(state);
  }
  if (window.MutationObserver && document.documentElement) {
    new MutationObserver(apply).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
})();
