import { createPageServer } from './demo-api.js?v=2';

const pages = [
  { id: 'dashboard', label: 'Дашборд', title: 'Финансовый дашборд', icon: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z' },
  { id: 'money', label: 'Деньги', title: 'Деньги', icon: 'M3 6h18v12H3z M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0' },
  { id: 'capital', label: 'Капитал', title: 'Капитал', icon: 'M3 9l9-5 9 5z M6 10v7 M12 10v7 M18 10v7 M3 20h18' },
  { id: 'profit', label: 'Прибыль', title: 'Прибыль', icon: 'M4 18l6-6 4 3 6-8 M15 7h5v5' }
];
const svgNamespace = 'http://www.w3.org/2000/svg';
const nav = document.querySelector('.app-nav');
const heading = document.querySelector('.app-heading');
const content = document.getElementById('content');
const status = document.getElementById('status');
let view;

function activePage() {
  const id = new URL(location.href).searchParams.get('page');
  return pages.find(page => page.id === id) || pages[0];
}

for (const page of pages) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'app-nav-link';
  button.dataset.page = page.id;
  const icon = document.createElementNS(svgNamespace, 'svg');
  icon.setAttribute('class', 'app-icon');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '1.6');
  icon.setAttribute('stroke-linecap', 'round');
  icon.setAttribute('stroke-linejoin', 'round');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svgNamespace, 'path');
  path.setAttribute('d', page.icon);
  icon.append(path);
  button.append(icon, document.createTextNode(page.label));
  button.addEventListener('click', () => {
    if (activePage().id === page.id) return;
    const url = new URL(location.href);
    url.searchParams.set('page', page.id);
    history.pushState(null, '', url);
    void render();
  });
  nav.append(button);
}

async function render() {
  view?.abort();
  view = new AbortController();
  const { signal } = view;
  const page = activePage();
  document.title = page.title;
  heading.textContent = page.title;
  for (const button of nav.querySelectorAll('.app-nav-link')) {
    if (page.id === button.dataset.page) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }

  content.replaceChildren();
  status.textContent = 'Загрузка раздела…';
  try {
    const [fragment, pageModule] = await Promise.all([
      fetch('./pages/' + page.id + '.html?v=demo', { signal }).then(response => {
        if (!response.ok) throw new Error('HTML раздела недоступен.');
        return response.text();
      }),
      import('./pages/' + page.id + '.js?v=demo')
    ]);
    if (signal.aborted) return;
    const template = document.createElement('template');
    template.innerHTML = fragment;
    content.replaceChildren(template.content);
    status.textContent = '';
    pageModule.mount(createPageServer(signal), signal);
  } catch {
    if (!signal.aborted) status.textContent = 'Не удалось открыть раздел. Попробуй обновить страницу.';
  }
}

window.addEventListener('popstate', () => { void render(); });
void render();
