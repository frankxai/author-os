// Text limits match the fields in the studio, so nothing an author typed is cut when a book opens.
// A book file may come from somebody else. Keep only the shapes the studio uses, as plain values.
import { MAX_PASSAGE, MODES } from './book.js';
import { PROVIDERS, THEMES, readTheme } from './world.js';
import { LOOKS, SCENES } from './cover.js';
import { DECISIONS, MAX_ANSWER, MAX_IDEA } from './path.js';

const text = (v, max = 4000) => typeof v === 'string' ? v.slice(0, max) : '';
const list = (v, max) => Array.isArray(v) ? v.slice(0, max) : [];
const chapterNumber = v => Number.isInteger(+v) && +v > 0 && +v < 10000 ? +v : 0;

// What the author brought and decided before the first chapter existed.
export function cleanOrigin(raw) {
  if (!raw || typeof raw !== 'object' || !text(raw.idea).trim()) return null;
  const pick = (from, max) => Object.fromEntries(DECISIONS.map(d => [d.key, text(from?.[d.key], max)]).filter(([, v]) => v.trim()));
  return { idea: text(raw.idea, MAX_IDEA), answers: pick(raw.answers, MAX_ANSWER), offered: Object.fromEntries(DECISIONS.map(d => [d.key, list(raw.offered?.[d.key], 5).map(x => text(x, MAX_ANSWER)).filter(Boolean)]).filter(([, v]) => v.length)), drafted: raw.drafted === 'ai' ? 'ai' : 'author', at: text(raw.at, 30) };
}
export function cleanStudio(raw, chapters) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const w = s.world && typeof s.world === 'object' ? s.world : {};
  const out = {
    mode: Object.hasOwn(MODES, s.mode) ? s.mode : 'own',
    titles: list(s.titles, 2000).map(t => text(t, MAX_PASSAGE)), // The title fields have no limit, so only an absurd one is cut.
    hushed: list(s.hushed, 5000).map(t => text(t, 64)).filter(Boolean),
    settled: list(s.settled, 5000).map(t => text(t, 64)).filter(Boolean),
    voice: text(s.voice, 60000),
    proposals: list(s.proposals, 500).filter(p => p && typeof p === 'object' && typeof p.before === 'string' && p.before.trim() && p.before.length <= MAX_PASSAGE && String(p.after ?? '').length <= MAX_PASSAGE && chapterNumber(p.chapter) && +p.chapter <= chapters).map(p => ({
      id: text(p.id, 64) || Math.random().toString(36).slice(2), kind: p.kind === 'edit' ? 'edit' : 'question', chapter: +p.chapter, agent: text(p.agent, 60) || 'editor',
      before: p.before, after: typeof p.after === 'string' ? p.after : '', reason: text(p.reason) || 'No reason given', note: text(p.note), reference: text(p.reference, 200) || `Chapter ${+p.chapter}` })),
    world: {
      author: text(w.author, 120), hook: text(w.hook, 600), opening: text(w.opening, 6000), theme: Object.hasOwn(THEMES, w.theme) ? w.theme : 'night', artAlt: text(w.artAlt, 300),
      form: { provider: Object.hasOwn(PROVIDERS, w.form?.provider) ? w.form.provider : 'kit', url: text(w.form?.url, 500) }, book: { url: text(w.book?.url, 500) }, bonus: { title: text(w.bonus?.title, 120), text: text(w.bonus?.text, 600) }
    }
  };
  const c = s.cover && typeof s.cover === 'object' ? s.cover : {};
  out.cover = { look: Object.hasOwn(LOOKS, c.look) ? c.look : 'night', scene: Object.hasOwn(SCENES, c.scene) ? c.scene : 'ridge', ownArt: c.ownArt === true, note: c.note !== false, title: text(c.title, MAX_PASSAGE) };
  const skip = [...new Set(list(s.skip, 2000).filter(n => chapterNumber(n) && +n <= chapters).map(Number))]; if (skip.length && skip.length < chapters) out.skip = skip;
  const origin = cleanOrigin(s.origin); if (origin) out.origin = origin;
  if (chapterNumber(w.through)) out.world.through = Math.min(+w.through, chapters);
  if (typeof w.art === 'string' && w.art.length < 8e6 && /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(w.art)) out.world.art = w.art;
  if (w.custom) try { out.world.custom = readTheme(w.custom); } catch { /* An unreadable look falls back to the built-in one. */ }
  if (Array.isArray(s.cast)) out.cast = s.cast.slice(0, 5000).filter(e => e && text(e.name).trim()).map(e => ({
    name: text(e.name, 80).trim(), kind: e.kind === 'place' ? 'place' : 'person', aliases: list(e.aliases, 100).map(a => text(a, 80).trim()).filter(Boolean),
    traits: Object.fromEntries(['eyes', 'hair', 'beard'].filter(k => text(e.traits?.[k], 30)).map(k => [k, text(e.traits[k], 30)])),
    note: text(e.note), line: text(e.line, 200), facts: list(e.facts, 5000).filter(f => f && text(f.text).trim()).map(f => ({ chapter: chapterNumber(f.chapter) || 1, text: text(f.text) })),
    ...(e.narrator === true ? { narrator: true } : {}), ...(e.shown === false ? { shown: false } : {}), ...(chapterNumber(e.gone?.chapter) ? { gone: { chapter: Math.min(+e.gone.chapter, chapters) } } : {}) }));
  return out;
}
