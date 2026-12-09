// Page-level motion for the story: photo reveals, notebook lines, step counters,
// a reading-progress line, and keeping every ScrollTrigger in page order.
(function () {
  const root = document.documentElement
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const touch = matchMedia('(pointer: coarse)').matches
  // iOS resizes the viewport as the address bar slides; don't re-measure every trigger for that.
  ScrollTrigger.config({ ignoreMobileResize: true })
  // Only ever run off the display's own refresh (ProMotion iPhones and Macs get up to 120 Hz).
  gsap.ticker.lagSmoothing(500, 33)

  // Hold the page still until the preloader has opened onto the hero.
  const loader = document.querySelector('[data-anm-gp-loader]')
  const unlock = () => { root.classList.remove('is-loading'); ScrollTrigger.refresh() }
  if (!loader || reduced) unlock()
  else {
    const mo = new MutationObserver(() => { if (loader.classList.contains('is-done')) { mo.disconnect(); unlock() } })
    mo.observe(loader, { attributes: true, attributeFilter: ['class'] })
    setTimeout(() => { mo.disconnect(); if (root.classList.contains('is-loading')) unlock() }, 9000)
  }

  const bar = document.createElement('div')
  bar.className = 'progress'
  document.body.appendChild(bar)
  gsap.to(bar, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } })

  if (!reduced) {
    // Photos: the frame slides up while the picture slides down inside it, so it
    // reads as a wipe, but it's two transforms (no clip-path repaint per frame).
    gsap.utils.toArray('[data-ph]').forEach((fig) => {
      const inner = fig.querySelector('.ph_in')
      const counter = fig.querySelector('.ph_ct')
      const img = counter.querySelector('img')
      const cap = fig.querySelector('figcaption')
      gsap.set(inner, { yPercent: 100 })
      gsap.set(counter, { yPercent: -100 })
      gsap.set(cap, { autoAlpha: 0, y: 12 })
      gsap.timeline({ scrollTrigger: { trigger: fig, start: 'top 92%', once: true } })
        .to([inner, counter], { yPercent: 0, duration: 1.2, ease: 'annnimateInOut', clearProps: 'transform' })
        .to(cap, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'annnimate', clearProps: 'transform' }, '-=0.5')
      // Parallax: a fixed zoom with a small drift, so the image is never re-rasterised.
      gsap.fromTo(img, { yPercent: -4, scale: 1.12 }, {
        yPercent: 4, scale: 1.12, ease: 'none',
        scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: touch ? 0.4 : true },
      })
    })

    // Notebook lines tick in one after another.
    gsap.utils.toArray('.day_notes').forEach((aside) => {
      const lines = aside.querySelectorAll('.note, .notes_label')
      gsap.from(lines, {
        autoAlpha: 0, x: -14, duration: 0.7, ease: 'annnimate', stagger: 0.035,
        scrollTrigger: { trigger: aside, start: 'top 82%', once: true },
      })
    })

    // Big day numerals drift against the scroll.
    gsap.utils.toArray('.day_num').forEach((n) => {
      gsap.fromTo(n, { yPercent: 18 }, { yPercent: -10, ease: 'none', scrollTrigger: { trigger: n, start: 'top bottom', end: 'bottom top', scrub: true } })
    })
  }

  // Step counters roll up to the day's total.
  gsap.utils.toArray('[data-count]').forEach((el) => {
    const to = +el.dataset.count
    if (reduced) return
    const o = { v: 0 }
    el.textContent = '0'
    gsap.to(o, {
      v: to, duration: 1.8, ease: 'power3.out',
      onUpdate: () => { el.textContent = Math.round(o.v).toLocaleString('en-US') },
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
    })
  })

  // Components boot in script order, not page order: sort triggers by position
  // so pins further down account for the ones above them.
  const settle = () => { ScrollTrigger.sort(); ScrollTrigger.refresh() }
  settle()
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle)
  addEventListener('load', settle, { once: true })
})()
