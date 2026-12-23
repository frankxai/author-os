import { scan, examine } from './core/continuity.js';
addEventListener('message', ({ data }) => {
  const { id, chapters, hushed } = data;
  try {
    const cast = data.cast || scan(chapters);
    postMessage({ id, cast, findings: examine(chapters, cast, { hushed }) });
  } catch (error) { postMessage({ id, error: error.message }); }
});
