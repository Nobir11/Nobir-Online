(function () {
  'use strict';

  function setStatus(form, message, type) {
    var status = form.parentElement && form.parentElement.querySelector('.newsletter-status');
    if (!status) return;
    status.textContent = message;
    status.className = 'newsletter-status' + (type ? ' is-' + type : '');
  }

  document.querySelectorAll('.newsletter-form').forEach(function (form) {
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if(form.elements._gotcha?.value)return;
      var button = form.querySelector('button[type="submit"]');
      if(button&&button.disabled)return;
      var original = button ? button.innerHTML : '';
      if (button) {
        button.disabled = true;
        button.textContent = 'Joining...';
      }
      setStatus(form, '', '');

      try {
        var response = await fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: { Accept: 'application/json' }
        });
        if (!response.ok) throw new Error('Subscription request failed');
        form.reset();
        setStatus(form, 'Thank you. Your subscription request has been received.', 'success');
      } catch (error) {
        setStatus(form, 'Could not subscribe right now. Please try again in a moment.', 'error');
      } finally {
        if (button) {
          button.disabled = false;
          button.innerHTML = original;
          if (window.lucide) window.lucide.createIcons();
        }
      }
    });
  });
})();
