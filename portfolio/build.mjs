import { access, mkdir, readFile, writeFile } from 'node:fs/promises';

const account = 'auulb';
const profile = `https://github.com/${account}`;
const description = '面向实际工作的应用和工具，探索 AI 怎样融入工作流程。';
const output = new URL('../dist/', import.meta.url);
const source = process.env.JOY_REPOSITORIES_FILE;

const [overrides, css, repositories, hasArchive] = await Promise.all([
  readFile(new URL('repositories.json', import.meta.url), 'utf8').then(JSON.parse),
  readFile(new URL('style.css', import.meta.url), 'utf8'),
  source ? readFile(source, 'utf8').then(JSON.parse) : fetchRepositories(),
  access(new URL('archive/index.html', output)).then(() => true, () => false),
]);

if (!Array.isArray(repositories)) {
  throw new Error('Expected an array of GitHub repositories.');
}

const cards = repositories
  .filter((repo) => !repo.private && repo.name.toLowerCase() !== `${account}.github.io`)
  .sort((a, b) => (b.pushed_at ?? '').localeCompare(a.pushed_at ?? '') || a.name.localeCompare(b.name))
  .map((repo) => {
    const override = overrides[repo.name] ?? {};
    const pages = repo.has_pages ? `https://${account}.github.io/${encodeURIComponent(repo.name)}/` : null;
    return {
      title: override.title ?? repo.name,
      description: override.description ?? repo.description,
      language: repo.language,
      demo: Object.hasOwn(override, 'demo') ? webUrl(override.demo) : webUrl(repo.homepage) ?? pages,
      github: webUrl(repo.html_url),
      hidden: override.hidden,
    };
  })
  .filter((repo) => !repo.hidden);

await mkdir(output, { recursive: true });
await writeFile(new URL('index.html', output), `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Joy</title>
  <meta name="description" content="${description}">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#f7f5ef">
  <style>${css}</style>
</head>
<body>
  <div class="shell" id="home" data-view="card">
    <header class="masthead">
      <span class="handle" data-reveal hidden>@${account}</span>
      <nav aria-label="页面导航">
        <button class="index-jump" id="index-jump" type="button" data-reveal hidden>仓库索引 <span aria-hidden="true">↓</span></button>
        <button class="theme-toggle" id="theme-toggle" type="button" aria-label="夜间模式" title="夜间模式" aria-pressed="false" hidden>
          <span class="moon" aria-hidden="true"></span>
        </button>
        <button class="key-toggle" id="key-toggle" type="button" aria-label="名片按钮" aria-expanded="false" aria-controls="card-keys" hidden></button>
      </nav>
    </header>
    <main>
      <section class="hero" aria-labelledby="title">
        <h1 id="title" lang="en" tabindex="-1">Joy</h1>
        <div class="intro">
          <p>${description}</p>
          <a class="profile" href="${profile}" target="_blank" rel="noopener" data-reveal hidden>GitHub <span aria-hidden="true">↗</span></a>
        </div>
        <div class="card-keys" id="card-keys" role="group" aria-label="名片按钮" hidden>
          <button type="button" value="k">k</button>
          <button type="button" value="j">j</button>
          <button type="button" value="w">w</button>
        </div>
      </section>
      <section class="repositories" id="repositories" aria-labelledby="repository-title" data-reveal hidden>
        <div class="section-heading">
          <h2 id="repository-title" tabindex="-1">仓库索引</h2>
          <p>${cards.length} 个公开仓库</p>
        </div>
        ${cards.length ? `<ul class="grid" role="list">${cards.map(renderCard).join('')}</ul>` : ''}
      </section>
    </main>
    ${hasArchive ? '<footer class="footer" data-reveal hidden><a href="./archive/" target="_blank" rel="noopener">旧站归档 <span aria-hidden="true">↗</span></a></footer>' : ''}
  </div>
  <script>
    const home = document.getElementById('home');
    const keyToggle = document.getElementById('key-toggle');
    const cardKeys = document.getElementById('card-keys');
    const directoryContent = home.querySelectorAll('[data-reveal]');
    const unlockKey = 'joy:directory-unlocked';
    const sequence = 'jwj';
    let revealClicks = 0;
    let progress = 0;

    function showKeyButtons(open) {
      cardKeys.hidden = !open;
      keyToggle.setAttribute('aria-expanded', String(open));
      revealClicks = 0;
      progress = 0;
    }

    function showDirectory(open) {
      home.dataset.view = open ? 'directory' : 'card';
      for (const element of directoryContent) element.hidden = !open;
      showKeyButtons(false);
      keyToggle.hidden = open;
    }

    function restoreDirectory() {
      let open = home.dataset.view === 'directory';
      try {
        open ||= localStorage.getItem(unlockKey) === '1';
      } catch {
        // Browser storage can be disabled.
      }
      showDirectory(open);
    }

    keyToggle.addEventListener('click', () => {
      if (!cardKeys.hidden) {
        showKeyButtons(false);
        return;
      }
      revealClicks += 1;
      if (revealClicks === 5) showKeyButtons(true);
    });

    cardKeys.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      progress = button.value === sequence[progress] ? progress + 1 : 0;
      if (progress === sequence.length) {
        showDirectory(true);
        try {
          localStorage.setItem(unlockKey, '1');
        } catch {
          // Unlock still works for the current page.
        }
        document.getElementById('title').focus();
      }
    });

    document.getElementById('index-jump').addEventListener('click', () => {
      document.getElementById('repository-title').focus({ preventScroll: true });
      document.getElementById('repositories').scrollIntoView();
    });

    const root = document.documentElement;
    const themeToggle = document.getElementById('theme-toggle');
    const systemTheme = matchMedia('(prefers-color-scheme: dark)');
    const themeColor = document.querySelector('meta[name="theme-color"]');

    function updateThemeControl() {
      const dark = root.dataset.theme ? root.dataset.theme === 'dark' : systemTheme.matches;
      themeToggle.setAttribute('aria-pressed', String(dark));
      themeColor.content = getComputedStyle(document.body).backgroundColor;
    }

    themeToggle.addEventListener('click', () => {
      root.dataset.theme = themeToggle.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark';
      updateThemeControl();
    });
    systemTheme.addEventListener('change', updateThemeControl);
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        restoreDirectory();
        delete root.dataset.theme;
        updateThemeControl();
      }
    });
    restoreDirectory();
    updateThemeControl();
    themeToggle.hidden = false;
  </script>
</body>
</html>
`);

async function fetchRepositories() {
  const all = [];
  const headers = { Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  for (let page = 1; ; page++) {
    const url = `https://api.github.com/users/${account}/repos?type=owner&per_page=100&page=${page}`;
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`GitHub repository sync returned HTTP ${response.status}.`);
    const repos = await response.json();
    all.push(...repos);
    if (repos.length < 100) return all;
  }
}

function renderCard(repo) {
  const title = escapeHtml(repo.title);
  const language = repo.language ? `<span class="language">${escapeHtml(repo.language)}</span>` : '';
  const summary = repo.description ? `<p>${escapeHtml(repo.description)}</p>` : '';
  return `
          <li class="card">
            <div class="card-heading"><h3>${title}</h3>${language}</div>
            ${summary}
            <div class="card-links">
              ${repo.demo ? `<a class="demo" href="${escapeHtml(repo.demo)}" target="_blank" rel="noopener" aria-label="在线体验 ${title}">在线体验 <span aria-hidden="true">↗</span></a>` : ''}
              ${repo.github ? `<a class="source" href="${escapeHtml(repo.github)}" target="_blank" rel="noopener" aria-label="${title} 的 GitHub 仓库">GitHub <span aria-hidden="true">↗</span></a>` : ''}
            </div>
          </li>`;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function webUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
