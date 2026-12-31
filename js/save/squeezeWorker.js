/**
 * Squeezes a world's save text away from the game, so that the regular save
 * does not stall it. Nothing is sent back that has not been proved to come back
 * as the very same text. It writes nothing: the page does that (lateSave.js).
 */
import { squeeze, unsqueeze } from './squeeze.js';

self.onmessage = ({ data }) => {
  const { n, text } = data;
  try {
    const small = squeeze(text);
    if (unsqueeze(small) !== text) throw new Error('does not come back the same');
    self.postMessage({ n, small });
  } catch (e) {
    self.postMessage({ n, error: String(e) });
  }
};
