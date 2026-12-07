// Schreiben length per level and Teil: the official target and a safety cap
// against abuse (pasting a whole book would cost API money and slow
// everything down). The cap is about three times the target, so a normal
// candidate never reaches it; at the cap the app stops further typing and
// says so, and the server cuts anything longer (web-submit, web-evaluate).
//
// Targets (Goethe-Zertifikat, format since 2019):
// - B2 Teil 1 Forumsbeitrag "mindestens 150 Wörter", Teil 2 Nachricht "ca. 100 Wörter";
// - C1 Teil 1 "ca. 230 Wörter", Teil 2 "ca. 120 Wörter" (to be checked when the C1 content comes).
// Under half the target, Aufgabenerfüllung is scored 0 (minWords).
// Used by scripts/content/schreiben.mjs, web-submit and web-evaluate.

export const SCHREIBEN_LIMITS = {
  b2: {
    1: { targetWords: 150, targetMode: 'min', minWords: 75, maxWords: 500, maxChars: 4000 },
    2: { targetWords: 100, targetMode: 'ca', minWords: 50, maxWords: 350, maxChars: 2800 },
  },
  c1: {
    1: { targetWords: 230, targetMode: 'ca', minWords: 115, maxWords: 700, maxChars: 5600 },
    2: { targetWords: 120, targetMode: 'ca', minWords: 60, maxWords: 400, maxChars: 3200 },
  },
};

/** The limits of one Teil: from the module content when it has them, else from the table (B2 by default). */
export function limitsFor(level, teil, part = null) {
  const t = (SCHREIBEN_LIMITS[String(level || 'b2').toLowerCase()] ?? SCHREIBEN_LIMITS.b2)[Number(teil)] ?? SCHREIBEN_LIMITS.b2[1];
  return {
    ...t,
    maxWords: Number(part?.maxWords) > 0 ? Number(part.maxWords) : t.maxWords,
    maxChars: Number(part?.maxChars) > 0 ? Number(part.maxChars) : t.maxChars,
  };
}

const WORD = /[\p{L}\p{N}]/u;

/**
 * Cuts [text] to at most [maxChars] characters and [maxWords] words (a word
 * is a whitespace-separated token with a letter or digit), keeping the
 * original line breaks and spacing of the part that stays.
 */
export function capText(text, { maxWords, maxChars }) {
  let t = typeof text === 'string' ? text : '';
  let cut = false;
  if (maxChars > 0 && t.length > maxChars) {
    t = t.slice(0, maxChars);
    cut = true;
  }
  if (maxWords > 0) {
    let words = 0;
    const re = /\S+/g;
    let m;
    while ((m = re.exec(t)) !== null) {
      if (!WORD.test(m[0])) continue;
      words++;
      if (words === maxWords) {
        const end = m.index + m[0].length;
        if (/[\p{L}\p{N}]/u.test(t.slice(end))) {
          t = t.slice(0, end);
          cut = true;
        }
        break;
      }
    }
  }
  return { text: t, cut };
}
