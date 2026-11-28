import { config } from './config.js';
import { createPageServer, runScript } from './api.js';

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
const connect = document.getElementById('connect');
const disconnect = document.getElementById('disconnect');
const configured = Boolean(config.clientId && config.deploymentId && config.scopes.length);
let accessToken = '';
let view;
let expiryTimer;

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

function clearSession(message) {
  clearTimeout(expiryTimer);
  accessToken = '';
  void render();
  status.textContent = message;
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
  disconnect.hidden = !accessToken;
  connect.hidden = Boolean(accessToken);
  connect.disabled = !configured;

  if (!configured) {
    status.textContent = 'Для загрузки данных администратор должен настроить подключение к Google Apps Script.';
    return;
  }
  if (!accessToken) {
    status.textContent = 'Подключи Google один раз и переключай разделы в меню этой вкладки. После перезагрузки или открытия новой вкладки потребуется повторное подключение.';
    return;
  }

  status.textContent = 'Загрузка раздела…';
  try {
    const [fragment, pageModule] = await Promise.all([
      fetch('./pages/' + page.id + '.html', { signal }).then(response => {
        if (!response.ok) throw new Error('HTML раздела недоступен.');
        return response.text();
      }),
      import('./pages/' + page.id + '.js')
    ]);
    if (signal.aborted) return;
    const template = document.createElement('template');
    template.innerHTML = fragment;
    content.replaceChildren(template.content);
    status.textContent = '';
    const server = createPageServer(async (functionName, parameters) => {
      try {
        const result = await runScript({
          deploymentId: config.deploymentId, accessToken, functionName, parameters, signal
        });
        if (!signal.aborted) status.textContent = '';
        return result;
      } catch (error) {
        if (!signal.aborted) {
          if (error.authExpired) {
            clearSession('Подключение Google истекло. Подключись ещё раз.');
          } else {
            status.textContent = error.message;
          }
        }
        throw error;
      }
    }, signal);
    pageModule.mount(server, signal);
  } catch {
    if (!signal.aborted) status.textContent = 'Не удалось открыть раздел. Попробуй обновить страницу.';
  }
}

connect.addEventListener('click', () => {
  const oauth = globalThis.google?.accounts?.oauth2;
  if (!oauth) {
    status.textContent = 'Вход Google пока недоступен. Обнови страницу и повтори попытку.';
    return;
  }
  connect.disabled = true;
  const failed = () => {
    connect.disabled = false;
    status.textContent = 'Не удалось подключить Google. Проверь аккаунт и настройки доступа.';
  };
  try {
    const client = oauth.initTokenClient({
      client_id: config.clientId,
      scope: config.scopes.join(' '),
      include_granted_scopes: false,
      error_callback: failed,
      callback: response => {
        const expiresIn = Number(response.expires_in);
        if (response.error || !response.access_token || expiresIn <= 0 || !Number.isFinite(expiresIn)
            || !oauth.hasGrantedAllScopes(response, ...config.scopes)) {
          failed();
          return;
        }
        accessToken = response.access_token;
        clearTimeout(expiryTimer);
        expiryTimer = setTimeout(() => {
          clearSession('Подключение Google истекло. Подключись ещё раз.');
        }, expiresIn * 1000);
        void render();
      }
    });
    client.requestAccessToken({ prompt: 'select_account' });
  } catch {
    failed();
  }
});

disconnect.addEventListener('click', () => {
  const tokenToRevoke = accessToken;
  clearSession('Сеанс завершён. Подключи Google, чтобы снова открыть данные.');
  if (tokenToRevoke) globalThis.google?.accounts?.oauth2?.revoke(tokenToRevoke);
});

window.addEventListener('popstate', () => { void render(); });
void render();
