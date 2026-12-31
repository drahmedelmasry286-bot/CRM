// The simple Arabic version: while Arabic is on, every English text on the screen that has an Arabic
// version in arDict is shown in Arabic (also text that appears later). Typed values are never changed.
import { tr } from './arDict';

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE']);
const ATTRS = ['placeholder', 'title', 'aria-label'];
let obs: MutationObserver | null = null;

function fixText(n: Text) {
  const p = n.parentElement; if (!p || SKIP.has(p.tagName) || p.closest('[data-noar],[contenteditable="true"]')) return;
  const v = n.nodeValue || ''; const x = tr(v); if (!x) return;
  const lead = v.match(/^\s*/)![0], tail = v.match(/\s*$/)![0]; const nv = lead + x + tail;
  if (nv !== v) n.nodeValue = nv;
}
function fixEl(el: Element) {
  for (const a of ATTRS) { const v = el.getAttribute(a); if (v) { const x = tr(v); if (x && x !== v) el.setAttribute(a, x); } }
  if (el.tagName === 'OPTION') { const t = el.textContent || ''; const x = tr(t); if (x && x !== t) el.textContent = x; }
}
function walk(root: Node) {
  if (root.nodeType === 3) return fixText(root as Text);
  if (root.nodeType !== 1) return;
  const el = root as Element; if (SKIP.has(el.tagName) && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return;
  fixEl(el);
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let c: Node | null; while ((c = w.nextNode())) { if (c.nodeType === 3) fixText(c as Text); else fixEl(c as Element); }
}
export function arabicOn(on: boolean) {
  if (obs) { obs.disconnect(); obs = null; }
  if (!on) return;
  walk(document.body);
  obs = new MutationObserver(ms => { for (const m of ms) {
    if (m.type === 'characterData') fixText(m.target as Text);
    else if (m.type === 'attributes') fixEl(m.target as Element);
    else m.addedNodes.forEach(walk);
  } });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
