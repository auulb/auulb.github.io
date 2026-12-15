import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';

const dist = new URL('../dist/', import.meta.url);
const archive = new URL('archive/', dist);
const origin = 'https://auulb.github.io';
const prefix = '/archive';
const entries = await readdir(dist, { withFileTypes: true, recursive: true });
const files = new Set(entries.filter((entry) => entry.isFile()).map((entry) =>
  relative(fileURLToPath(dist), join(entry.parentPath, entry.name)).split(sep).join('/')));

if (!files.has('index.html')) throw new Error('The digital garden build is missing its homepage.');

await mkdir(archive);
for (const name of await readdir(dist)) {
  if (name !== 'archive') await rename(fileUrl(name, dist), fileUrl(name, archive));
}

for (const name of files) {
  const file = fileUrl(name, archive);
  const extension = extname(name);
  const cssUrls = (text) => text.replace(/url\(\s*(['"]?)(\/[^)'"\s]*)\1\s*\)/g,
    (_, quote, url) => `url(${quote}${archiveUrl(url)}${quote})`);

  if (extension === '.html') {
    const page = parse(await readFile(file, 'utf8'));
    for (const element of page.querySelectorAll('[href], [src], [srcset], [poster], [style]')) {
      for (const attribute of ['href', 'src', 'poster']) {
        const value = element.getAttribute(attribute);
        if (value) element.setAttribute(attribute, archiveUrl(value));
      }
      const srcset = element.getAttribute('srcset');
      if (srcset) {
        element.setAttribute('srcset', srcset.replace(/(^|,\s*)(\/[^\s,]+)/g,
          (_, separator, url) => separator + archiveUrl(url)));
      }
      const style = element.getAttribute('style');
      if (style) element.setAttribute('style', cssUrls(style));
    }
    for (const style of page.querySelectorAll('style')) style.innerHTML = cssUrls(style.innerHTML);
    for (const script of page.querySelectorAll('script:not([src])')) {
      script.innerHTML = script.innerHTML.replace(/\bfetch\(\s*(['"])(\/(?:graph|searchIndex)\.json(?:\?[^'"]*)?)\1/g,
        (_, quote, url) => `fetch(${quote}${archiveUrl(url)}${quote}`);
    }
    if (name === 'index.html') {
      page.querySelector('body').insertAdjacentHTML('afterbegin',
        '<a href="/" style="position:fixed;right:1rem;bottom:1rem;z-index:1000;padding:.4rem .8rem;border-radius:.375rem;background:var(--background-primary);color:var(--text-normal);border:1px solid var(--background-modifier-border)" lang="zh-CN">返回 Joy 首页</a>');
    }
    await writeFile(file, page.toString());
  } else if (extension === '.css') {
    await writeFile(file, cssUrls(await readFile(file, 'utf8')));
  } else if (name === 'graph.json') {
    const graph = JSON.parse(await readFile(file, 'utf8'));
    graph.nodes = Object.fromEntries(Object.entries(graph.nodes).map(([url, node]) => [archiveUrl(url), {
      ...node,
      url: archiveUrl(node.url),
      neighbors: node.neighbors.map(archiveUrl),
      backLinks: node.backLinks.map(archiveUrl),
    }]));
    await writeFile(file, JSON.stringify(graph));
  } else if (name === 'searchIndex.json') {
    const notes = JSON.parse(await readFile(file, 'utf8'));
    for (const note of notes) note.url = archiveUrl(note.url);
    await writeFile(file, JSON.stringify(notes));
  } else if (extension === '.webmanifest') {
    const manifest = JSON.parse(await readFile(file, 'utf8'));
    for (const icon of manifest.icons ?? []) icon.src = archiveUrl(icon.src);
    for (const key of ['start_url', 'scope']) {
      if (manifest[key]) manifest[key] = archiveUrl(manifest[key]);
    }
    await writeFile(file, JSON.stringify(manifest));
  } else if (extension === '.xml') {
    const xml = await readFile(file, 'utf8');
    await writeFile(file, xml.replace(/https:\/\/auulb\.github\.io[^\s"'<>]*/g, archiveUrl));
  }
}

function fileUrl(name, directory) {
  return new URL(name.split('/').map(encodeURIComponent).join('/'), directory);
}

function archiveUrl(value) {
  const absolute = value === origin || value.startsWith(`${origin}/`);
  const local = absolute ? value.slice(origin.length) || '/' : value;
  if (!local.startsWith('/') || local.startsWith('//')) return value;
  const [pathname] = local.split(/[?#]/, 1);
  let localPath;
  try {
    localPath = decodeURIComponent(pathname.slice(1));
  } catch {
    return value;
  }
  const directory = localPath.replace(/\/$/, '');
  const index = directory ? `${directory}/index.html` : 'index.html';
  if (!files.has(localPath) && !files.has(index) && !files.has(`${localPath}.html`)) return value;
  return `${absolute ? origin : ''}${prefix}${local}`;
}
