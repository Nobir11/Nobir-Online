/*
=====================================================================
  NOBIR HOSSEN | GROWTH OS · shared interaction engine
  Sticky nav · mobile drawer · scroll reveal · counters ·
  tabs · FAQ · lightbox · scroll progress · forms
=====================================================================
*/
document.addEventListener('DOMContentLoaded', () => {

  /* ---- Lucide icons ---- */
  if (window.lucide) window.lucide && lucide.createIcons();

  /* ---- Year stamp ---- */
  document.querySelectorAll('[data-year]').forEach(el => el.textContent = new Date().getFullYear());

  /* ---- Sticky header ---- */
  const header = document.getElementById('header');
  const onScrollHeader = () => header && header.classList.toggle('scrolled', window.scrollY > 40);
  onScrollHeader();
  window.addEventListener('scroll', onScrollHeader, { passive: true });

  /* ---- Scroll progress bar ---- */
  const prog = document.getElementById('progress');
  if (prog) {
    window.addEventListener('scroll', () => {
      const h = document.documentElement;
      const denom = h.scrollHeight - h.clientHeight;
      prog.style.width = (denom > 0 ? (h.scrollTop / denom) * 100 : 0) + '%';
    }, { passive: true });
  }

  /* ---- Mobile drawer ---- */
  const toggle = document.getElementById('navToggle');
  const links = document.getElementById('navLinks');
  if (toggle && links) {
    const setMenu = (open) => {
      links.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      toggle.innerHTML = `<i data-lucide="${open ? 'x' : 'menu'}"></i>`;
      document.body.style.overflow = open ? 'hidden' : '';
      if (window.lucide) window.lucide && lucide.createIcons();
    };
    toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setMenu(!links.classList.contains('open'));
    });
    // close when a link is tapped
    links.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
    // close when tapping outside the open drawer
    document.addEventListener('click', (e) => {
      if (links.classList.contains('open') && !links.contains(e.target) && !toggle.contains(e.target)) setMenu(false);
    });
    // close on Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && links.classList.contains('open')) setMenu(false);
    });
    // reset if resized up to desktop while open (prevents stuck menu and locked scroll)
    let rT;
    window.addEventListener('resize', () => {
      clearTimeout(rT);
      rT = setTimeout(() => { if (window.innerWidth > 980 && links.classList.contains('open')) setMenu(false); }, 150);
    }, { passive: true });
  }

  /* ---- Active nav link by filename ---- */
  const path = (location.pathname.split('/').filter(Boolean).pop() || 'index').toLowerCase().replace(/\.html$/, '') + '.html';
  document.querySelectorAll('.nav-links a').forEach(a => {
    const href = (a.getAttribute('href') || '').toLowerCase();
    if (href === path || (path === 'index.html' && (href === './' || href === 'index.html'))) {
      a.classList.add('active');
    }
  });

  /* ---- Scroll reveal ---- */
  const revObserver = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        const c = e.target.querySelector('[data-count]') || (e.target.hasAttribute('data-count') ? e.target : null);
        if (c) runCounter(c);
        revObserver.unobserve(e.target);
      }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => revObserver.observe(el));

  /* counters not wrapped in .reveal */
  const counterObserver = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) { runCounter(e.target); counterObserver.unobserve(e.target); } });
  }, { threshold: 0.4 });
  document.querySelectorAll('[data-count]').forEach(el => {
    if (!el.closest('.reveal')) counterObserver.observe(el);
  });

  function runCounter(el) {
    if (el.dataset.done) return;
    el.dataset.done = '1';
    const target = parseFloat(el.getAttribute('data-count'));
    const suffix = el.getAttribute('data-suffix') || '';
    const decimals = parseInt(el.getAttribute('data-decimals') || '0');
    const dur = 1800, start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / dur, 1);
      const eased = p * (2 - p);
      el.textContent = (eased * target).toFixed(decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + suffix;
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = target.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
    };
    requestAnimationFrame(tick);
  }

  /* ---- Hero dashboard bars fill ---- */
  setTimeout(() => {
    document.querySelectorAll('.bar i').forEach(b => { b.style.height = b.dataset.h || '60%'; });
  }, 500);

  /* ---- Tabs (case studies) ---- */
  const tabBtns = document.querySelectorAll('.tab');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-tab');
      document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const panel = document.getElementById('panel-' + id);
      if (panel) {
        panel.classList.add('active');
        panel.querySelectorAll('.spark path.line').forEach(p => {
          p.style.animation = 'none'; void p.offsetWidth; p.style.animation = 'draw 2.2s var(--ease) forwards';
        });
      }
    });
  });

  /* ---- FAQ accordion ---- */
  document.querySelectorAll('.faq-q').forEach(q => {
    q.addEventListener('click', () => {
      const item = q.closest('.faq-item');
      const a = item.querySelector('.faq-a');
      const open = item.classList.toggle('open');
      a.style.maxHeight = open ? a.scrollHeight + 'px' : '0';
    });
  });

  /* ---- Lightbox ---- */
  const lb = document.getElementById('lightbox');
  if (lb) {
    const lbImg = lb.querySelector('img');
    const lbCap = lb.querySelector('.cap');
    document.querySelectorAll('[data-lightbox]').forEach(img => {
      img.addEventListener('click', () => {
        lbImg.src = img.getAttribute('src');
        lbCap.textContent = img.getAttribute('data-caption') || img.getAttribute('alt') || '';
        lb.classList.add('open');
        document.body.style.overflow = 'hidden';
      });
    });
    const close = () => { lb.classList.remove('open'); document.body.style.overflow = ''; };
    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.closest('.x')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }


  /* ---- Spotlight glow on cards ---- */
  document.querySelectorAll('.card, .proof-card, .book, .quote-card, .doc-card').forEach(c => {
    c.addEventListener('mousemove', (e) => {
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      c.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    });
  });

  /* ---- Contact form (graceful, no backend required) ---- */
  const form = document.getElementById('contactForm');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if(form.elements._gotcha?.value)return;
      const btn = form.querySelector('button[type="submit"]');
      if(btn.disabled)return;
      const orig = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader"></i> Sending…';
      window.lucide && lucide.createIcons();

      const action = form.getAttribute('action');
      const data = new FormData(form);

      const done = (ok) => {
        if (ok) {
          form.innerHTML = `
            <div style="text-align:center;padding:30px 10px;">
              <div style="width:70px;height:70px;border-radius:50%;background:rgba(16,185,129,.08);
                          border:2px solid #10b981;display:grid;place-items:center;margin:0 auto 22px;">
                <i data-lucide="check" style="color:#10b981;width:34px;height:34px;"></i>
              </div>
              <h3 style="margin-bottom:10px;">Message received</h3>
              <p style="margin-bottom:22px;">Thank you, your message is on its way to Nobir's inbox. He usually replies within 12 hours.</p>
              <p style="font-size:.9rem;margin-bottom:14px;color:var(--muted);">Prefer to continue on WhatsApp?</p>
              <a href="https://wa.me/8801913337280" target="_blank" rel="noopener"
                 style="display:inline-flex;align-items:center;gap:8px;background:#25d366;color:#fff;
                        font-family:var(--font-ui);font-weight:600;padding:13px 24px;border-radius:12px;
                        box-shadow:0 8px 22px rgba(37,211,102,.35);">
                <i data-lucide="message-circle" style="width:18px;height:18px;"></i> Chat on WhatsApp now
              </a>
            </div>`;
          window.lucide && lucide.createIcons();
        } else {
          btn.disabled = false;
          btn.innerHTML = orig;
          window.lucide && lucide.createIcons();
          let status=form.querySelector('.form-status');if(!status){status=document.createElement('p');status.className='form-status';status.setAttribute('role','alert');form.append(status);}status.textContent='Your message could not be sent. Your details are still here. Please try again, or email nobir.contact@gmail.com.';
        }
      };

      if (action && action.includes('formspree')) {
        fetch(action, { method: 'POST', body: data, headers: { Accept: 'application/json' } })
          .then(r => done(r.ok)).catch(() => done(false));
      } else {
        done(false);
      }
    });
  }
});
