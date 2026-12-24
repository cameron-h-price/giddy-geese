/*
 * Placeholder poster — shown when a stream has no poster or it fails to load.
 * Defined as a data URI so no extra file is needed.
 */
const PLACEHOLDER_POSTER = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400" viewBox="0 0 300 400">
    <rect width="300" height="400" fill="#2c2c2c"/>
    <path d="M100 260 L150 180 L200 260 Z" fill="#444"/>
    <circle cx="210" cy="150" r="22" fill="#444"/>
  </svg>`
)}`;

function resolvePoster(stream) {
  return stream.poster?.trim() || PLACEHOLDER_POSTER;
}

function buildStreamCard(stream, platformLookup, socialLookup, ownPage = false) {
  const card = document.createElement('article');
  card.className = 'feature-card';

  // On the stream's own page the <h1> is already the title
  if (!ownPage) {
    const title = document.createElement('h3');
    title.textContent = stream.title;
    card.appendChild(title);
  }

  if (stream.subtitle?.trim()) {
    const sub = document.createElement('p');
    sub.className = 'stream-subtitle';
    sub.textContent = stream.subtitle;
    card.appendChild(sub);
  }

  const meta = document.createElement('p');
  meta.className = 'stream-when';
  const icon = document.createElement('i');
  icon.className = 'fa-regular fa-clock';
  meta.appendChild(icon);
  meta.appendChild(document.createTextNode(` Every ${stream.day} · ${stream.time}`));
  card.appendChild(meta);

  // Concept text box — blank lines in "description" start a new paragraph
  if (stream.description?.trim()) {
    const box = document.createElement('div');
    box.className = 'stream-concept';
    for (const para of stream.description.split(/\n\s*\n/)) {
      const p = document.createElement('p');
      p.textContent = para.trim();
      box.appendChild(p);
    }
    card.appendChild(box);
  }

  if (stream.join) {
    card.appendChild(buildJoinPanel(stream.join, socialLookup, ownPage));
  }

  const platform = platformLookup.get(stream.platform);
  if (platform) {
    card.appendChild(buildPlatformLink(platform));
  }

  const poster = document.createElement('img');
  poster.className = 'card-poster-bottom';
  poster.alt = stream.title;
  poster.src = resolvePoster(stream);
  poster.onerror = () => { poster.src = PLACEHOLDER_POSTER; };
  card.appendChild(poster);

  return card;
}

/*
 * "Want to play?" panel: a button that opens in place (<details>), with a line
 * of text, icon links (ids from data/socials.json) and a list. With alwaysOpen
 * (a stream's own page) it's a plain heading and box that can't be closed.
 */
function buildJoinPanel(join, socialLookup, alwaysOpen = false) {
  const panel = document.createElement(alwaysOpen ? 'div' : 'details');
  panel.className = 'stream-join';

  const heading = document.createElement(alwaysOpen ? 'h2' : 'summary');
  if (alwaysOpen) heading.className = 'stream-join-title';
  heading.textContent = join.button || 'Want to play?';
  panel.appendChild(heading);

  const body = document.createElement('div');
  body.className = 'stream-join-body';

  if (join.text?.trim()) {
    const p = document.createElement('p');
    p.textContent = join.text;
    body.appendChild(p);
  }

  const links = (join.links ?? []).map(id => socialLookup.get(id)).filter(Boolean);
  if (links.length) {
    const row = document.createElement('div');
    row.className = 'stream-join-links';
    for (const s of links) {
      const a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = s.label;
      a.setAttribute('aria-label', s.label);
      const i = document.createElement('i');
      i.className = s.icon;
      a.appendChild(i);
      row.appendChild(a);
    }
    body.appendChild(row);
  }

  if (join.list?.length) {
    if (join.list_title?.trim()) {
      const h = document.createElement('h4');
      h.textContent = join.list_title;
      body.appendChild(h);
    }
    const ul = document.createElement('ul');
    for (const item of join.list) {
      ul.appendChild(buildListItem(item, alwaysOpen));
    }
    body.appendChild(ul);
  }

  panel.appendChild(body);
  return panel;
}

/*
 * A list line is a string, or { text, more_label, more }: then "more" stays
 * hidden behind a small "or…" button that reveals it inline. With showMore
 * (a stream's own page) it's always shown and there's no button.
 */
function buildListItem(item, showMore = false) {
  const li = document.createElement('li');
  if (typeof item === 'string') {
    li.textContent = item;
    return li;
  }
  li.appendChild(document.createTextNode(item.text ?? ''));
  if (item.more?.trim()) {
    const more = document.createElement('span');
    more.className = 'stream-more';
    more.textContent = ` ${(item.more_label || '').replace(/[….]+$/, '')} ${item.more}`.replace(/\s+/g, ' ');
    if (showMore) {
      li.appendChild(more);
      return li;
    }
    more.hidden = true;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stream-more-btn';
    btn.textContent = item.more_label || 'more…';
    btn.setAttribute('aria-expanded', 'false');

    btn.addEventListener('click', () => {
      more.hidden = false;
      btn.remove();
    });
    li.appendChild(document.createTextNode(' '));
    li.appendChild(btn);
    li.appendChild(more);
  }
  return li;
}

function buildPlatformLink(platform) {
  const link = document.createElement('a');
  link.className = 'calendar-btn';
  link.href = platform.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  const i = document.createElement('i');
  i.className = platform.icon;
  link.appendChild(i);
  link.appendChild(document.createTextNode(` ${platform.label}`));
  return link;
}

function showMessage(container, text, isError = false) {
  const p = document.createElement('p');
  p.className = isError ? 'grid-message error' : 'grid-message';
  p.textContent = text;
  container.appendChild(p);
}

async function init() {
  const grid = document.getElementById('stream-grid');
  const platformsEl = document.getElementById('platform-links'); // not on a stream's own page
  const onlyId = grid.dataset.stream; // set on a stream's own page, e.g. hmht.html

  let data;
  try {
    const res = await fetch('data/streams.json');
    if (!res.ok) throw new Error(res.statusText);
    data = await res.json();
  } catch {
    // fetch() is blocked when opening this page directly as a file:// URL —
    // see README.md for the local-server workaround.
    showMessage(
      grid,
      'Could not load stream schedule. Open this page via a local server rather than directly as a file.',
      true,
    );
    return;
  }

  const platforms = data.platforms ?? [];
  for (const platform of platforms) {
    platformsEl?.appendChild(buildPlatformLink(platform));
  }
  const platformLookup = new Map(platforms.map(p => [p.label, p]));

  // Social links for the "want to play?" panels; without them the panels just show no icons
  let socialLookup = new Map();
  try {
    const res = await fetch('data/socials.json');
    if (res.ok) {
      const socials = (await res.json()).socials ?? [];
      socialLookup = new Map(socials.map(s => [s.id, s]));
    }
  } catch { /* leave the map empty */ }

  const streams = (data.streams ?? []).filter(s => !onlyId || s.id === onlyId);
  if (streams.length === 0) {
    showMessage(grid, 'No streams scheduled right now.');
    return;
  }

  for (const stream of streams) {
    grid.appendChild(buildStreamCard(stream, platformLookup, socialLookup, Boolean(onlyId)));
  }
}

init();
