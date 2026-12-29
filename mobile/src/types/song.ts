export type SongCategory = 'vn' | 'foreign_vn';
export type FilterCategory = 'all' | SongCategory;

export interface SongSeedRecord {
  id: string;
  title: string;
  originalTitle?: string;
  artists: string[];
  category: SongCategory;
  /**
   * Short memorable lyric cue phrases used strictly for search indexing and
   * 1-line snippet confirmation. Never display full lyrics.
   */
  lyricCues: string[];
  updatedAt: string;
}

export interface SongSearchResult {
  id: string;
  title: string;
  originalTitle?: string;
  artists: string[];
  category: SongCategory;
  matchedSnippet: string;
  matchSource: 'lyrics' | 'title' | 'artist';
  score: number;
  source: 'offline' | 'online';
  updatedAt: string;
}

export interface OfflineCatalogStats {
  total: number;
  vn: number;
  foreign_vn: number;
  latestUpdatedAt: string | null;
}

export interface SongHistoryItem {
  id: string;
  song: SongSearchResult;
  viewCount: number;
  singCount: number;
  lastQuery: string;
  lastViewedAt: string;
  isFavorite?: boolean;
  favoritedAt?: string;
  inRecent?: boolean;
}
