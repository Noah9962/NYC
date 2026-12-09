// Builds the story's data-driven markup from ../data.js (window.TRIP) before
// the Annnimate components boot, so they find their photos and rows in place.
(function () {
  const T = window.TRIP
  if (!T) return
  const $ = (s) => document.querySelector(s)
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const byId = Object.fromEntries(T.photos.map((p) => [p.id, p]))
  const place = Object.fromEntries(T.places.map((p) => [p.id, p]))
  const pad = (n) => String(n).padStart(2, '0')
  const fmt = (n) => n.toLocaleString('en-US')
  const full = (id) => `../img/${id}.jpg`
  const small = (id) => `../img/s/${id}.jpg`
  const srcset = (p) => {
    const land = p.w > p.h
    return `${small(p.id)} ${land ? 720 : 540}w, ${full(p.id)} ${land ? 1600 : 1200}w`
  }
  const alt = (p) => `${p.caption} (${p.place})`

  // Photos with a set piece of their own stay out of the day grids.
  const SET = {
    dia: ['0736', '0770', '0803', '0842', '0963'],
    stack: ['0813', '0814', '0815', '0933', '0821', '0936'],
    curtain: ['0741', '0746', '0757', '0937', '0868', '0870', '0965', '0969'],
    scale: ['0960', '0963', '0967', '0971', '0972', '0973'],
    fly: ['0736', '0750', '0757', '0773', '0778', '0803', '0814', '0842', '0850', '0868', '0927', '0969'],
  }
  const exclude = new Set([...SET.stack, ...SET.curtain, ...SET.scale])

  const DAYS = [
    { short: 'Arrival', blurb: 'Flew in to JFK, took the AirTrain, and ended the first night on the <b>Long Island City waterfront</b>.' },
    { short: 'Split up', blurb: 'Split up at dawn for bagels and the High Line, then regrouped for <b>cats, Times Square and Central Park</b>.' },
    { short: 'Thanksgiving', blurb: 'French toast, the Cloisters, tacos for Thanksgiving and a <b>very rainy</b> World Trade Center.' },
    { short: 'Queens', blurb: 'The 7 train to the Unisphere, then Downtown, and <b>the wrong train into Brooklyn</b>.' },
    { short: 'The water', blurb: 'Pancakes, one last walk <b>along the East River</b>, and the AirTrain home.' },
  ]

  // ---- split-flap board
  const board = [
    ['JFK', 'Arrivals', '12:02'],
    ['Apollo Bagels', 'Wednesday', '08:34'],
    ['Little Island', 'Wednesday', '09:42'],
    ['Kokoro Cafe', 'Wednesday', '13:07'],
    ['Fort Tryon', 'Thanksgiving', '10:04'],
    ['Grand Central', 'Thanksgiving', '18:15'],
    ['Unisphere', 'Friday', '10:25'],
    ['Elevated Acre', 'Friday', '15:54'],
    ['Hunters Point', 'Saturday', '14:15'],
    ['JFK', 'Departures', '19:40'],
  ]
  $('#board-sets').innerHTML = board.map((l) => `<div data-anm-sfb-set data-lines="${esc(l.join('|'))}"></div>`).join('')

  // ---- diagonal gallery: one photo per day
  $('#dia-photos').innerHTML = T.days.map((d, i) => {
    const p = byId[SET.dia[i]]
    const date = new Date(d.date + 'T12:00:00')
    const title = `${d.label}, Nov ${date.getDate()}`
    return `<figure class="dia_photo" data-anm-dia-photo data-title="${esc(title)}" data-text="${esc(DAYS[i].blurb)}">
      <img class="dia_img" src="${full(p.id)}" alt="${esc(alt(p))}" decoding="async">
    </figure>`
  }).join('')

  // ---- chapters
  const figure = (p, cls) => `<figure class="ph ${cls}" data-ph>
      <div class="ph_clip"><div class="ph_in"><div class="ph_ct"><img src="${small(p.id)}" srcset="${srcset(p)}" sizes="(max-width: 767px) 92vw, ${p.w > p.h ? '60vw' : '32vw'}" width="${p.w}" height="${p.h}" alt="${esc(alt(p))}" loading="lazy" decoding="async"></div></div></div>
      <figcaption><span class="ph_time">${p.time}</span><span class="ph_cap">${esc(p.caption)}</span><span class="ph_place">${esc(p.place)}</span></figcaption>
    </figure>`

  function rows(photos) {
    // Pair portraits side by side; landscapes take a row of their own, alternating sides.
    const out = []
    let side = 0
    for (let i = 0; i < photos.length; i++) {
      const p = photos[i]
      const q = photos[i + 1]
      if (p.w > p.h) {
        out.push(`<div class="row row--wide row--${side++ % 2 ? 'r' : 'l'}">${figure(p, 'ph--wide')}</div>`)
      } else if (q && q.w <= q.h) {
        out.push(`<div class="row row--pair row--${side++ % 2 ? 'r' : 'l'}">${figure(p, 'ph--a')}${figure(q, 'ph--b')}</div>`)
        i++
      } else {
        out.push(`<div class="row row--solo row--${side++ % 2 ? 'r' : 'l'}">${figure(p, 'ph--solo')}</div>`)
      }
    }
    return out.join('')
  }

  const notes = (d) => d.entries.map((e) => {
    const who = e.who && e.who.length < 3 ? `<span class="note_who">${esc(e.who.join(' & '))}</span>` : ''
    const items = e.items ? `<span class="note_items">${esc(e.items.join(' · '))}</span>` : ''
    return `<li class="note note--${e.type || 'x'}"><span class="note_text">${esc(e.text)}</span>${who}${items}</li>`
  }).join('')

  const divider = (n, label) => `<div class="eldv_stage seam"><div class="eldv_container">
      <div class="eldv_block"><span class="eldv_label"><span class="eldv_idx">${n}</span> ${esc(label)}</span></div>
      <div class="eldv_divider" data-anm-elastic-divider data-anm-color="#141413" data-anm-weight="1" data-anm-frequency="2.6" data-anm-damping="0.72" data-anm-sensitivity="1" data-anm-max-amplitude="38">
        <svg class="eldv_svg" data-anm-elastic-divider-svg aria-hidden="true" focusable="false"><path class="eldv_path" data-anm-elastic-divider-path fill="none" stroke-linecap="round"></path></svg>
      </div></div></div>`

  // Per-word blur re-rasterises on every scroll frame: fine on a Mac, too costly on a phone.
  const touchy = matchMedia('(pointer: coarse), (max-width: 767px)').matches
  const wedStops = () => {
    const seen = new Set()
    return T.routes['2026-11-25'].filter((id) => id !== 'home' && !seen.has(id) && seen.add(id)).map((id) => place[id].name)
  }

  const setPiece = {
    // Wednesday: every stop on a turning wheel
    after1: () => `<section class="rw_page wheel" aria-label="Wednesday's stops">
      <div class="rw_track" data-anm-rw-track><div class="rw_stage">
        <p class="wheel_label"><span>32,454 steps</span><span>Wednesday, in order</span></p>
        <div class="rw_wheel" data-anm-rotating-words data-anm-scrub="true" data-anm-spin="2.4" data-anm-settle="0.15" data-anm-step="18" data-anm-hold="0" data-anm-snap="false" data-anm-snap-delay="0.1" data-anm-start="top 75%" data-anm-once="false" data-anm-nav="true" data-anm-blur="${touchy ? 0 : 6}">
          <ul class="rw_list" data-anm-rw-list>${wedStops().map((n) => `<li class="rw_item">${esc(n)}</li>`).join('')}</ul>
        </div>
      </div></div></section>`,
    // Thursday: an echoing headline opens the chapter
    before2: () => `<div class="eh_page echo"><div class="eh_track" data-anm-echo-headline data-anm-copies="8" data-anm-depth="1" data-anm-rotate-x="20" data-anm-rotate-y="20" data-anm-rotate-z="0" data-anm-fade="opacity" data-anm-trigger="scrub" data-anm-scrub="0.5" data-anm-hold="0.2" data-anm-once="false">
      <div class="eh_stage"><div class="eh_slab"><h2 class="eh_word" data-anm-eh-word>Thanksgiving</h2></div></div></div></div>`,
    // Thursday evening in the rain, stacked
    after2: () => `<section class="stk_section rain" data-anm-stacking-cards aria-label="Thursday evening, in the rain">
      <div class="stk_stage"><p class="rain_label"><span>Thursday, 5:43 pm</span><span>Downtown in the rain, then Grand Central</span></p><div class="stk_view"><ol class="stk_frame">
      ${SET.stack.map((id, i) => { const p = byId[id]; return `<li class="stk_card" data-anm-stk-card><div class="stk_clip" data-anm-stk-clip><figure class="stk_fig" data-anm-stk-fig>
        <img class="stk_img" src="${full(id)}" alt="${esc(alt(p))}" decoding="async">
        <figcaption class="stk_label" data-anm-stk-label><span class="stk_label_text">${esc(p.caption)}</span></figcaption>
        <span class="stk_card_index" aria-hidden="true">${pad(i + 1)}</span></figure></div></li>` }).join('')}
      </ol><nav class="stk_index" data-anm-stk-index aria-label="Photo index"></nav></div></div></section>`,
    // Between Friday and Saturday: the wide shots, curtain by curtain
    after3: () => `<section class="wide" aria-label="Wide angle">
      <div class="cs_wrap" data-anm-curtain-slider data-anm-duration="1.1" data-anm-ease="annnimate" data-anm-columns="12" data-anm-auto="5" data-anm-drag="true" data-anm-stagger="0.0125">
        <div class="cs_slides" data-anm-cs-slides hidden>
        ${SET.curtain.map((id) => { const p = byId[id]; const d = T.days.find((x) => x.date === p.date); return `<div data-anm-cs-slide data-title="${esc(p.place)}" data-label="${esc(d.label + ' · ' + p.caption)}"><img src="${full(id)}" alt="${esc(alt(p))}" /></div>` }).join('')}
        </div><div class="cs_stage" data-anm-cs-stage></div></div></section>`,
    // Saturday: the walk along the water, as a sliding row
    after4: () => `<section class="walk" aria-label="Saturday along the water">
      <div class="walk_head"><p class="eyebrow"><span>Sat</span> Hunters Point South</p><h3 class="walk_title">A walk on the water.<br><span>Drag, throw or scroll.</span></h3></div>
      <div class="scs_wrap" data-anm-scale-slider role="group" aria-label="Saturday photos" aria-roledescription="carousel">
        <div class="scs_scene" data-anm-scale-slider-scene>
        ${SET.scale.map((id) => `<div class="scs_card" data-anm-scale-slider-card><img class="scs_img" src="${small(id)}" srcset="${srcset(byId[id])}" sizes="60vw" alt="${esc(alt(byId[id]))}" draggable="false"></div>`).join('')}
        </div>
        <div class="scs_pill" role="group" aria-label="Slide controls">
          <button class="scs_arrow" data-anm-scale-slider-prev type="button" aria-label="Previous"><svg class="scs_arrow_icon" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10 3L5 8L10 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>
          <button class="scs_arrow" data-anm-scale-slider-next type="button" aria-label="Next"><svg class="scs_arrow_icon" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 3L11 8L6 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>
        </div>
      </div></section>`,
  }

  $('#chapters').innerHTML = T.days.map((d, i) => {
    const date = new Date(d.date + 'T12:00:00')
    const photos = T.photos.filter((p) => p.date === d.date && !exclude.has(p.id)).sort((a, b) => a.time.localeCompare(b.time))
    return `${divider(pad(i + 1), d.label)}
    ${setPiece['before' + i] ? setPiece['before' + i]() : ''}
    <section class="day" id="day-${i + 1}" aria-labelledby="day-${i + 1}-title">
      <header class="day_head">
        <p class="day_num" aria-hidden="true">${pad(i + 1)}</p>
        <div class="day_titles">
          <p class="day_date">${d.label} · November ${date.getDate()}</p>
          <h2 class="day_title" id="day-${i + 1}-title" data-anm-dual-scramble data-anm-trigger="scroll${touchy ? '' : ', hover'}" data-anm-duration="0.9" data-anm-start="top 85%">${esc(d.title)}</h2>
          <p class="day_steps"><b data-count="${d.steps}">${fmt(d.steps)}</b><span>steps</span></p>
        </div>
      </header>
      <div class="day_body">
        <aside class="day_notes"><p class="notes_label">From the notebook</p><ol class="notes">${notes(d)}</ol></aside>
        <div class="day_photos">${rows(photos)}</div>
      </div>
    </section>
    ${setPiece['after' + i] ? setPiece['after' + i]() : ''}`
  }).join('') + divider('06', 'Index')

  // ---- index of places that have photos
  const withPhoto = T.places.map((pl) => ({ pl, p: T.photos.find((p) => p.placeId === pl.id) })).filter((x) => x.p && x.pl.id !== 'home')
  $('#places-count').textContent = `${withPhoto.length} places in pictures`
  $('#places-list').innerHTML = withPhoto.map(({ pl, p }) =>
    `<li class="hi_row"><button class="hi_name" type="button" data-anm-hi-item data-image="${small(p.id)}" data-alt="${esc(alt(p))}">${esc(pl.name)}<span class="hi_sub">${esc(pl.borough || '')}</span></button></li>`).join('')

  // ---- finale: photos flying in
  const sizes = ['portrait_lg', 'portrait_md', 'portrait_sm', 'portrait_lg ifi_card_hide_mobile', 'portrait_md', 'portrait_sm ifi_card_hide_mobile', 'portrait_lg ifi_card_hide_mobile', 'landscape_lg', 'landscape_sm ifi_card_hide_mobile', 'square_lg', 'square_sm ifi_card_hide_mobile', 'square_sm']
  const land = SET.fly.filter((id) => byId[id].w > byId[id].h)
  const port = SET.fly.filter((id) => byId[id].w <= byId[id].h)
  $('#fly-stage').innerHTML = sizes.map((s) => {
    const id = (s.startsWith('landscape') ? land.shift() : port.shift()) || port.shift() || land.shift()
    return `<div class="ifi_card ifi_card_${s}" data-anm-ifi-card><img class="ifi_card_img" src="${small(id)}" alt="${esc(alt(byId[id]))}"></div>`
  }).join('')
})()
