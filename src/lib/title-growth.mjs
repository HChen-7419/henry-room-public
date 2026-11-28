const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'grapheme' });
const latin = /^[\p{Script=Latin}\p{N}\p{M}_+#./@%\-]+$/u;
const opening = /^[\p{Ps}\p{Pi}]$/u;
const closing = /^[\p{Pe}\p{Pf},.;:!?，。！？、：；…]$/u;

/** Server-only typography: preserve graphemes, words, punctuation and reading order. */
export function titleGrowthParts(text) {
  const glyphs = Array.from(segmenter.segment(String(text)), item => item.segment);
  const parts = [];
  for (let i = 0; i < glyphs.length; i++) {
    const glyph = glyphs[i];
    if (glyph === '\n' || glyph === '\r\n') {
      parts.push({ kind: 'break', text: glyph });
    } else if (/^\s+$/u.test(glyph)) {
      parts.push({ kind: 'space', text: glyph });
    } else {
      let word = glyph;
      if (latin.test(glyph)) while (i + 1 < glyphs.length && latin.test(glyphs[i + 1])) word += glyphs[++i];
      const previous = parts.at(-1);
      if (previous?.kind === 'word' && (closing.test(word) || opening.test(previous.text))) previous.text += word;
      else parts.push({ kind: 'word', text: word });
    }
  }
  const total = glyphs.filter(glyph => glyph !== '\n' && glyph !== '\r\n').length;
  const step = Math.min(95, 680 / Math.max(1, total - 1));
  let index = 0;
  return parts.map(part => {
    if (part.kind === 'word') {
      return { ...part, glyphs: Array.from(segmenter.segment(part.text), item => ({
        text: item.segment, delay: Math.round(index++ * step),
      })) };
    }
    if (part.kind === 'space') index++;
    return { ...part, glyphs: [] };
  });
}
