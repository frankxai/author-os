#!/usr/bin/env node
/**
 * Arcanea Worldkeeper Kit — Tiered Canon & Entity-Registry Linter
 *
 * Fixes the false-clear bug:
 *  - Reports tiered counts: "<N> claims checked, <M> unchecked"
 *  - Strictly validates Gates, Frequencies, Gods/Guardians, Godbeasts,
 *    Five Elements, Magic Ranks, Seven Wisdoms, Academy Houses, and Malachar
 *    against canon/entity-registry.json (or a buyer's custom --registry).
 *  - Supports --mode creator-owned so Arcanea canon names never bleed into
 *    a buyer's original IP.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REGISTRY_PATH = path.resolve(__dirname, "../canon/entity-registry.json");

const NON_GATE_PREFIXES = new Set([
  "The", "This", "That", "Each", "Every", "Any", "One", "Two", "Three", "Four",
  "Five", "Six", "Seven", "Eight", "Nine", "Ten", "First", "Second", "Third",
  "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Next",
  "Open", "Opened", "Closed", "Locked", "Sealed", "Inner", "Outer", "Northern",
  "Southern", "Eastern", "Western", "Main", "Front", "Back", "Great", "Old",
  "New", "High", "Low", "Stone", "Wooden", "Metal", "City", "Town", "Keep",
  "Castle", "Harbor", "Temple", "Academy", "Another", "Which", "Their", "Your",
  "Our", "His", "Her", "Its", "Final", "Last", "True", "Own", "Same", "Single",
  "Primary", "Secondary", "Target", "Starting", "Current", "Active", "Dominant",
  "Recommended", "Previous", "Each", "Either", "Neither",
]);

const NON_PROPER_WORDS = new Set([
  "The", "A", "An", "Of", "In", "On", "At", "To", "For", "From", "By", "With",
  "And", "Or", "But", "Who", "Whom", "Whose", "That", "This", "These", "Those",
  "Is", "Was", "Are", "Were", "Be", "Been", "Being", "Has", "Have", "Had",
  "All", "Each", "Every", "Any", "Some", "No", "Not", "One", "Two", "Three",
]);

export function loadRegistry(registryPath = DEFAULT_REGISTRY_PATH) {
  const raw = fs.readFileSync(registryPath, "utf8");
  return JSON.parse(raw);
}

function parseFrontmatter(text) {
  const normalized = text.replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(normalized);
  if (!m) return { data: {}, body: normalized, rawFrontmatter: "" };
  const data = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line.trim());
    if (kv) {
      data[kv[1]] = kv[2].replace(/^["']|["']$/g, "").trim();
    }
  }
  return { data, body: normalized.slice(m[0].length), rawFrontmatter: m[1] };
}

function splitList(val) {
  return String(val)
    .replace(/\([^)]*\)/g, "")
    .replace(/^\[|\]$/g, "")
    .split(/[,;|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildLookup(registry) {
  const gates = new Map();
  const gods = new Map();
  const godbeasts = new Map();
  const frequencies = new Map();
  const elements = new Map();
  const derivedAspects = new Map();
  const wisdoms = new Map();
  const ranks = new Map();
  const houses = new Map();
  const primordials = new Map();

  for (const p of registry.primordials || []) {
    primordials.set(p.name.toLowerCase(), p);
  }
  for (const el of registry.elements || []) {
    elements.set(el.name.toLowerCase(), el);
    for (const alias of el.aliases || []) {
      elements.set(alias.toLowerCase(), el);
    }
  }
  for (const da of registry.derivedAspects || []) {
    derivedAspects.set(da.name.toLowerCase(), da);
  }
  for (const g of registry.gates || []) {
    gates.set(g.name.toLowerCase(), g);
    gods.set(g.god.toLowerCase(), g);
    godbeasts.set(g.godbeast.toLowerCase(), g);
    frequencies.set(Number(g.frequencyHz), g);
  }
  for (const w of registry.wisdoms || []) {
    wisdoms.set(w.name.toLowerCase(), w);
  }
  for (const r of registry.magicRanks || []) {
    ranks.set(r.rank.toLowerCase(), r);
  }
  for (const h of registry.academyHouses || []) {
    const shortName = h.name.replace(/^House\s+/i, "").toLowerCase();
    houses.set(h.name.toLowerCase(), h);
    houses.set(shortName, h);
  }

  const canonBleedTerms = new Set();
  for (const p of registry.primordials || []) canonBleedTerms.add(p.name);
  for (const g of registry.gates || []) {
    canonBleedTerms.add(g.god);
    canonBleedTerms.add(`${g.name} Gate`);
    canonBleedTerms.add(`Gate of ${g.name}`);
    if (g.godbeast !== "Source") canonBleedTerms.add(g.godbeast);
    if (g.name === "Starweave") canonBleedTerms.add(g.name);
  }
  for (const h of registry.academyHouses || []) canonBleedTerms.add(h.name);
  for (const w of registry.wisdoms || []) canonBleedTerms.add(w.name);
  if (registry.antagonist?.name) canonBleedTerms.add(registry.antagonist.name);
  canonBleedTerms.add("Shadowfen");
  canonBleedTerms.add("Luminor");
  canonBleedTerms.add("Arcanea");
  canonBleedTerms.add("Arcanean");
  canonBleedTerms.add("Eldrian");

  return {
    gates,
    gods,
    godbeasts,
    frequencies,
    elements,
    derivedAspects,
    wisdoms,
    ranks,
    houses,
    primordials,
    antagonist: registry.antagonist || null,
    canonBleedTerms: [...canonBleedTerms],
  };
}

function lineNumberAt(text, index) {
  return text.slice(0, index).split("\n").length;
}

export function lintDraft(text, options = {}) {
  const registryPath = options.registryPath || DEFAULT_REGISTRY_PATH;
  const registry = options.registry || loadRegistry(registryPath);
  const lookup = buildLookup(registry);

  const normalized = String(text || "").replace(/\r\n/g, "\n");
  const { data: fm, body } = parseFrontmatter(normalized);

  const explicitMode = options.mode || fm.mode || fm.worldMode || "arcanea";
  const mode = explicitMode === "creator-owned" ? "creator-owned" : "arcanea";
  const hasCustomRegistry = Boolean(options.customRegistry || (options.registryPath && path.resolve(options.registryPath) !== DEFAULT_REGISTRY_PATH));

  const checked = [];
  const unchecked = [];
  const errors = [];
  const warnings = [];

  const addChecked = (kind, value, line, detail = null) => {
    checked.push({ kind, value, line, detail });
  };
  const addUnchecked = (kind, value, line, reason) => {
    unchecked.push({ kind, value, line, reason });
  };
  const addError = (code, message, line, value = null) => {
    errors.push({ code, message, line, value });
  };
  const addWarning = (code, message, line, value = null) => {
    warnings.push({ code, message, line, value });
  };

  // ── Creator-Owned Mode (without custom registry) ──────────────────────────
  if (mode === "creator-owned" && !hasCustomRegistry) {
    const lines = normalized.split("\n");
    for (let idx = 0; idx < lines.length; idx++) {
      const lineNo = idx + 1;
      const line = lines[idx];
      if (/^(mode|worldMode):\s*creator-owned/i.test(line.trim())) continue;

      for (const term of lookup.canonBleedTerms) {
        const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
        if (re.test(line)) {
          addChecked("canon-bleed-check", term, lineNo, "blocked in creator-owned mode");
          addError(
            "canon-bleed",
            `Arcanea canon term "${term}" detected in creator-owned world mode. Replace with an original proper noun so Arcanea lore does not bleed into your IP.`,
            lineNo,
            term
          );
        }
      }

      // Track worldbuilding declarations as unchecked claims in creator-owned mode
      const kv = /^\s*(?:[-*]\s+)?(gate|guardian|god|goddess|godbeast|element|wisdom|rank|house|faction|character|location|realm|artifact|species|magic|frequency)\s*:\s*(.+)$/i.exec(line);
      if (kv) {
        addUnchecked(kv[1].toLowerCase(), kv[2].trim(), lineNo, "creator-owned mode without custom registry");
      }

      const wikiMatches = line.matchAll(/\[\[([^\]]+)\]\]/g);
      for (const wm of wikiMatches) {
        addUnchecked("wikilink", wm[1].trim(), lineNo, "creator-owned entity reference");
      }
    }

    return {
      ok: errors.length === 0,
      mode,
      checkedCount: checked.length,
      uncheckedCount: unchecked.length,
      errorCount: errors.length,
      warningCount: warnings.length,
      summary: `${checked.length} claims checked, ${unchecked.length} unchecked`,
      checked,
      unchecked,
      errors,
      warnings,
    };
  }

  // ── Arcanea Canon Mode (or Creator-Owned with Custom Registry) ────────────
  const lines = normalized.split("\n");
  let inCodeFence = false;
  const lineContexts = [];
  let kvBlock = { startLine: 1, gates: [], gods: [], godbeasts: [], freqs: [] };

  const flushKvBlock = () => {
    const uniq = (arr) => [...new Map(arr.map((g) => [g.name, g])).values()];
    const bGates = uniq(kvBlock.gates);
    const bGods = uniq(kvBlock.gods);
    const bBeasts = uniq(kvBlock.godbeasts);
    const bFreqs = uniq(kvBlock.freqs);
    const lineNo = kvBlock.startLine;

    if (bGates.length === 1 && bGods.length === 1 && bGates[0].name !== bGods[0].name) {
      addError("kv-gate-god-mismatch", `Key-value mismatch: Gate "${bGates[0].name}" belongs to Guardian ${bGates[0].god}, not ${bGods[0].god}.`, lineNo);
    }
    if (bGates.length === 1 && bBeasts.length === 1 && bGates[0].name !== bBeasts[0].name) {
      addError("kv-gate-godbeast-mismatch", `Key-value mismatch: Gate "${bGates[0].name}" bonds with ${bGates[0].godbeast}, not ${bBeasts[0].godbeast}.`, lineNo);
    }
    if (bGates.length === 1 && bFreqs.length === 1 && bGates[0].name !== bFreqs[0].name) {
      addError("kv-gate-frequency-mismatch", `Key-value mismatch: Gate "${bGates[0].name}" is ${bGates[0].frequencyHz} Hz, not ${bFreqs[0].frequencyHz} Hz.`, lineNo);
    }
    if (bGods.length === 1 && bBeasts.length === 1 && bGods[0].name !== bBeasts[0].name) {
      addError("kv-god-godbeast-mismatch", `Key-value mismatch: Guardian ${bGods[0].god} is bonded to ${bGods[0].godbeast}, not ${bBeasts[0].godbeast}.`, lineNo);
    }
    if (bGods.length === 1 && bFreqs.length === 1 && bGods[0].name !== bFreqs[0].name) {
      addError("kv-god-frequency-mismatch", `Key-value mismatch: Guardian ${bGods[0].god} corresponds to ${bGods[0].frequencyHz} Hz (${bGods[0].name} Gate), not ${bFreqs[0].frequencyHz} Hz.`, lineNo);
    }
    if (bBeasts.length === 1 && bFreqs.length === 1 && bBeasts[0].name !== bFreqs[0].name) {
      addError("kv-godbeast-frequency-mismatch", `Key-value mismatch: Godbeast ${bBeasts[0].godbeast} corresponds to ${bBeasts[0].frequencyHz} Hz (${bBeasts[0].name} Gate), not ${bFreqs[0].frequencyHz} Hz.`, lineNo);
    }

    kvBlock = { startLine: 1, gates: [], gods: [], godbeasts: [], freqs: [] };
  };

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNo = idx + 1;
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith("```")) {
      flushKvBlock();
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    if (!trimmed || trimmed === "---" || /^#{1,6}\s+/.test(trimmed)) {
      flushKvBlock();
      continue;
    }

    const ctx = { lineNo, gates: [], gods: [], godbeasts: [], freqs: [], elements: [] };

    // 1. Key-value claims (frontmatter or structured bullets/fields, including **Bold Label:**)
    const kv = /^\s*(?:[-*]\s+)?(?:\*\*)?([A-Za-z_][A-Za-z0-9_ -]*?)(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.+)$/.exec(rawLine);
    if (kv) {
      const rawKey = kv[1].trim().toLowerCase();
      const keyNorm = rawKey.replace(/\s+/g, "_");
      const rawVal = kv[2].replace(/^\*\*|\*\*$/g, "").trim();
      const isBlockEmpty =
        kvBlock.gates.length === 0 &&
        kvBlock.gods.length === 0 &&
        kvBlock.godbeasts.length === 0 &&
        kvBlock.freqs.length === 0;
      if (isBlockEmpty) kvBlock.startLine = lineNo;

      if (["gate", "gates", "primary_gate", "target_gate", "dominant_gate"].includes(keyNorm)) {
        for (const item of splitList(rawVal)) {
          const clean = item.replace(/\s*\(.*?\)\s*/g, "").replace(/\s+Gate$/i, "").trim();
          const entry = lookup.gates.get(clean.toLowerCase());
          if (entry) {
            addChecked("gate", entry.name, lineNo);
            ctx.gates.push(entry);
            kvBlock.gates.push(entry);
          } else {
            addChecked("gate", item, lineNo);
            addError("unknown-gate", `Unknown Gate "${item}" — not in locked Ten Gates registry.`, lineNo, item);
          }
        }
      } else if (["guardian", "guardians", "guardian_identity", "god", "goddess"].includes(keyNorm)) {
        for (const item of splitList(rawVal)) {
          const clean = item.replace(/\s*\(.*?\)\s*/g, "").trim();
          const entry = lookup.gods.get(clean.toLowerCase());
          if (entry) {
            addChecked("god", entry.god, lineNo);
            ctx.gods.push(entry);
            kvBlock.gods.push(entry);
          } else {
            addChecked("god", item, lineNo);
            addError("unknown-guardian", `Unknown God/Guardian "${item}" — not in locked Arcanean Gods registry.`, lineNo, item);
          }
        }
      } else if (["godbeast", "godbeasts", "bonded_godbeast"].includes(keyNorm)) {
        for (const item of splitList(rawVal)) {
          const clean = item.replace(/\s*\(.*?\)\s*/g, "").trim();
          const entry = lookup.godbeasts.get(clean.toLowerCase());
          if (entry) {
            addChecked("godbeast", entry.godbeast, lineNo);
            ctx.godbeasts.push(entry);
            kvBlock.godbeasts.push(entry);
          } else {
            addChecked("godbeast", item, lineNo);
            addError("unknown-godbeast", `Unknown Godbeast "${item}" — not in locked Godbeasts registry.`, lineNo, item);
          }
        }
      } else if (["frequency", "frequencies"].includes(keyNorm)) {
        for (const item of splitList(rawVal)) {
          const m = /(\d+)/.exec(item);
          if (!m) {
            addUnchecked("frequency", item, lineNo, "non-numeric frequency expression");
            continue;
          }
          const hz = Number(m[1]);
          const entry = lookup.frequencies.get(hz);
          if (entry) {
            addChecked("frequency", `${hz} Hz`, lineNo);
            ctx.freqs.push(entry);
            kvBlock.freqs.push(entry);
          } else {
            addChecked("frequency", `${hz} Hz`, lineNo);
            addError("unknown-frequency", `Invalid Solfeggio frequency "${hz} Hz" — locked Gate frequencies are 174, 285, 396, 417, 528, 639, 741, 852, 963, 1111 Hz.`, lineNo, `${hz} Hz`);
          }
        }
      } else if (["element", "elements"].includes(keyNorm)) {
        for (const item of splitList(rawVal)) {
          const clean = item.replace(/\s*\(.*?\)\s*/g, "").trim();
          const norm = clean.toLowerCase();
          if (lookup.elements.has(norm) || lookup.derivedAspects.has(norm)) {
            addChecked("element", clean, lineNo);
            ctx.elements.push(clean);
          } else {
            addChecked("element", item, lineNo);
            addError("unknown-element", `Unknown Element "${item}" — locked elements are Fire, Water, Earth, Wind (Air), Void/Spirit (plus Light and Shadow aspects).`, lineNo, item);
          }
        }
      } else if (["wisdom", "wisdoms", "embodied_wisdom"].includes(keyNorm)) {
        for (const item of splitList(rawVal)) {
          const clean = item.replace(/\s*\(.*?\)\s*/g, "").trim();
          const entry = lookup.wisdoms.get(clean.toLowerCase());
          if (entry) {
            addChecked("wisdom", entry.name, lineNo);
          } else {
            addChecked("wisdom", item, lineNo);
            addError("unknown-wisdom", `Unknown Wisdom "${item}" — locked Seven Wisdoms are Sophron, Kardia, Valora, Eudaira, Orakis, Poiesis, Enduran.`, lineNo, item);
          }
        }
      } else if (["rank", "magic_rank", "magicrank", "recommended_rank", "protagonist_starting_rank"].includes(keyNorm)) {
        for (const item of splitList(rawVal)) {
          const clean = item.replace(/\s*\(.*?\)\s*/g, "").trim();
          const entry = lookup.ranks.get(clean.toLowerCase());
          if (entry) {
            addChecked("magic-rank", entry.rank, lineNo);
          } else {
            addChecked("magic-rank", item, lineNo);
            addError("unknown-rank", `Unknown Magic Rank "${item}" — locked ranks are Apprentice, Mage, Master, Archmage, Luminor.`, lineNo, item);
          }
        }
      } else if (["house", "houses", "primary_house_contact", "academy_house"].includes(keyNorm)) {
        for (const item of splitList(rawVal)) {
          const clean = item.replace(/\s*\(.*?\)\s*/g, "").trim();
          const entry = lookup.houses.get(clean.toLowerCase());
          if (entry) {
            addChecked("academy-house", entry.name, lineNo);
          } else {
            addChecked("academy-house", item, lineNo);
            addError("unknown-house", `Unknown Academy House "${item}" — locked Houses are Lumina, Nero, Pyros, Aqualis, Terra, Ventus, Synthesis.`, lineNo, item);
          }
        }
      } else if (["species", "race", "entity_type", "entitytype"].includes(keyNorm)) {
        if (/\bluminor\b/i.test(rawVal)) {
          addChecked("rank-vs-species", rawVal, lineNo);
          addError("luminor-not-entity", `"Luminor" is a Magic Rank (9-10 Gates), NOT a species or entity type.`, lineNo, rawVal);
        } else {
          addUnchecked(keyNorm, rawVal, lineNo, "not covered by Tier 1-4 locked registry");
        }
      } else if (["faction", "factions", "character", "characters", "location", "locations", "realm", "realms", "artifact", "artifacts", "npc", "era", "origin", "origin_class"].includes(keyNorm)) {
        for (const item of splitList(rawVal)) {
          addUnchecked(keyNorm, item, lineNo, "custom or staging entity outside Tier 1-4 locked registry");
        }
      }
    }

    // 2. Prose pattern checks (do not double-count structured header keys if same line)
    if (!kv) {
      // Named Gate references: "<Name> Gate" or "Gate of <Name>"
      for (const m of rawLine.matchAll(/\b([A-Z][a-zA-Z]+)\s+Gate\b/g)) {
        const candidate = m[1];
        if (NON_GATE_PREFIXES.has(candidate)) continue;
        const entry = lookup.gates.get(candidate.toLowerCase());
        if (entry) {
          addChecked("gate", entry.name, lineNo);
          ctx.gates.push(entry);
        } else {
          addChecked("gate", candidate, lineNo);
          addError("unknown-gate", `Unknown Gate "${candidate} Gate" — not in locked Ten Gates registry.`, lineNo, candidate);
        }
      }
      for (const m of rawLine.matchAll(/\bGate\s+of\s+([A-Z][a-zA-Z]+)\b/g)) {
        const candidate = m[1];
        if (NON_PROPER_WORDS.has(candidate)) continue;
        const entry = lookup.gates.get(candidate.toLowerCase());
        if (entry) {
          addChecked("gate", entry.name, lineNo);
          ctx.gates.push(entry);
        } else {
          addChecked("gate", candidate, lineNo);
          addError("unknown-gate", `Unknown Gate "Gate of ${candidate}" — not in locked Ten Gates registry.`, lineNo, candidate);
        }
      }

      // Guardian / God / Goddess / Godbeast prose references
      for (const m of rawLine.matchAll(/\b(?:Guardian|God|Goddess)\s+([A-Z][a-zA-Z]+)\b/g)) {
        const candidate = m[1];
        if (NON_PROPER_WORDS.has(candidate)) continue;
        const entry = lookup.gods.get(candidate.toLowerCase());
        if (entry) {
          addChecked("god", entry.god, lineNo);
          ctx.gods.push(entry);
        } else {
          addChecked("god", candidate, lineNo);
          addError("unknown-guardian", `Unknown God/Guardian "${candidate}" — not in locked Arcanean Gods registry.`, lineNo, candidate);
        }
      }
      for (const m of rawLine.matchAll(/\bGodbeast\s+([A-Z][a-zA-Z]+)\b/g)) {
        const candidate = m[1];
        if (NON_PROPER_WORDS.has(candidate)) continue;
        const entry = lookup.godbeasts.get(candidate.toLowerCase());
        if (entry) {
          addChecked("godbeast", entry.godbeast, lineNo);
          ctx.godbeasts.push(entry);
        } else {
          addChecked("godbeast", candidate, lineNo);
          addError("unknown-godbeast", `Unknown Godbeast "${candidate}" — not in locked Godbeasts registry.`, lineNo, candidate);
        }
      }

      // House <Name> prose references
      for (const m of rawLine.matchAll(/\bHouse\s+([A-Z][a-zA-Z]+)\b/g)) {
        const candidate = m[1];
        if (NON_PROPER_WORDS.has(candidate)) continue;
        const entry = lookup.houses.get(candidate.toLowerCase());
        if (entry) {
          addChecked("academy-house", entry.name, lineNo);
        } else {
          addChecked("academy-house", `House ${candidate}`, lineNo);
          addError("unknown-house", `Unknown Academy House "House ${candidate}" — locked Houses are Lumina, Nero, Pyros, Aqualis, Terra, Ventus, Synthesis.`, lineNo, `House ${candidate}`);
        }
      }

      // Frequency prose references: "<digits> Hz"
      for (const m of rawLine.matchAll(/\b(\d{2,4})\s*Hz\b/gi)) {
        const hz = Number(m[1]);
        const entry = lookup.frequencies.get(hz);
        if (entry) {
          addChecked("frequency", `${hz} Hz`, lineNo);
          ctx.freqs.push(entry);
        } else {
          addChecked("frequency", `${hz} Hz`, lineNo);
          addError("unknown-frequency", `Invalid Solfeggio frequency "${hz} Hz" — locked Gate frequencies are 174, 285, 396, 417, 528, 639, 741, 852, 963, 1111 Hz.`, lineNo, `${hz} Hz`);
        }
      }

      // Wisdom of <Name>
      for (const m of rawLine.matchAll(/\bWisdom\s+of\s+([A-Z][a-zA-Z]+)\b/g)) {
        const candidate = m[1];
        const entry = lookup.wisdoms.get(candidate.toLowerCase());
        if (entry) {
          addChecked("wisdom", entry.name, lineNo);
        } else {
          addChecked("wisdom", candidate, lineNo);
          addError("unknown-wisdom", `Unknown Wisdom "${candidate}" — locked Seven Wisdoms are Sophron, Kardia, Valora, Eudaira, Orakis, Poiesis, Enduran.`, lineNo, candidate);
        }
      }

      // Direct mentions of locked Gods/Godbeasts/Wisdoms/Primordials/Antagonist in prose
      for (const [, g] of lookup.gods) {
        if (new RegExp(`\\b${g.god}\\b`).test(rawLine) && !ctx.gods.includes(g)) {
          addChecked("god", g.god, lineNo);
          ctx.gods.push(g);
        }
      }
      for (const [, g] of lookup.godbeasts) {
        if (g.godbeast === "Source") continue;
        if (new RegExp(`\\b${g.godbeast}\\b`).test(rawLine) && !ctx.godbeasts.includes(g)) {
          addChecked("godbeast", g.godbeast, lineNo);
          ctx.godbeasts.push(g);
        }
      }
      for (const [, w] of lookup.wisdoms) {
        if (new RegExp(`\\b${w.name}\\b`).test(rawLine)) {
          addChecked("wisdom", w.name, lineNo);
        }
      }
      for (const [, p] of lookup.primordials) {
        if (new RegExp(`\\b${p.name}\\b`).test(rawLine)) {
          addChecked("primordial", p.name, lineNo);
        }
      }
      if (lookup.antagonist && new RegExp(`\\b${lookup.antagonist.name}\\b`).test(rawLine)) {
        addChecked("antagonist", lookup.antagonist.name, lineNo);
      }

      // Doctrinal invariant checks
      if (
        /\b(?:species|race|ancestry|entity\s+type|creature|beings?|lineage)\s+(?:called\s+|named\s+|of\s+)?Luminors?\b/i.test(rawLine) ||
        /\bLuminors?\b(?:\s+(?:is|was|are|were))?(?:\s+(?:a|an|the))?\s+(?:species|race|ancestry|entity\s+type|creature|beings?|lineage)\b/i.test(rawLine)
      ) {
        addChecked("rank-vs-species", "Luminor", lineNo);
        addError("luminor-not-entity", `"Luminor" is a Magic Rank (9-10 Gates open), not a species or entity type.`, lineNo, "Luminor");
      }

      for (const clause of rawLine.split(/[.!?;]+/)) {
        if (/\bNero\b/i.test(clause) && /\bevil\b/i.test(clause)) {
          const negated = /\b(?:not|never|no|neither|nor|isn't|wasn't|aren't)\s+(?:inherently\s+|purely\s+|truly\s+)?evil\b/i.test(clause);
          if (!negated) {
            addChecked("primordial-nature", "Nero", lineNo);
            addError("nero-not-evil", `Locked Truth violation: Nero is NOT evil. Shadow (corrupted Void) is Malachar's perversion of Nero's gift.`, lineNo, "Nero");
          }
        }
      }
    }

    if (!kv) {
      flushKvBlock();
    }

    // 3. Wikilinks [[Entity]] and @Mentions — verify if in registry, else count as UNCHECKED
    for (const wm of rawLine.matchAll(/\[\[([^\]]+)\]\]/g)) {
      const target = wm[1].split("|")[0].trim();
      const low = target.toLowerCase();
      const inLocked =
        lookup.gates.has(low.replace(/\s+gate$/, "")) ||
        lookup.gods.has(low) ||
        lookup.godbeasts.has(low) ||
        lookup.elements.has(low) ||
        lookup.wisdoms.has(low) ||
        lookup.ranks.has(low) ||
        lookup.houses.has(low) ||
        lookup.primordials.has(low) ||
        (lookup.antagonist && lookup.antagonist.name.toLowerCase() === low);

      if (inLocked) {
        addChecked("wikilink", target, lineNo);
      } else {
        addUnchecked("wikilink", target, lineNo, "entity not in locked Tier 1-4 registry");
      }
    }

    // 4. Same-line pair consistency checks (Gate <-> God <-> Godbeast <-> Frequency)
    if (ctx.gates.length === 1 && ctx.freqs.length === 1 && ctx.gates[0].name !== ctx.freqs[0].name) {
      addError(
        "gate-frequency-mismatch",
        `Gate/Frequency mismatch: ${ctx.gates[0].name} Gate resonates at ${ctx.gates[0].frequencyHz} Hz, not ${ctx.freqs[0].frequencyHz} Hz.`,
        lineNo,
        `${ctx.gates[0].name} vs ${ctx.freqs[0].frequencyHz} Hz`
      );
    }
    if (ctx.gates.length === 1 && ctx.gods.length === 1 && ctx.gates[0].name !== ctx.gods[0].name) {
      addError(
        "gate-god-mismatch",
        `Gate/Guardian mismatch: ${ctx.gates[0].name} Gate is kept by ${ctx.gates[0].god}, not ${ctx.gods[0].god}.`,
        lineNo,
        `${ctx.gates[0].name} vs ${ctx.gods[0].god}`
      );
    }
    if (ctx.gates.length === 1 && ctx.godbeasts.length === 1 && ctx.gates[0].name !== ctx.godbeasts[0].name) {
      addError(
        "gate-godbeast-mismatch",
        `Gate/Godbeast mismatch: ${ctx.gates[0].name} Gate's bonded Godbeast is ${ctx.gates[0].godbeast}, not ${ctx.godbeasts[0].godbeast}.`,
        lineNo,
        `${ctx.gates[0].name} vs ${ctx.godbeasts[0].godbeast}`
      );
    }
    if (ctx.gods.length === 1 && ctx.godbeasts.length === 1 && ctx.gods[0].name !== ctx.godbeasts[0].name) {
      addError(
        "god-godbeast-mismatch",
        `Guardian/Godbeast bond mismatch: ${ctx.gods[0].god} is bonded to ${ctx.gods[0].godbeast}, not ${ctx.godbeasts[0].godbeast}.`,
        lineNo,
        `${ctx.gods[0].god} vs ${ctx.godbeasts[0].godbeast}`
      );
    }
    if (ctx.gods.length === 1 && ctx.freqs.length === 1 && ctx.gods[0].name !== ctx.freqs[0].name) {
      addError(
        "god-frequency-mismatch",
        `Guardian/Frequency mismatch: ${ctx.gods[0].god} corresponds to ${ctx.gods[0].frequencyHz} Hz (${ctx.gods[0].name} Gate), not ${ctx.freqs[0].frequencyHz} Hz.`,
        lineNo,
        `${ctx.gods[0].god} vs ${ctx.freqs[0].frequencyHz} Hz`
      );
    }
    if (ctx.godbeasts.length === 1 && ctx.freqs.length === 1 && ctx.godbeasts[0].name !== ctx.freqs[0].name) {
      addError(
        "godbeast-frequency-mismatch",
        `Godbeast/Frequency mismatch: ${ctx.godbeasts[0].godbeast} corresponds to ${ctx.godbeasts[0].frequencyHz} Hz (${ctx.godbeasts[0].name} Gate), not ${ctx.freqs[0].frequencyHz} Hz.`,
        lineNo,
        `${ctx.godbeasts[0].godbeast} vs ${ctx.freqs[0].frequencyHz} Hz`
      );
    }

    lineContexts.push(ctx);
  }

  flushKvBlock();

  // Warn if zero claims were checkable at all (prevents false clear on empty/unstructured text)
  if (checked.length === 0 && unchecked.length === 0) {
    addWarning("no-claims-detected", "No recognizable canon claims or entity tags were found in this document.", 1);
  } else if (unchecked.length > 0) {
    addWarning("unchecked-claims-present", `${unchecked.length} claim(s) fall outside the locked Tier 1-4 registry and were not verified.`, 1);
  }

  return {
    ok: errors.length === 0,
    mode,
    checkedCount: checked.length,
    uncheckedCount: unchecked.length,
    errorCount: errors.length,
    warningCount: warnings.length,
    summary: `${checked.length} claims checked, ${unchecked.length} unchecked`,
    checked,
    unchecked,
    errors,
    warnings,
  };
}

export function lintFile(filePath, options = {}) {
  const abs = path.resolve(filePath);
  const text = fs.readFileSync(abs, "utf8");
  const result = lintDraft(text, options);
  return { file: abs, ...result };
}

// ── CLI ─────────────────────────────────────────────────────────────────────

function printHelp() {
  console.log(`Arcanea Worldkeeper — Tiered Canon & Entity-Registry Linter

Usage:
  node tools/lint.mjs <file.md> [--mode arcanea|creator-owned] [--registry <path>] [--json] [--strict-unchecked]
`);
}

function runCli(argv) {
  const args = argv.slice(2);
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    printHelp();
    process.exit(args.length === 0 ? 1 : 0);
  }

  const getFlag = (flag, fallback = null) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback;
  };

  const asJson = args.includes("--json");
  const strictUnchecked = args.includes("--strict-unchecked");
  const mode = getFlag("--mode", undefined);
  const registryPath = getFlag("--registry", undefined);

  const fileArg = args.find((a) => !a.startsWith("--") && a !== mode && a !== registryPath);
  if (!fileArg || !fs.existsSync(fileArg)) {
    console.error(`File not found: ${fileArg || "(missing)"}`);
    process.exit(1);
  }

  const report = lintFile(fileArg, {
    mode,
    registryPath: registryPath ? path.resolve(registryPath) : undefined,
    customRegistry: Boolean(registryPath),
  });

  const failed = !report.ok || (strictUnchecked && report.uncheckedCount > 0);

  if (asJson) {
    console.log(JSON.stringify({ ...report, ok: !failed }, null, 2));
  } else {
    console.log(`\nArcanea Worldkeeper Lint — ${path.basename(report.file)} [mode=${report.mode}]`);
    console.log(`Tiered Summary: ${report.summary} (${report.errorCount} errors, ${report.warningCount} warnings)`);
    if (report.errors.length) {
      console.log("\nErrors:");
      for (const e of report.errors) {
        console.log(`  [L${e.line}] (${e.code}) ${e.message}`);
      }
    }
    if (report.unchecked.length) {
      console.log("\nUnchecked Claims (human/custom-registry review needed):");
      for (const u of report.unchecked.slice(0, 15)) {
        console.log(`  [L${u.line}] ${u.kind}: ${u.value} (${u.reason})`);
      }
      if (report.unchecked.length > 15) {
        console.log(`  ... and ${report.unchecked.length - 15} more`);
      }
    }
    if (report.warnings.length) {
      console.log("\nWarnings:");
      for (const w of report.warnings) {
        console.log(`  [L${w.line}] (${w.code}) ${w.message}`);
      }
    }
    console.log(`\nResult: ${failed ? "FAIL" : "PASS"}\n`);
  }

  process.exit(failed ? 1 : 0);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  runCli(process.argv);
}
