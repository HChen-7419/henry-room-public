import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { parse, generate } from 'css-tree';
import { transformSync } from 'esbuild';
import { PUBLIC_STYLE_GROUPS } from '../src/styles/routes.mjs';

// global.css remains the authoritative stylesheet and the unchanged admin entry.
// Remove only selectors that REQUIRE an admin-owned class/ID. Shared controls,
// public comment forms, reading pages and unknown selectors stay in source order.
const adminPrefixes = [
  'admin-', 'editor-', 'settings-', 'e-', 'md-', 'rich-editor',
  'preview-', 'drawer-', 'list-', 'row-', 'status-pill', 'save-state',
  'friend-admin-', 'friend-editor-', 'friend-deploy-', 'friend-application-',
  'comment-admin-', 'comment-mail-', 'subscriber-', 'newsletter-job-',
  'mail-', 'email-', 'publication-', 'post-list-', 'post-table-',
  'publish-newsletter', 'ui-select', 'his-', 'deploy-',
];
const adminClasses = new Set([
  'drawer', 'md-editor', 'md-preview', 'md-toolbar', 'edit-actions', 'save-msg',
  'post-rows', 'post-row', 'rowflash', 'back-btn', 'mode-switch',
]);
const adminIds = new Set(['app', 'login', 'login-form', 'login-pass', 'view-list', 'view-editor']);

export function isAdminSelector(selector) {
  // Do not inspect inside :not(), :is() or :has(): an optional/negative admin
  // class is not proof that the selector is exclusive to the admin page.
  return selector.children.toArray().some(node =>
    (node.type === 'ClassSelector' &&
      (adminClasses.has(node.name) || adminPrefixes.some(prefix => node.name.startsWith(prefix)))) ||
    (node.type === 'IdSelector' && adminIds.has(node.name)));
}

export function compilePublicStyles(source) {
  const root = postcss.parse(source);
  let removed = 0, narrowed = 0;
  root.walkRules(rule => {
    if (rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) return;
    let selectors;
    try { selectors = parse(rule.selector, { context: 'selectorList' }).children.toArray(); }
    catch { return; } // An unknown selector is kept, never guessed away.
    const publicSelectors = selectors.filter(selector => !isAdminSelector(selector));
    if (publicSelectors.length === selectors.length) return;
    removed += selectors.length - publicSelectors.length;
    if (!publicSelectors.length) rule.remove();
    else {
      rule.selector = publicSelectors.map(selector => generate(selector)).join(', ');
      narrowed++;
    }
  });
  root.walkAtRules(rule => {
    if (rule.nodes && rule.nodes.every(node => node.type === 'comment')) rule.remove();
  });
  return { css: root.toString(), removed, narrowed };
}

const pagePrefixes = {
  article: ['post-', 'toc-'],
  friends: ['friends-', 'friend-'],
};

export function selectorStyleGroup(selector) {
  const groups = new Set();
  for (const node of selector.children.toArray()) {
    if (node.type !== 'ClassSelector') continue;
    for (const group of PUBLIC_STYLE_GROUPS) {
      if (pagePrefixes[group].some(prefix => node.name.startsWith(prefix))) groups.add(group);
    }
  }
  // Negative/optional nested classes and uncertain cross-page selectors stay
  // shared. Only a direct, required page-owned class can move to a page file.
  return groups.size === 1 ? [...groups][0] : 'common';
}

export function splitPublicStyles(source) {
  const root = postcss.parse(source);
  function copy(node, group) {
    if (node.type === 'rule') {
      let selectors;
      try { selectors = parse(node.selector, { context: 'selectorList' }).children.toArray(); }
      catch { return group === 'common' ? node.clone() : null; }
      const selected = selectors.filter(selector => selectorStyleGroup(selector) === group);
      return selected.length ? node.clone({ selector: selected.map(selector => generate(selector)).join(', ') }) : null;
    }
    if (node.type === 'atrule') {
      // Definitions stay shared so named animations/fonts/properties retain
      // their original values and remain available before any page file loads.
      if (!node.nodes || /keyframes$/i.test(node.name) || !node.nodes.some(child => ['rule', 'atrule'].includes(child.type))) {
        return group === 'common' ? node.clone() : null;
      }
      const result = node.clone({ nodes: [] });
      for (const child of node.nodes) {
        const selected = copy(child, group);
        if (selected) result.append(selected);
      }
      return result.nodes.some(child => child.type !== 'comment') ? result : null;
    }
    return group === 'common' ? node.clone() : null;
  }
  return Object.fromEntries(['common', ...PUBLIC_STYLE_GROUPS].map(group => {
    const result = postcss.root();
    for (const node of root.nodes) {
      const selected = copy(node, group);
      if (selected) result.append(selected);
    }
    return [group, result.toString()];
  }));
}

function compactStyles(css) {
  return transformSync(css, {
    loader: 'css', charset: 'utf8', legalComments: 'none',
    minifyWhitespace: true, minifySyntax: false, minifyIdentifiers: false,
  }).code;
}

const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = path.join(rootDirectory, 'src/styles/global.css');
const componentPaths = ['search.css'].map(name => path.join(rootDirectory, 'src/styles', name));
const designPath = path.join(rootDirectory, 'src/styles/design-system.css');
const sourcePaths = [sourcePath, ...componentPaths, designPath];
const outputPath = path.join(rootDirectory, 'src/styles/generated/public.css');

export async function writePublicStyles() {
  const source = await readFile(sourcePath, 'utf8');
  const result = compilePublicStyles(source);
  // Keep small shared component styles in the cacheable common file rather
  // than duplicating them as inline CSS in every rendered HTML document.
  const componentStyles = await Promise.all(componentPaths.map(filename => readFile(filename, 'utf8')));
  const groups = splitPublicStyles([result.css, ...componentStyles].join('\n'));
  // The design system follows the same route ownership as the legacy source.
  // Keep its common rules last, and send page refinements only to that page.
  const designGroups = splitPublicStyles(await readFile(designPath, 'utf8'));
  await mkdir(path.dirname(outputPath), { recursive: true });
  const sizes = {};
  for (const [group, css] of Object.entries(groups)) {
    const filename = group === 'common' ? outputPath : path.join(path.dirname(outputPath), group + '.css');
    const pageDesign = group === 'common' ? '' : designGroups[group];
    const output = '/* Generated from public style sources; do not edit. */\n' + compactStyles(css + '\n' + pageDesign);
    const previous = await readFile(filename, 'utf8').catch(() => '');
    if (previous !== output) await writeFile(filename, output);
    sizes[group] = Buffer.byteLength(output);
  }
  const designFilename = path.join(path.dirname(outputPath), 'design.css');
  const designOutput = '/* Generated from design-system.css; do not edit. */\n' + compactStyles(designGroups.common);
  if (await readFile(designFilename, 'utf8').catch(() => '') !== designOutput) await writeFile(designFilename, designOutput);
  sizes.design = Buffer.byteLength(designOutput);
  return { ...result, beforeBytes: Buffer.byteLength(source), groupBytes: sizes };
}

export default function publicStyles() {
  return {
    name: 'henry-public-styles',
    hooks: {
      'astro:config:setup': async () => { await writePublicStyles(); },
      'astro:server:setup': ({ server }) => {
        server.watcher.add(sourcePaths);
        const regenerate = async file => {
          if (!sourcePaths.includes(path.resolve(file))) return;
          try { await writePublicStyles(); }
          catch (error) { server.config.logger.error('Public stylesheet generation failed: ' + error.message); }
        };
        server.watcher.on('change', regenerate);
        server.httpServer?.once('close', () => server.watcher.off('change', regenerate));
      },
    },
  };
}
