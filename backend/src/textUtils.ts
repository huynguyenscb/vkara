/**
 * Vietnamese diacritic folding, FTS5 query building, fuzzy scoring,
 * and copyright-safe 1-line snippet extraction.
 */

export function normalizeVietnamese(input: string): string {
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeNormalized(input: string): string[] {
  const norm = normalizeVietnamese(input);
  if (!norm) return [];
  return norm.split(' ').filter(Boolean);
}

/**
 * Builds an FTS5 MATCH expression.
 * strict = true uses implicit AND (all words must appear, last token prefix-matched).
 * strict = false uses OR for typo-tolerant fallback when strict yields too few hits.
 */
export function buildFtsQuery(rawQuery: string, strict = true): string {
  const tokens = tokenizeNormalized(rawQuery).slice(0, 12);
  if (tokens.length === 0) return '';

  const safeTokens = tokens.map((token) => `${token}*`);
  return strict ? safeTokens.join(' ') : safeTokens.join(' OR ');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function tokenMatches(queryToken: string, candidateToken: string): number {
  if (candidateToken === queryToken) return 1.0;
  if (candidateToken.startsWith(queryToken) && queryToken.length >= 2) return 0.85;
  if (queryToken.length >= 4 && Math.abs(queryToken.length - candidateToken.length) <= 1) {
    if (levenshtein(queryToken, candidateToken) <= 1) return 0.65;
  }
  return 0;
}

export function scoreTextMatch(candidateRaw: string, queryRaw: string): number {
  const normQuery = normalizeVietnamese(queryRaw);
  const normCandidate = normalizeVietnamese(candidateRaw);
  if (!normQuery || !normCandidate) return 0;

  // Exact substring phrase match gets the highest boost
  if (normCandidate.includes(normQuery)) {
    const coverage = normQuery.length / Math.max(normCandidate.length, 1);
    return 100 + Math.round(coverage * 40);
  }

  const queryTokens = normQuery.split(' ').filter(Boolean);
  const candTokens = normCandidate.split(' ').filter(Boolean);
  if (queryTokens.length === 0 || candTokens.length === 0) return 0;

  let totalScore = 0;
  let matchedCount = 0;
  let prevMatchIdx = -1;
  let sequenceBonus = 0;

  for (const qt of queryTokens) {
    let bestTokenScore = 0;
    let bestIdx = -1;
    for (let i = 0; i < candTokens.length; i++) {
      const s = tokenMatches(qt, candTokens[i]);
      if (s > bestTokenScore) {
        bestTokenScore = s;
        bestIdx = i;
      }
    }
    if (bestTokenScore > 0) {
      totalScore += bestTokenScore;
      matchedCount += 1;
      if (prevMatchIdx !== -1 && bestIdx > prevMatchIdx && bestIdx - prevMatchIdx <= 2) {
        sequenceBonus += 0.4;
      }
      prevMatchIdx = bestIdx;
    }
  }

  if (matchedCount === 0) return 0;
  const ratio = matchedCount / queryTokens.length;
  // Require reasonable overlap for multi-word queries
  if (queryTokens.length >= 3 && ratio < 0.5) return 0;

  return Math.round((totalScore / queryTokens.length) * 60 + sequenceBonus * 10);
}

/**
 * Formats strictly a single concise line (max ~72 chars) centered around matched query.
 */
export function formatSingleLineSnippet(line: string, maxChars = 76): string {
  const clean = line.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxChars) return `...${clean}...`;
  return `...${clean.slice(0, maxChars - 3).trimEnd()}...`;
}

export function extractBestMatch(params: {
  title: string;
  originalTitle?: string;
  artists: string[];
  lyricCues: string[];
  query: string;
}): {
  score: number;
  matchedSnippet: string;
  matchSource: 'lyrics' | 'title' | 'artist';
} {
  const { title, originalTitle, artists, lyricCues, query } = params;

  let bestCue = lyricCues[0] ?? '';
  let bestCueScore = 0;

  for (const cue of lyricCues) {
    const s = scoreTextMatch(cue, query);
    if (s > bestCueScore) {
      bestCueScore = s;
      bestCue = cue;
    }
  }

  const titleScore = Math.max(
    scoreTextMatch(title, query),
    originalTitle ? scoreTextMatch(originalTitle, query) * 0.95 : 0
  );

  const artistScore = scoreTextMatch(artists.join(' '), query);

  // Lyrics search is the primary workflow; slightly favor lyric matches when tied
  if (bestCueScore >= titleScore && bestCueScore >= artistScore && bestCueScore > 0) {
    return {
      score: bestCueScore + 5,
      matchedSnippet: formatSingleLineSnippet(bestCue),
      matchSource: 'lyrics',
    };
  }

  if (titleScore >= artistScore && titleScore > 0) {
    return {
      score: titleScore,
      matchedSnippet: formatSingleLineSnippet(bestCue),
      matchSource: 'title',
    };
  }

  if (artistScore > 0) {
    return {
      score: artistScore * 0.9,
      matchedSnippet: formatSingleLineSnippet(bestCue),
      matchSource: 'artist',
    };
  }

  return {
    score: 0,
    matchedSnippet: formatSingleLineSnippet(bestCue),
    matchSource: 'lyrics',
  };
}
