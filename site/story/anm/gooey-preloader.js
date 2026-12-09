(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  let uid = 0;

  function initGooeyPreloader(container) {
    // --- 1. Selectors ---
    const loader = container.querySelector('[data-anm-gp-loader]');
    const svg = container.querySelector('[data-anm-gp-svg]');
    const page = container.querySelector('[data-anm-gp-page]');
    const blobGroup = container.querySelector('[data-anm-gp-blobs]');
    const blobFilter = container.querySelector('[data-anm-gp-filter="blobs"]');
    const mark = container.querySelector('[data-anm-gp-mark]');
    const count = container.querySelector('[data-anm-gp-count]');
    const pageImg = container.querySelector('[data-anm-gp-page-img]');
    const lines = Array.from(container.querySelectorAll('[data-anm-gp-line]'));
    const replayBtn = container.querySelector('[data-anm-gp-replay]');
    if (!loader || !svg || !page || !blobGroup || !blobFilter) return null;
    const blobBlur = blobFilter.querySelector('feGaussianBlur');

    // --- 2. Config ---
    const minDuration = Math.min(6, Math.max(0.8, parseFloat(container.dataset.anmMinDuration || '2.0')));
    const gooStrength = Math.min(24, Math.max(6, parseFloat(container.dataset.anmGoo || '14')));
    const blobCount = Math.round(Math.min(8, Math.max(3, parseFloat(container.dataset.anmBlobs || '5'))));
    const revealDuration = Math.min(2, Math.max(0.5, parseFloat(container.dataset.anmRevealDuration || '1.1')));

    // --- 3. Constants ---
    // Per blob: size and resting distance as shares of the mark disc, and an angle nudge so the ring is not even.
    const SIZE = [0.34, 0.26, 0.4, 0.22, 0.3, 0.28, 0.36, 0.24];
    const DIST = [2.1, 1.7, 2.4, 1.9, 2.25, 1.8, 2.0, 2.3];
    const JITTER = [0.2, -0.15, 0.1, -0.25, 0.05, 0.18, -0.1, 0.22];
    const SWIRL = 1.1;
    // Progress moves in four steps (25, 50, 75, 100). Each one is due at this share of the minimum time and also
    // waits until that share of the page images has loaded.
    const STEPS = 4;
    const STEP_AT = [0.12, 0.4, 0.68, 0.96];
    const STEP_DUR = 0.55;
    const FINISH_AT = 0.985;
    const FLOW_EASE = 6;
    // The counter rests on each number this long before its next step.
    const STEP_HOLD = 0.1;
    // Blobs below the disc start at this share of their distance, so none rise from the bottom of the screen.
    const LOWER = 0.45;
    const MARK_SHARE = 0.48;
    // The mark fades in over the end of the load and is still finishing when the disc starts opening; the page circle opens over it, so it never fades out.
    const MARK_FROM = 0.8;
    // The reveal starts once the counter has landed and the mark has faded in this far.
    const MARK_REVEAL = 0.95;
    const OPEN_AT = 0;
    const PHOTO_IN = 0.4;
    const RING_GAP = 32;
    const PAGE_ZOOM = 1.3;
    const LINE_PARK = 115;

    // --- 4. State ---
    const id = ++uid;
    const prog = { v: 0 };
    // The goo runs on its own smooth progress; only the counter moves in steps.
    const flow = { v: 0, t: 0 };
    const goo = { blobs: 0 };
    const clip = { r: 0 };
    let w = 1;
    let h = 1;
    let disc = 120;
    let blobs = [];
    let mass = null;
    let digits = [];
    let countFrom = 0;
    let countTo = 0;
    let ringScale = 1;
    let landedAt = 0;
    let target = 0;
    let startedAt = 0;
    let running = false;
    let follow = null;
    let exitTl = null;
    let reduced = false;
    let resizeTimer = null;

    // --- 5. Helpers ---
    function smoothstep(a, b, x) {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    }

    // Images on the page, the preloader's own excluded, so a real site waits for its photos.
    function assetProgress() {
      // NYC: only eager images count (lazy ones never finish off-screen), and give up waiting after 6s.
      if (startedAt && performance.now() - startedAt > 6000) return 1;
      const imgs = Array.from(document.images).filter((img) => !loader.contains(img) && img.loading !== 'lazy');
      if (!imgs.length) return 1;
      return imgs.filter((img) => img.complete).length / imgs.length;
    }

    function applyBlur() {
      blobBlur.setAttribute('stdDeviation', goo.blobs.toFixed(2));
    }

    function make(tag, attrs, parent) {
      const el = document.createElementNS(SVG_NS, tag);
      Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]));
      parent.appendChild(el);
      return el;
    }

    function measure() {
      w = Math.max(1, container.clientWidth);
      h = Math.max(1, container.clientHeight);
      disc = Math.min(210, Math.max(120, w * 0.12));
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      container.style.setProperty('--gp-mark', Math.round(disc * MARK_SHARE) + 'px');
    }

    function applyClip() {
      page.style.setProperty('--gp-r', clip.r.toFixed(2) + 'px');
    }

    function buildBlobs() {
      blobGroup.textContent = '';
      mass = make('circle', { cx: w / 2, cy: h / 2, r: 0 }, blobGroup);
      blobs = [];
      for (let i = 0; i < blobCount; i++) {
        blobs.push({
          el: make('circle', { cx: w / 2, cy: h / 2, r: 0 }, blobGroup),
          angle: (i / blobCount) * Math.PI * 2 + JITTER[i] - Math.PI / 2,
          spin: i % 2 ? -1 : 1,
          size: SIZE[i],
          dist: DIST[i],
        });
      }
    }

    function buildCounter() {
      if (!count) return;
      count.textContent = '';
      digits = [['', '1'], '01234567890'.split(''), '01234567890'.split('')].map((cells) => {
        const col = document.createElement('span');
        col.className = 'gp_digit';
        const strip = document.createElement('span');
        strip.className = 'gp_strip';
        cells.forEach((c) => {
          const cell = document.createElement('span');
          cell.className = 'gp_cell';
          cell.textContent = c;
          strip.appendChild(cell);
        });
        col.appendChild(strip);
        count.appendChild(col);
        return strip;
      });
    }

    // The counter's travel: it starts with its first shown digit on the left margin and ends flush with the right one.
    // The hundreds column is blank until 100, so it starts parked just left of the margin.
    function measureCount() {
      if (!count || !digits.length) return;
      const width = count.offsetWidth;
      const margin = parseFloat(getComputedStyle(count).left) || 0;
      countFrom = -width / 3;
      countTo = w - margin * 2 - width;
      // The blob ring is pulled in where it would reach down into the counter's lane.
      const lane = margin + count.offsetHeight + RING_GAP;
      ringScale = Math.min(1, Math.max(0.4, (h / 2 - lane) / (Math.max(...DIST) * disc * LOWER + disc / 4)));
    }

    // When the counter's last step lands: its schedule, or the four steps with their rests back to back, whichever is later.
    function counterEnd() {
      return Math.max(minDuration * STEP_AT[STEPS - 1], minDuration * STEP_AT[0] + (STEPS - 1) * (STEP_DUR + STEP_HOLD)) + STEP_DUR;
    }

    function digitsOf(n) {
      return n >= 100 ? [1, 10, 10] : [0, Math.floor(n / 10), n % 10];
    }

    // Each step rolls every digit straight from its old number to its new one (75 -> 100 rolls the ones 5 -> 0
    // forward through the extra 0 at the bottom of the strip), while the whole counter slides one quarter along.
    function paintCounter(v) {
      if (!digits.length) return;
      const n = v * 100;
      const k = Math.min(STEPS - 1, Math.floor(n / 25));
      const t = Math.min(1, Math.max(0, (n - k * 25) / 25));
      const a = digitsOf(k * 25);
      const b = digitsOf((k + 1) * 25);
      if (b[2] < a[2]) b[2] += 10;
      [0, 1, 2].forEach((i) => {
        const pos = a[i] + (b[i] - a[i]) * t;
        digits[i].style.transform = 'translateY(' + (-pos).toFixed(3) + 'em)';
      });
      count.style.transform = 'translateX(' + (countFrom + (countTo - countFrom) * v).toFixed(2) + 'px)';
    }

    // Everything the loading phase shows is a pure function of the shown progress.
    function paint() {
      const v = flow.v;
      const s = reduced ? 1 : smoothstep(0, 0.8, v);
      const cx = w / 2;
      const cy = h / 2;
      const radius = disc / 2;
      mass.setAttribute('r', (radius * (reduced ? 1 : 0.45 + 0.55 * v)).toFixed(2));
      blobs.forEach((b) => {
        const a = b.angle + b.spin * v * SWIRL;
        const d = b.dist * disc * ringScale * (1 - s);
        b.el.setAttribute('cx', (cx + Math.cos(a) * d).toFixed(2));
        b.el.setAttribute('cy', (cy + Math.sin(a) * d * (Math.sin(a) > 0 ? LOWER : 1)).toFixed(2));
        b.el.setAttribute('r', (b.size * radius).toFixed(2));
      });
      goo.blobs = reduced ? 0 : gooStrength * smoothstep(0.25, 0.7, v);
      applyBlur();
      if (mark) gsap.set(mark, { autoAlpha: reduced ? 1 : smoothstep(MARK_FROM, 1, v) });
      paintCounter(prog.v);
      loader.setAttribute('aria-valuenow', String(Math.round(prog.v * 100)));
    }

    // --- 6. Animation routines ---
    function parkPage() {
      gsap.set(page, { opacity: reduced ? 1 : 0 });
      if (pageImg) gsap.set(pageImg, { scale: reduced ? 1 : PAGE_ZOOM, force3D: true });
      gsap.set(lines, { yPercent: reduced ? 0 : LINE_PARK, force3D: true });
    }

    // One continuous move with no hold: as the last step lands the goo settles into a clean disc, the counter
    // rolls away, a circle of the page opens from the middle of the disc, and the mark fades out where it is
    // while the circle is still small.
    function buildExit() {
      if (exitTl) exitTl.kill();
      const full = Math.hypot(w, h) / 2 + 2;
      const tl = gsap.timeline({ onComplete: done });
      tl.to(goo, { blobs: 0, duration: 0.5, ease: 'annnimate', onUpdate: applyBlur, data: { label: 'Goo settles into one disc' } }, 0);
      if (digits.length) tl.to(digits, { yPercent: '-=110', duration: 0.6, ease: 'annnimateInOut', data: { label: 'Counter rolls away' } }, 0);
      // The photo fades in inside the disc at the disc's own size, so the logo hands over to it in place, and the
      // held start of Punch keeps the circle on the disc until the photo is in before it grows to the full hero.
      tl.fromTo(page, { opacity: 0 }, { opacity: 1, duration: PHOTO_IN, ease: 'annnimate', data: { label: 'Photo fills the disc' } }, OPEN_AT);
      tl.fromTo(clip, { r: parseFloat(mass.getAttribute('r')) || disc / 2 }, { r: full, duration: revealDuration, ease: 'annnimateInOut', onUpdate: applyClip, data: { label: 'Disc grows into the hero' } }, OPEN_AT);
      if (mark) tl.to(mark, { autoAlpha: 1, duration: 0.45, ease: 'annnimate', data: { label: 'Mark finishes fading in' } }, 0);
      if (pageImg) tl.fromTo(pageImg, { scale: PAGE_ZOOM }, { scale: 1, duration: revealDuration, ease: 'annnimateInOut', force3D: true, data: { label: 'Photo settles' } }, OPEN_AT);
      tl.to(lines, { yPercent: 0, duration: 0.9, ease: 'annnimate', stagger: 0.08, force3D: true, data: { label: 'Headline rises' } }, OPEN_AT + revealDuration * 0.6);
      exitTl = tl;
    }

    function done() {
      gsap.set(page, { clearProps: 'opacity' });
      if (mark) gsap.set(mark, { autoAlpha: 0 });
      // autoAlpha, not only the class: play() leaves an inline visibility that would outrank it.
      gsap.set(loader, { autoAlpha: 0 });
      page.style.removeProperty('--gp-r');
      loader.classList.add('is-done');
      loader.setAttribute('aria-valuenow', '100');
      container.dispatchEvent(new CustomEvent('anm:preloader-done', { bubbles: true }));
    }

    function finish() {
      running = false;
      if (reduced) {
        gsap.set(page, { opacity: 1 });
        page.style.removeProperty('--gp-r');
        if (mark) gsap.to(mark, { autoAlpha: 0, duration: 0.3, ease: 'none' });
        gsap.to(loader, { autoAlpha: 0, duration: 0.3, ease: 'none', onComplete: done });
        return;
      }
      buildExit();
    }

    function tick() {
      if (!running) return;
      const now = performance.now();
      const dt = flow.t ? Math.min(0.05, (now - flow.t) / 1000) : 0;
      flow.t = now;
      // Timed to arrive with the counter's last step (less the smoothing lag), so the disc and 100 land together.
      const raw = Math.min(1, (now - startedAt) / 1000 / (counterEnd() - 1 / FLOW_EASE), assetProgress());
      flow.v = reduced ? raw : flow.v + (raw - flow.v) * (1 - Math.exp(-dt * FLOW_EASE));
      const frac = (performance.now() - startedAt) / 1000 / minDuration;
      const due = STEP_AT.filter((at) => frac >= at).length;
      const step = Math.min(due, Math.floor(assetProgress() * STEPS + 1e-6));
      const want = step / STEPS;
      const settled = !follow || !follow.isActive();
      // One step at a time, and each rests on its number for STEP_HOLD before the next one starts.
      if (want > target + 0.001 && settled && now - landedAt >= STEP_HOLD * 1000) {
        target = Math.min(want, target + 1 / STEPS);
        follow = gsap.to(prog, { v: target, duration: reduced ? 0 : STEP_DUR, ease: 'annnimateInOut', onComplete: () => { landedAt = performance.now(); } });
      }
      paint();
      if (target >= 1 && prog.v >= FINISH_AT && smoothstep(MARK_FROM, 1, flow.v) >= MARK_REVEAL) finish();
    }

    function play() {
      if (exitTl) exitTl.kill();
      exitTl = null;
      if (follow) follow.kill();
      gsap.killTweensOf([goo, clip, loader, mark, page]);
      gsap.set(loader, { autoAlpha: 1 });
      loader.classList.remove('is-done');
      goo.blobs = 0;
      clip.r = 0;
      applyClip();
      prog.v = 0;
      landedAt = 0;
      flow.v = 0;
      flow.t = 0;
      target = 0;
      buildBlobs();
      buildCounter();
      measureCount();
      parkPage();
      paint();
      startedAt = performance.now();
      running = true;
    }

    // --- 7. Event listeners ---
    function handleReplay() {
      play();
    }

    function handleResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        measure();
        measureCount();
        // Only a loader that is still waiting is rebuilt for the new size; an opening circle keeps its course.
        if (running) {
          buildBlobs();
          paint();
        }
      }, 150);
    }

    function handleVisibility() {
      if (document.hidden) gsap.globalTimeline.pause();
      else gsap.globalTimeline.resume();
    }

    if (replayBtn) replayBtn.addEventListener('click', handleReplay);
    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', handleVisibility);

    // --- 8. Initial DOM state ---
    blobFilter.id = 'gp-blobs-' + id;
    blobGroup.setAttribute('filter', 'url(#gp-blobs-' + id + ')');
    measure();
    gsap.ticker.add(tick);
    if (document.fonts) document.fonts.ready.then(() => { if (running) measureCount(); });

    // --- 9. Reduced motion ---
    // Reduced motion keeps the counter and the mark, and the cover simply fades once the page is ready.
    const mm = gsap.matchMedia();
    mm.add({ motion: '(prefers-reduced-motion: no-preference)', reduce: '(prefers-reduced-motion: reduce)' }, (ctx) => {
      reduced = !!ctx.conditions.reduce;
    });
    // A preloader runs as the page loads: the load is its input (an entrance system, like a Kit cover).
    play();

    // --- 10. Public API ---
    function demo() {
      play();
      return null;
    }

    function kill() {
      running = false;
      gsap.ticker.remove(tick);
      if (exitTl) exitTl.kill();
      if (follow) follow.kill();
      gsap.killTweensOf([goo, clip]);
      page.style.removeProperty('--gp-r');
      clearTimeout(resizeTimer);
      if (replayBtn) replayBtn.removeEventListener('click', handleReplay);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      mm.revert();
    }

    return { play, demo, kill };
  }

  function waitForDeps(cb, attempts) {
    attempts = attempts || 0;
    if (typeof gsap !== 'undefined' && typeof CustomEase !== 'undefined') { cb(); return; }
    if (attempts < 100) setTimeout(() => waitForDeps(cb, attempts + 1), 50);
    else console.error('[Annnimate] gsap or CustomEase failed to load');
  }

  waitForDeps(() => {
    gsap.registerPlugin(CustomEase);
    CustomEase.create('annnimate', 'M0,0 C0.3,0.9 0.1,1 1,1');
    CustomEase.create('annnimateInOut', 'M0,0 C0.7,0 0.16,1 1,1');
    const instances = [];
    document.querySelectorAll('[data-anm-gooey-preloader]').forEach((el) => {
      const api = initGooeyPreloader(el);
      if (api) instances.push(api);
    });
    window.Anm = window.Anm || {};
    window.Anm.GooeyPreloader = {
      play: () => instances.forEach((i) => i.play()),
      demo: () => (instances[0] ? instances[0].demo() : null),
      kill: () => instances.forEach((i) => i.kill()),
    };
  });
})();
