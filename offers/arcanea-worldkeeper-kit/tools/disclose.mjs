#!/usr/bin/env node
/**
 * Arcanea Worldkeeper Kit — AI Disclosure Exporter
 * Targets: Amazon KDP, Steamworks (Valve), itch.io
 * Editorial tooling — not legal advice.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DISCLAIMER = "Editorial tooling — not legal advice";
export const POLICY_CHECKED_DATE = "2026-12-07";

export const TARGET_POLICIES = {
  kdp: {
    id: "kdp",
    platform: "Amazon KDP (Kindle Direct Publishing)",
    policyCheckedDate: POLICY_CHECKED_DATE,
    policyReference: "KDP Help Center — Content Guidelines > Artificial Intelligence (AI) content",
    officialUrl: "https://kdp.amazon.com/en_US/help/topic/G200672390",
    distinction: "Distinguishes AI-Generated (must disclose: text, images, or translations created by an AI tool even after substantial human edits) from AI-Assisted (no disclosure required: human-authored content edited, proofread, or brainstormed with AI).",
    requiredFields: ["text", "images", "translations"],
  },
  steam: {
    id: "steam",
    platform: "Steam (Valve Steamworks Content Survey)",
    policyCheckedDate: POLICY_CHECKED_DATE,
    policyReference: "Steamworks Distribution Agreement — Content Survey > Generative Artificial Intelligence",
    officialUrl: "https://partner.steamgames.com/doc/store/review_process",
    distinction: "Divides shipped AI into Pre-Generated Content (artwork, code, audio, narrative text, localization shipped in the build) and Live-Generated Content (dynamically generated at runtime, requiring documented safety guardrails).",
    requiredFields: ["preGenerated", "liveGenerated", "guardrails"],
  },
  itch: {
    id: "itch",
    platform: "itch.io (Generative AI Disclosure & Automated Tagging)",
    policyCheckedDate: POLICY_CHECKED_DATE,
    policyReference: "itch.io Project Settings > Generative AI disclosure & Creator Quality Guidelines",
    officialUrl: "https://itch.io/docs/creators/quality-guidelines",
    distinction: "Mandatory for asset creators, tabletop games, books, comics, and soundtracks (strongly recommended for all games). Selecting Yes auto-applies 'AI Generated' and sub-tags (Graphics, Sound, Text & Dialog, Code); selecting No applies 'No AI'. Traditional procedural generation is excluded.",
    requiredFields: ["containsGenerativeAi", "categories"],
  },
};

export const VALID_TARGETS = ["kdp", "steam", "itch"];

export function buildDisclosurePacket(target, input = {}) {
  if (!VALID_TARGETS.includes(target)) {
    throw new Error(`Unsupported disclosure target "${target}". Expected one of: ${VALID_TARGETS.join(", ")}`);
  }

  const preset = input.preset || "ai-assisted";
  const flags = {
    text: Boolean(input.aiText ?? (preset === "ai-generated")),
    images: Boolean(input.aiImages ?? (preset === "ai-generated")),
    translations: Boolean(input.aiTranslations ?? false),
    audio: Boolean(input.aiAudio ?? false),
    code: Boolean(input.aiCode ?? false),
    liveAi: Boolean(input.liveAi ?? false),
    assistedEditing: Boolean(input.assistedEditing ?? (preset !== "human-authored")),
  };

  const title = input.title || "Untitled World Project";
  const creator = input.creator || "Creator";
  const worldMode = input.worldMode || "creator-owned";
  const provenanceHash = input.provenanceHash || null;
  const generatedAt = input.generatedAt || new Date().toISOString();
  const policy = TARGET_POLICIES[target];

  let answers = {};
  let pasteReadySummary = "";

  if (target === "kdp") {
    const mustDisclose = flags.text || flags.images || flags.translations;
    answers = {
      disclosureRequired: mustDisclose,
      classification: mustDisclose ? "AI-Generated" : flags.assistedEditing ? "AI-Assisted" : "Human-Authored",
      selections: {
        text: flags.text ? "Yes — AI-generated text (even if edited afterward)" : "No — human-authored text",
        images: flags.images ? "Yes — AI-generated cover or interior images" : "No — human-created or licensed non-AI images",
        translations: flags.translations ? "Yes — AI-generated translation" : "No — human translation or single language",
      },
      assistedNote: flags.assistedEditing
        ? "Used AI-assisted tools for brainstorming, structural linting, or grammar/continuity checks on human-authored prose (not classified as AI-generated under KDP rules as of 2026-12-07)."
        : "No AI tools used for drafting or editing.",
    };
    pasteReadySummary = mustDisclose
      ? `KDP Content Survey Selection: AI-Generated = YES (Text: ${flags.text ? "Yes" : "No"}, Images: ${flags.images ? "Yes" : "No"}, Translations: ${flags.translations ? "Yes" : "No"}).`
      : `KDP Content Survey Selection: AI-Generated = NO (${answers.classification}: brainstorming, continuity linting, or copy-editing only on human-written work).`;
  } else if (target === "steam") {
    const preGenList = [];
    if (flags.text) preGenList.push("Narrative / lore text");
    if (flags.images) preGenList.push("Concept art, illustrations, or textures");
    if (flags.audio) preGenList.push("Audio or voice assets");
    if (flags.code) preGenList.push("Shipped code or scripts");
    if (flags.translations) preGenList.push("Localization text");

    const hasPreGen = preGenList.length > 0;
    const hasLive = flags.liveAi;

    answers = {
      preGeneratedContent: {
        used: hasPreGen,
        categories: preGenList,
        description: hasPreGen
          ? `Pre-generated assets created with AI tooling and reviewed by ${creator} prior to shipping: ${preGenList.join(", ")}.`
          : "No pre-generated AI assets are shipped in the release build.",
      },
      liveGeneratedContent: {
        used: hasLive,
        guardrails: hasLive
          ? "Runtime prompts constrained to local world-bible schema, moderation filters, and deterministic fallback responses."
          : "None — game ships static authored assets with no runtime generative AI calls.",
      },
    };
    pasteReadySummary = hasPreGen || hasLive
      ? `Steamworks Store Disclosure Draft for "${title}": Pre-Generated AI Content (${hasPreGen ? preGenList.join(", ") : "None"}); Live-Generated AI Content (${hasLive ? answers.liveGeneratedContent.guardrails : "None"}).`
      : `Steamworks Store Disclosure Draft for "${title}": No pre-generated or live-generated AI assets are shipped in the player-facing build.`;
  } else if (target === "itch") {
    const cats = [];
    if (flags.images) cats.push("Graphics");
    if (flags.audio) cats.push("Sound");
    if (flags.text || flags.translations) cats.push("Text & Dialog");
    if (flags.code) cats.push("Code");

    const containsAi = cats.length > 0;
    answers = {
      containsGenerativeAi: containsAi ? "Yes" : "No",
      expectedAutoTags: containsAi
        ? ["AI Generated", ...cats.map((c) => `AI Generated ${c}`)]
        : ["No AI"],
      subcategories: cats,
      manualTagWarning: "Do not add manual 'AI' or 'No AI' text tags; itch.io applies automated discovery tags from the disclosure form.",
    };
    pasteReadySummary = containsAi
      ? `itch.io Generative AI Disclosure for "${title}": Select "Yes" and check [${cats.join(", ")}] so itch.io applies automated tags (${answers.expectedAutoTags.join(", ")}).`
      : `itch.io Generative AI Disclosure for "${title}": Select "No" (no generative AI outputs included in graphics, sound, text/dialog, or code) so itch.io applies the "No AI" discovery tag.`;
  }

  return {
    disclaimer: DISCLAIMER,
    schemaVersion: "1.0.0",
    target,
    platform: policy.platform,
    policyCheckedDate: policy.policyCheckedDate,
    policyReference: policy.policyReference,
    officialUrl: policy.officialUrl,
    project: {
      title,
      creator,
      worldMode,
      provenanceHash,
    },
    flags,
    policySummary: policy.distinction,
    answers,
    pasteReadySummary,
    generatedAt,
  };
}

export function formatPacketMarkdown(packet) {
  const lines = [
    `# AI Disclosure Packet — ${packet.platform}`,
    "",
    `> **Disclaimer:** ${packet.disclaimer}. Verify your answers against the platform's live submission form before publishing.`,
    `> **Policy Checked Date:** ${packet.policyCheckedDate} (${packet.policyReference})`,
    `> **Primary Reference:** ${packet.officialUrl}`,
    "",
    "## Project Metadata",
    "",
    `- **Title:** ${packet.project.title}`,
    `- **Creator:** ${packet.project.creator}`,
    `- **World Mode:** \`${packet.project.worldMode}\``,
    `- **Provenance Hash:** ${packet.project.provenanceHash ? `\`${packet.project.provenanceHash}\`` : "_Not attached (run tools/provenance.mjs first)_"}`,
    `- **Generated At:** ${packet.generatedAt}`,
    "",
    "## Platform Policy Summary",
    "",
    packet.policySummary,
    "",
    "## Ready-to-Paste Submission Summary",
    "",
    "```text",
    packet.pasteReadySummary,
    "```",
    "",
    "## Structured Answers",
    "",
    "```json",
    JSON.stringify(packet.answers, null, 2),
    "```",
    "",
  ];
  return lines.join("\n");
}

export function generateDisclosures({ targets = VALID_TARGETS, format = "both", outDir = null, ...input }) {
  const results = [];
  for (const t of targets) {
    const packet = buildDisclosurePacket(t, input);
    const md = formatPacketMarkdown(packet);
    const json = JSON.stringify(packet, null, 2) + "\n";

    const writtenFiles = [];
    if (outDir) {
      fs.mkdirSync(outDir, { recursive: true });
      if (format === "json" || format === "both") {
        const p = path.join(outDir, `disclosure-${t}.json`);
        fs.writeFileSync(p, json, "utf8");
        writtenFiles.push(p);
      }
      if (format === "md" || format === "both") {
        const p = path.join(outDir, `disclosure-${t}.md`);
        fs.writeFileSync(p, md, "utf8");
        writtenFiles.push(p);
      }
    }
    results.push({ target: t, packet, md, json, writtenFiles });
  }
  return results;
}

// ── CLI ─────────────────────────────────────────────────────────────────────

function printHelp() {
  console.log(`Arcanea Worldkeeper — AI Disclosure Exporter (${DISCLAIMER})

Usage:
  node tools/disclose.mjs --target kdp|steam|itch|all [--format json|md|both] [--out <dir>]
                          [--title "<Title>"] [--creator "<Name>"] [--world <world-dir>]
                          [--provenance <ledger.json>] [--preset human-authored|ai-assisted|ai-generated]
                          [--ai-text] [--ai-images] [--ai-audio] [--ai-code] [--ai-translations] [--live-ai]
`);
}

function runCli(argv) {
  const args = argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    process.exit(0);
  }

  const getFlag = (flag, fallback = null) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback;
  };
  const hasFlag = (flag) => args.includes(flag);

  const rawTarget = (getFlag("--target", "all") || "all").toLowerCase();
  const targets = rawTarget === "all" ? VALID_TARGETS : [rawTarget];
  for (const t of targets) {
    if (!VALID_TARGETS.includes(t)) {
      console.error(`Invalid --target "${t}". Use kdp, steam, itch, or all.`);
      process.exit(1);
    }
  }

  const format = (getFlag("--format", "both") || "both").toLowerCase();
  if (!["json", "md", "both"].includes(format)) {
    console.error(`Invalid --format "${format}". Use json, md, or both.`);
    process.exit(1);
  }

  const outDir = getFlag("--out", null);
  const worldDir = getFlag("--world", null);
  const provPath = getFlag("--provenance", null);

  let title = getFlag("--title", null);
  let creator = getFlag("--creator", null);
  let worldMode = getFlag("--mode", "creator-owned");
  let provenanceHash = null;

  if (worldDir) {
    const manifestPath = path.join(path.resolve(worldDir), "world.arcanea.json");
    if (fs.existsSync(manifestPath)) {
      const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      title = title || m.name;
      creator = creator || m.creator?.handle;
      worldMode = m.worldMode || worldMode;
      if (Array.isArray(m.provenance) && m.provenance.length) {
        provenanceHash = m.provenance[m.provenance.length - 1].contentHash;
      }
    }
  }

  if (provPath && fs.existsSync(provPath)) {
    const ledger = JSON.parse(fs.readFileSync(provPath, "utf8"));
    provenanceHash = provenanceHash || ledger.rootHash || ledger.merkleRoot || null;
  }

  const results = generateDisclosures({
    targets,
    format,
    outDir: outDir ? path.resolve(outDir) : null,
    title: title || "Arcanea Worldkeeper Project",
    creator: creator || "Creator",
    worldMode,
    provenanceHash,
    preset: getFlag("--preset", "ai-assisted"),
    aiText: hasFlag("--ai-text") ? true : undefined,
    aiImages: hasFlag("--ai-images") ? true : undefined,
    aiAudio: hasFlag("--ai-audio") ? true : undefined,
    aiCode: hasFlag("--ai-code") ? true : undefined,
    aiTranslations: hasFlag("--ai-translations") ? true : undefined,
    liveAi: hasFlag("--live-ai") ? true : undefined,
  });

  if (outDir) {
    for (const r of results) {
      console.log(`[${r.target}] Wrote: ${r.writtenFiles.map((f) => path.relative(process.cwd(), f)).join(", ")}`);
    }
    console.log(`Notice: ${DISCLAIMER}`);
  } else {
    for (const r of results) {
      if (format === "json") {
        process.stdout.write(r.json);
      } else {
        process.stdout.write(r.md + "\n");
      }
    }
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  runCli(process.argv);
}
