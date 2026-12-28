export type SongCategory = 'vn' | 'foreign_vn';

export interface SongSeedRecord {
  id: string;
  title: string;
  originalTitle?: string;
  artists: string[];
  category: SongCategory;
  /**
   * Short memorable lyric cue phrases used strictly for search indexing and
   * 1-line snippet confirmation. Never store or render full copyrighted lyrics.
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

export interface SyncResponse {
  serverTime: string;
  totalOnlineSongs: number;
  songs: SongSeedRecord[];
}
