// PROTOTYPE picker: markup, classes and behaviour follow the prototype skill's PICKER.md.
// Number keys 1–N and ←/→ switch variants, R replays, selection persists as ?v=N.

export function mountPicker(names: readonly string[], onMount: (index: number) => void): void {
  const picker = document.createElement('nav');
  picker.className = 'proto-picker';
  picker.setAttribute('aria-label', 'Prototype variants');
  picker.innerHTML = `
    <span class="proto-picker-highlight" aria-hidden="true"></span>
    ${names.map((n) => `<button class="proto-picker-item">${n}</button>`).join('')}
    <span class="proto-picker-divider" aria-hidden="true"></span>
    <button class="proto-picker-item proto-picker-replay" aria-label="Replay animation (R)">↻</button>`;
  document.body.append(picker);

  const highlight = picker.querySelector<HTMLElement>('.proto-picker-highlight')!;
  const items = [...picker.querySelectorAll<HTMLButtonElement>('.proto-picker-item:not(.proto-picker-replay)')];
  const replay = picker.querySelector<HTMLButtonElement>('.proto-picker-replay')!;
  let current = 0;

  function moveHighlight(): void {
    const el = items[current]!;
    highlight.style.width = `${el.offsetWidth}px`;
    highlight.style.transform = `translateX(${el.offsetLeft}px)`;
  }

  function mount(i: number): void {
    // Render next frame so the re-mount (and its replayed move) starts fresh.
    requestAnimationFrame(() => onMount(i));
  }

  function setActive(i: number): void {
    if (i < 0 || i >= names.length) return;
    current = i;
    items.forEach((el, j) => {
      el.toggleAttribute('data-active', j === i);
      if (j === i) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
    });
    moveHighlight();
    const url = new URL(location.href);
    url.searchParams.set('v', String(i + 1));
    history.replaceState(null, '', url);
    mount(i);
  }

  items.forEach((el, i) => el.addEventListener('click', () => setActive(i)));
  replay.addEventListener('click', () => mount(current));
  window.addEventListener('resize', moveHighlight);

  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const num = parseInt(e.key, 10);
    if (num >= 1 && num <= names.length) setActive(num - 1);
    else if (e.key === 'ArrowRight') setActive((current + 1) % names.length);
    else if (e.key === 'ArrowLeft') setActive((current - 1 + names.length) % names.length);
    else if (e.key === 'r' || e.key === 'R') mount(current);
  });

  const requested = parseInt(new URLSearchParams(location.search).get('v') ?? '', 10);
  setActive(requested >= 1 && requested <= names.length ? requested - 1 : 0);
  // Enable the slide only after first paint, so load doesn't animate.
  requestAnimationFrame(() => requestAnimationFrame(() => picker.setAttribute('data-ready', '')));
}
