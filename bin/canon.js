// Canon schema 1. Pure ES module shared by Studio, CLI and the read-only bridge.
// Synchronous SHA-256 for file:// and Node without a crypto shim. FIPS 180-4,
// sections 4–6. See cross-runtime test against node:crypto.
const K = [
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
];
function digest(string) {
  const b = new TextEncoder().encode(string);
  const bytes = new Uint8Array(Math.ceil((b.length + 9) / 64) * 64);
  bytes.set(b);
  bytes[b.length] = 128;
  const data = new DataView(bytes.buffer);
  data.setBigUint64(bytes.length - 8, BigInt(b.length) * 8n);
  const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,
    0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const W = new Uint32Array(64);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let i=0; i<16; i++) W[i] = data.getUint32(offset + i * 4);
    for (let i=16; i<64; i++) {
      const x = W[i-15], y = W[i-2];
      W[i] = W[i-16] + (r(x,7)^r(x,18)^(x>>>3)) + W[i-7] + (r(y,17)^r(y,19)^(y>>>10));
    }
    let [a,b,c,d,e,f,g,h] = H;
    for (let i=0; i<64; i++) {
      const t = h + (r(e,6)^r(e,11)^r(e,25)) + ((e&f)^(~e&g)) + K[i] + W[i];
      const u = (r(a,2)^r(a,13)^r(a,22)) + ((a&b)^(a&c)^(b&c));
      h=g; g=f; f=e; e=(d+t)>>>0; d=c; c=b; b=a; a=(t+u)>>>0;
    }
    [a,b,c,d,e,f,g,h].forEach((value,i) => { H[i] += value; });
  }
  return Array.from(H, x => x.toString(16).padStart(8,'0')).join('');
}

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}
const nonempty = s => typeof s === 'string' && s.trim().length > 0;
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const copy = x => JSON.parse(JSON.stringify(x));
const ordered = x => JSON.stringify(x, (_, value) => record(value)
  ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]])) : value);
const known = new WeakSet();
function freeze(x) {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.values(x).forEach(freeze);
    Object.freeze(x);
  }
  return x;
}
function seal(state) {
  known.add(state);
  return freeze(state);
}

export function create(title, text) {
  ensure(nonempty(title) && typeof text === 'string', 'Expected a title and manuscript text');
  const initial = { schema: 1, title, text, claims: [], history: [] };
  return seal({ ...initial, revision: digest(ordered(initial)) });
}

// Only snapshots created by this module can skip replay. Imported data must
// reproduce every transition, including editor attribution and undo.
function verified(state) {
  if (known.has(state)) return state;
  ensure(state?.schema === 1 && Array.isArray(state.history), 'Invalid project schema');
  const first = state.history.length ? state.history[0].before : state;
  let head = create(first.title, first.text);
  for (const e of state.history) {
    ensure(e.before.revision === head.revision, 'Broken revision chain');
    switch (e.action) {
      case 'claim': head = addClaim(head, e.claim, e.author); break;
      case 'retire': head = retireClaim(head, e.id, e.author, e.reason); break;
      case 'approve': head = apply(head, e.patches, e.author); break;
      case 'undo': head = undo(head, e.author); break;
      default: throw new Error('Unknown history action');
    }
    ensure(head.revision === e.revision, 'Invalid revision');
  }
  ensure(ordered(head) === ordered(state), 'Snapshot differs from history');
  return head;
}
export function restore(state) {
  return verified(state);
}
export function validate(state) {
  verified(state);
  return true;
}

function advance(head, changes, author, details) {
  ensure(nonempty(author), 'Author approval required');
  const { title, text, claims, revision } = head;
  const entry = { author, before: { title, text, claims, revision }, patches: [], ...details };
  // Parent binds the entire preimage. Replay verifies the stored snapshots.
  const { before, ...event } = entry;
  entry.revision = digest(ordered({ parent: before.revision, event }));
  return seal({ ...head, ...changes, history: [...head.history, entry], revision: entry.revision });
}

const scopes = new Set(['fact','belief','reader','secret','rule','exception','mystery']);
const family = c => ordered([c.key, c.scope === 'secret' ? 'fact' : c.scope,
  ['belief','exception'].includes(c.scope) ? c.holder : null]);
const time = c => c.tick ?? c.chapter;
// Reader knowledge advances in disclosure order even in a flashback.
const position = c => c.scope === 'reader' ? c.chapter : time(c);

export function addClaim(state, input, author) {
  const head = verified(state);
  const c = copy(input);
  ensure(record(c) && [c.id,c.key,c.value,c.quote].every(nonempty), 'Claim needs id, key, value and quote');
  ensure(scopes.has(c.scope), 'Unknown scope');
  ensure(Number.isSafeInteger(c.chapter) && c.chapter > 0, 'Chapter must be a positive integer');
  ensure(Number.isSafeInteger(time(c)), 'Story tick must be an integer');
  ensure(c.holder == null || typeof c.holder === 'string', 'Invalid holder');
  if (c.scope === 'belief') ensure(nonempty(c.holder), 'Name the believer');
  ensure(head.text.includes(c.quote), 'Quote missing from manuscript');
  ensure(!head.claims.some(x => x.id === c.id), 'Duplicate claim id');
  ensure(!head.claims.some(x => family(x) === family(c) && position(x) === position(c) && x.value !== c.value), 'Contradictory claim at same time');
  const deps = c.after ?? [];
  ensure(Array.isArray(deps), 'Expected an array of cause IDs');
  for (const id of deps) {
    const cause = head.claims.find(x => x.id === id);
    ensure(cause && time(cause) < time(c), 'Missing or out-of-order cause');
  }
  if (c.rule !== undefined) {
    const rule = head.claims.find(x => x.id === c.rule);
    ensure(c.scope === 'exception' && rule?.scope === 'rule' && rule.key === c.key &&
      time(rule) <= time(c), 'Exception requires matching prior rule');
  }
  return advance(head, { claims: [...head.claims, c] }, author, { action: 'claim', claim: c });
}

export function retireClaim(state, id, author, reason) {
  const head = verified(state);
  ensure(nonempty(reason) && head.claims.some(c => c.id === id), 'Name an existing claim and give a reason');
  ensure(!head.claims.some(c => c.after?.includes(id) || c.rule === id), 'Retire dependent claims first');
  return advance(head, { claims: head.claims.filter(c => c.id !== id) }, author, { action:'retire', id, reason });
}

export function evidenceGaps(state) {
  const head = verified(state);
  return head.claims.filter(c => !head.text.includes(c.quote)).map(c => c.id);
}

// A reader view includes only deliberately released knowledge. Never send
// a full project, private ledger, or history to a reader or model by default.
export function readerView(state, chapter) {
  const head = verified(state);
  ensure(Number.isSafeInteger(chapter) && chapter > 0, 'Expected a chapter');
  return head.claims.filter(c => c.scope === 'reader' && c.chapter <= chapter)
    .map(({key,value,chapter}) => ({key,value,chapter}));
}

export function propose(state, input) {
  const head = verified(state);
  ensure(record(input), 'Expected an editorial proposal');
  return freeze({ ...copy(input), base: input.base ?? head.revision });
}

function inspect(head, patches) {
  if (!Array.isArray(patches) || !patches.length) return { status:'INVALID', reason:'Choose at least one proposal' };
  const spans = [];
  for (const [index,p] of patches.entries()) {
    const fail = (status,reason) => ({ status,reason,index });
    if (!record(p) || ![p.base,p.editor,p.reason,p.old].every(nonempty) || typeof p.new !== 'string' || p.old === p.new)
      return fail('INVALID','Require a base, editor, reason, exact quote and changed replacement');
    if (p.base !== head.revision) return fail('STALE','Manuscript or canon changed since proposal');
    if (p.claim != null || p.value != null) {
      const c = head.claims.find(x => x.id === p.claim);
      if (!c) return fail('UNKNOWN_CLAIM','Unknown canon reference');
      if (c.value !== p.value || !head.text.includes(c.quote))
        return fail('CANON_REVIEW','Declared value differs or evidence is missing');
      if ((p.scope != null && p.scope !== c.scope) || (p.holder != null && p.holder !== c.holder))
        return fail('CANON_REVIEW','Viewpoint differs from the referenced claim');
      if (p.chapter != null || p.tick != null) {
        const at = c.scope === 'reader' ? p.chapter : time(p);
        if (!Number.isSafeInteger(p.chapter) || p.chapter < c.chapter ||
            !Number.isSafeInteger(at) || at < position(c) ||
            head.claims.some(x => family(x) === family(c) &&
              position(x) > position(c) && position(x) <= at && x.value !== c.value))
          return fail('CANON_REVIEW','Claim is not current at this chapter or story time');
      }
    }
    const start = head.text.indexOf(p.old);
    if (start < 0 || head.text.indexOf(p.old,start+1) >= 0)
      return fail('CONFLICT','Anchor missing or repeated');
    spans.push({start,end:start+p.old.length,index});
  }
  spans.sort((a,b) => b.start-a.start);
  let text = head.text;
  for (const [i,{start,end,index}] of spans.entries()) {
    if (i && end > spans[i-1].start) return { status:'CONFLICT',reason:'Selections overlap',index,other:spans[i-1].index };
    text = text.slice(0,start) + patches[index].new + text.slice(end);
  }
  if (!text.trim() || text === head.text) return { status:'INVALID',reason:'Empty or unchanged result' };
  const gaps = head.claims.filter(c => !text.includes(c.quote)).map(c => c.id);
  if (gaps.length) return { status:'CANON_REVIEW',reason:'Retire or preserve cited evidence first',gaps };
  return { status:'READY', text };
}

export function check(state, patches) {
  const {text, ...verdict} = inspect(verified(state),patches);
  return verdict;
}

export function apply(state, patches, author) {
  const head = verified(state);
  const batch = copy(patches);
  const verdict = inspect(head,batch);
  ensure(verdict.status === 'READY', verdict.status + ' ' + verdict.reason);
  return advance(head, {text:verdict.text}, author, { action:'approve', patches:batch });
}

// Undo is a new revision. Restoring prior text never revives old proposals.
export function undo(state, author) {
  const head = verified(state);
  const previous = head.history.at(-1)?.before;
  ensure(previous, 'No revision to undo');
  return advance(head, { text:previous.text, claims:previous.claims }, author, { action:'undo' });
}
