"use client";

import React, { useState } from "react";

export interface GateEntry {
  order: number;
  gate: string;
  hz: number;
  god: string;
  godbeast: string;
  element: string;
  wisdom: string;
  domain: string;
}

export interface WorldAtlasShowcaseProps {
  worldName: string;
  worldMode: "arcanea" | "creator-owned";
  gates: GateEntry[];
}

export function WorldAtlasShowcase({
  worldName,
  worldMode,
  gates,
}: WorldAtlasShowcaseProps) {
  const [selectedOrder, setSelectedOrder] = useState<number>(gates[0]?.order ?? 1);
  const selectedGate = gates.find((g) => g.order === selectedOrder) ?? gates[0];

  return (
    <section
      aria-label={`${worldName} Atlas`}
      style={{
        background: "var(--wk-void, #05070f)",
        color: "var(--wk-ink, #f0e9d9)",
        padding: "2rem",
        border: "1px solid var(--wk-line, rgba(240,233,217,0.14))",
      }}
    >
      <header style={{ marginBottom: "1.5rem" }}>
        <p style={{ color: "var(--wk-gold, #c9a66d)", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.14em" }}>
          Mode: {worldMode}
        </p>
        <h2 style={{ margin: "0.25rem 0 0", fontFamily: "Georgia, serif", fontWeight: 400, fontSize: "2rem" }}>
          {worldName}
        </h2>
      </header>

      <div style={{ display: "grid", gap: "1.5rem", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        <div role="list" aria-label="Gates list" style={{ display: "grid", gap: "0.5rem" }}>
          {gates.map((g) => {
            const active = g.order === selectedOrder;
            return (
              <button
                key={g.order}
                type="button"
                onClick={() => setSelectedOrder(g.order)}
                aria-pressed={active}
                className="wk-transition"
                style={{
                  textAlign: "left",
                  padding: "0.75rem 1rem",
                  border: `1px solid ${active ? "var(--wk-gold, #c9a66d)" : "var(--wk-line, rgba(240,233,217,0.14))"}`,
                  background: active ? "rgba(201,166,109,0.14)" : "var(--wk-surface, #101624)",
                  color: "inherit",
                  cursor: "pointer",
                }}
              >
                <strong>{g.order}. {g.gate}</strong> — {g.hz} Hz ({g.god})
              </button>
            );
          })}
        </div>

        {selectedGate ? (
          <article
            aria-live="polite"
            style={{
              background: "var(--wk-surface, #101624)",
              border: "1px solid var(--wk-line, rgba(240,233,217,0.14))",
              padding: "1.5rem",
            }}
          >
            <h3 style={{ margin: "0 0 0.5rem", fontFamily: "Georgia, serif", fontSize: "1.5rem", fontWeight: 400 }}>
              {selectedGate.gate} Gate ({selectedGate.hz} Hz)
            </h3>
            <p style={{ margin: "0 0 1rem", color: "var(--wk-muted, #aaa499)" }}>{selectedGate.domain}</p>
            <dl style={{ display: "grid", gap: "0.5rem", margin: 0 }}>
              <div><dt style={{ display: "inline", color: "var(--wk-gold, #c9a66d)" }}>Guardian: </dt><dd style={{ display: "inline", margin: 0 }}>{selectedGate.god}</dd></div>
              <div><dt style={{ display: "inline", color: "var(--wk-gold, #c9a66d)" }}>Godbeast: </dt><dd style={{ display: "inline", margin: 0 }}>{selectedGate.godbeast}</dd></div>
              <div><dt style={{ display: "inline", color: "var(--wk-gold, #c9a66d)" }}>Element: </dt><dd style={{ display: "inline", margin: 0 }}>{selectedGate.element}</dd></div>
              <div><dt style={{ display: "inline", color: "var(--wk-gold, #c9a66d)" }}>Wisdom: </dt><dd style={{ display: "inline", margin: 0 }}>{selectedGate.wisdom}</dd></div>
            </dl>
          </article>
        ) : null}
      </div>
    </section>
  );
}
