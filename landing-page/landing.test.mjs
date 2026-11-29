import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInContext } from 'node:vm';

const directory = import.meta.dirname;
const carregar = createRequire(path.resolve(directory, '../apps/painel/package.json'));
const { JSDOM } = carregar('jsdom');

const html = readFileSync(path.join(directory, 'index.html'), 'utf8');
const script = readFileSync(path.join(directory, 'app.js'), 'utf8');
const config = readFileSync(path.join(directory, 'config.js'), 'utf8');
const form = 'https://forms.gle/Z1pC9aYkNcNgnxcu6';

function abrir(url) {
  const dom = new JSDOM(html, { url: 'https://example.test/', runScripts: 'outside-only' });
  const { window } = dom;
  runInContext(config, dom.getInternalVMContext());
  if (url !== undefined) window.PRODUDOC_CONFIG = { googleFormsUrl: url };
  window.matchMedia = () => ({ matches: true });
  window.HTMLElement.prototype.scrollIntoView = function () {};
  const dialog = window.document.querySelector('dialog');
  dialog.showModal = function () {
    this.open = true;
  };
  dialog.close = function () {
    this.open = false;
  };
  runInContext(script, dom.getInternalVMContext());
  return dom;
}

test('todos os CTAs levam ao Forms, inclusive sem JavaScript', () => {
  const original = new JSDOM(html);
  const dom = abrir();
  for (const document of [original.window.document, dom.window.document]) {
    const links = [...document.querySelectorAll('.interest-link')];
    assert.equal(links.length, 5);
    for (const link of links) {
      assert.equal(link.href, form);
      assert.equal(link.hasAttribute('aria-haspopup'), false);
    }
  }
  original.window.close();
  dom.window.close();
});

test('a demonstração alterna conversa, ficha e próximo passo', () => {
  const dom = abrir();
  const doc = dom.window.document;
  const etapas = doc.querySelectorAll('.demo-step');
  const painel = doc.querySelector('#demo-panel');
  assert.match(painel.textContent, /Uma pergunta por vez/);
  etapas[1].click();
  assert.match(painel.textContent, /Família de João/);
  etapas[2].click();
  assert.match(painel.textContent, /O cuidado continua com gente/);
  assert.equal(doc.querySelectorAll('.demo-step[aria-pressed="true"]').length, 1);
  dom.window.close();
});

test('destino ausente ou inválido usa aviso de prévia, sem navegar ou coletar dados', () => {
  for (const url of ['', 'https://example.invalid/forms', 'javascript:alert(1)']) {
    const dom = abrir(url);
    const doc = dom.window.document;
    const dialog = doc.querySelector('dialog');
    doc.querySelector('.interest-link').click();
    assert.equal(dialog.open, true);
    doc.querySelector('#explore-demo').click();
    assert.equal(dialog.open, false);
    assert.equal(doc.querySelectorAll('form').length, 0);
    dom.window.close();
  }
});

test('assets e âncoras são locais e o menu móvel fecha ao navegar', () => {
  const dom = abrir();
  const doc = dom.window.document;
  for (const el of doc.querySelectorAll('[src],link[href]')) {
    const value = el.getAttribute('src') || el.getAttribute('href');
    assert.equal(existsSync(path.join(directory, value)), true, value);
  }
  for (const el of doc.querySelectorAll('a[href^="#"]')) {
    assert.ok(doc.getElementById(el.hash.slice(1)), el.href);
  }
  const menu = doc.querySelector('.mobile-nav');
  menu.open = true;
  menu.querySelector('a').click();
  assert.equal(menu.open, false);
  dom.window.close();
});
