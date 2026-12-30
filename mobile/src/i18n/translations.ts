export type AppLanguage = 'vi' | 'en';

export interface Translations {
  // Header & Nav
  tabSearch: string;
  tabHistory: string;
  tabAbout: string;
  headerAbout: string;
  headerHistory: string;
  statusOnline: string;
  statusOffline: string;
  langBadge: string;
  langFlag: string;
  langSwitchLabel: string;

  // Search
  searchPlaceholder: string;
  searchListeningPlaceholder: string;
  searchListeningHint: string;
  stop: string;
  settings: string;
  clearSearchLabel: string;
  micStartLabel: string;
  micStopLabel: string;
  searchingMore: string;
  resultsExpanding: string;
  resultsCount: (n: number) => string;
  emptySearchTitle: string;
  emptySearchHint: string;

  // Filter Pills
  filterAll: string;
  filterVn: string;
  filterForeignVn: string;
  filterTop100: string;

  // Home Sections
  recentSearches: string;
  clear: string;
  todayTitle: string;
  todayShuffle: string;
  todaySub: string;
  hideTodayLabel: string;
  familiarTitle: string;
  pageLabel: (page: number, total: number) => string;

  // Update Banner
  updateAvailable: (ver: string) => string;
  updateLater: string;
  updateNow: string;

  // Top 100 Chart
  top100Heading: string;
  top100Sub: string;
  top100ModeSplit: string;
  top100YouthTitle: string;
  top100BalladTitle: string;
  top100SearchPlaceholder: string;
  top100NoMatch: string;

  // History Tab
  historyRecent: string;
  historyFavorites: string;
  historyClear: string;
  historyRecentHint: (max: number) => string;
  historyFavHint: string;
  historyEmptyRecentTitle: string;
  historyEmptyRecentSub: string;
  historyEmptyFavTitle: string;
  historyEmptyFavSub: string;
  justNow: string;
  minsAgo: (m: number) => string;
  hrsAgo: (h: number) => string;
  yesterday: string;
  daysAgo: (d: number) => string;

  // About Tab
  themeSectionTitle: string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  feedbackBtn: string;
  currentVersionLabel: string;
  updateCheckBtn: string;
  updatingBtn: string;
  catalogLabel: string;
  songsUnit: string;
  authorLabel: string;

  // Detail Sheet
  detailOpenYoutube: string;
  detailOpenBrave: string;
  detailInstallBrave: string;
  detailCopyTitle: string;
  detailCopied: string;
  detailToneLabel: string;
  detailClose: string;
  detailFavorite: string;
  detailFavorited: string;
}

const VI: Translations = {
  tabSearch: 'Tìm kiếm',
  tabHistory: 'Lịch sử',
  tabAbout: 'Tác giả',
  headerAbout: 'Tác giả',
  headerHistory: 'Lịch sử',
  statusOnline: 'Online',
  statusOffline: 'Offline',
  langBadge: 'VN',
  langFlag: '🇻🇳',
  langSwitchLabel: 'Chuyển sang tiếng Anh',

  searchPlaceholder: 'Nhập vài chữ hoặc bấm mic để đọc...',
  searchListeningPlaceholder: 'Đang nghe... Hãy đọc tên bài hoặc lời hát',
  searchListeningHint: 'Đang nghe... Hãy đọc tên bài hát hoặc câu hát',
  stop: 'Dừng',
  settings: 'Cài đặt',
  clearSearchLabel: 'Xóa từ khóa',
  micStartLabel: 'Tìm kiếm bằng giọng nói',
  micStopLabel: 'Dừng tìm kiếm bằng giọng nói',
  searchingMore: 'Đang tìm bài hát phù hợp...',
  resultsExpanding: 'Đang mở rộng...',
  resultsCount: (n) => `${n} bài hát phù hợp`,
  emptySearchTitle: 'Chưa tìm thấy bài phù hợp',
  emptySearchHint:
    'Thử nhập ngắn hơn 3–5 chữ rõ nhất trong điệp khúc, hoặc bấm mục Offline phía trên để cập nhật thêm bài mới.',

  filterAll: 'Tất cả',
  filterVn: 'Nhạc Việt',
  filterForeignVn: 'Nhạc ngoại lời Việt',
  filterTop100: 'BXH top 100 bài hát VN hay nhất',

  recentSearches: 'Tìm gần đây',
  clear: 'Xóa',
  todayTitle: 'Hôm nay hát gì?',
  todayShuffle: 'Đổi gợi ý',
  todaySub: 'Gợi ý ngẫu nhiên 5 bài hay từ toàn kho',
  hideTodayLabel: 'Ẩn gợi ý hôm nay',
  familiarTitle: 'Bài hát quen thuộc',
  pageLabel: (page, total) => `A–Z • Trang ${page}/${total}`,

  updateAvailable: (ver) => `Đã có phiên bản mới v${ver}`,
  updateLater: 'Để sau',
  updateNow: 'Cập nhật ngay',

  top100Heading: 'BXH Top 100 bài hát VN hay nhất',
  top100Sub: 'Chọn nhanh bài hát hay khi chưa nhớ ra lời • Nhấn để hát ngay',
  top100ModeSplit: '2 cột',
  top100YouthTitle: 'Nhạc trẻ',
  top100BalladTitle: 'Nhạc trữ tình',
  top100SearchPlaceholder: 'Lọc nhanh tên bài hoặc ca sĩ trong BXH...',
  top100NoMatch: 'Không có bài nào khớp bộ lọc',

  historyRecent: 'Gần đây',
  historyFavorites: 'Hay hát',
  historyClear: 'Xóa tất cả',
  historyRecentHint: (max) => `Tối đa ${max} bài xem gần nhất`,
  historyFavHint: 'Danh sách bài bạn đã thả tim',
  historyEmptyRecentTitle: 'Chưa có lịch sử gần đây',
  historyEmptyRecentSub: 'Các bài hát bạn mở xem sẽ tự lưu tại đây để tiện hát lại.',
  historyEmptyFavTitle: 'Chưa có bài Hay hát',
  historyEmptyFavSub: 'Bấm biểu tượng tim ở bất kỳ bài nào để ghim vào đây.',
  justNow: 'Vừa xong',
  minsAgo: (m) => `${m} phút trước`,
  hrsAgo: (h) => `${h} giờ trước`,
  yesterday: 'Hôm qua',
  daysAgo: (d) => `${d} ngày trước`,

  themeSectionTitle: 'Giao diện',
  themeSystem: 'Mặc định',
  themeLight: 'Sáng',
  themeDark: 'Tối',
  feedbackBtn: 'Gửi góp ý / Báo lỗi',
  currentVersionLabel: 'Phiên bản hiện tại',
  updateCheckBtn: 'Kiểm tra & Cập nhật',
  updatingBtn: 'Đang kiểm tra...',
  catalogLabel: 'Kho bài hát',
  songsUnit: 'bài',
  authorLabel: 'Tác giả',

  detailOpenYoutube: 'Mở Karaoke trên YouTube',
  detailOpenBrave: 'Mở bằng Brave (Không QC)',
  detailInstallBrave: 'Cài đặt Brave (Không QC)',
  detailCopyTitle: 'Sao chép tên bài',
  detailCopied: 'Đã sao chép',
  detailToneLabel: 'Chọn tông hát',
  detailClose: 'Đóng',
  detailFavorite: 'Lưu tủ bài',
  detailFavorited: 'Đã lưu',
};

const EN: Translations = {
  tabSearch: 'Search',
  tabHistory: 'History',
  tabAbout: 'About',
  headerAbout: 'About',
  headerHistory: 'History',
  statusOnline: 'Online',
  statusOffline: 'Offline',
  langBadge: 'EN',
  langFlag: '🇬🇧',
  langSwitchLabel: 'Switch to Vietnamese',

  searchPlaceholder: 'Type lyrics, song title, or tap mic...',
  searchListeningPlaceholder: 'Listening... Say a title or lyric phrase',
  searchListeningHint: 'Listening... Say a song title or lyric phrase',
  stop: 'Stop',
  settings: 'Settings',
  clearSearchLabel: 'Clear search',
  micStartLabel: 'Voice search',
  micStopLabel: 'Stop voice search',
  searchingMore: 'Finding matching songs...',
  resultsExpanding: 'Expanding...',
  resultsCount: (n) => `${n} matching songs`,
  emptySearchTitle: 'No matching songs found',
  emptySearchHint:
    'Try 3–5 clear words from the chorus, or tap Offline above to sync more songs.',

  filterAll: 'All',
  filterVn: 'Vietnamese',
  filterForeignVn: 'VN Lyrics',
  filterTop100: 'Top 100 VN Chart',

  recentSearches: 'Recent searches',
  clear: 'Clear',
  todayTitle: 'What to sing today?',
  todayShuffle: 'Shuffle',
  todaySub: '5 random picks from your entire library',
  hideTodayLabel: 'Hide today picks',
  familiarTitle: 'Popular songs',
  pageLabel: (page, total) => `A–Z • Page ${page}/${total}`,

  updateAvailable: (ver) => `New version v${ver} available`,
  updateLater: 'Later',
  updateNow: 'Update now',

  top100Heading: 'Top 100 Best VN Songs',
  top100Sub: 'Quick picks when you forget the lyrics • Tap any song to sing',
  top100ModeSplit: '2 Columns',
  top100YouthTitle: 'V-Pop / Youth',
  top100BalladTitle: 'Bolero / Ballad',
  top100SearchPlaceholder: 'Filter song title or artist in chart...',
  top100NoMatch: 'No songs match this filter',

  historyRecent: 'Recent',
  historyFavorites: 'Favorites',
  historyClear: 'Clear all',
  historyRecentHint: (max) => `Up to ${max} recently opened songs`,
  historyFavHint: 'Your hearted favorite karaoke tracks',
  historyEmptyRecentTitle: 'No recent history yet',
  historyEmptyRecentSub: 'Songs you open will appear here for quick replay.',
  historyEmptyFavTitle: 'No favorite songs yet',
  historyEmptyFavSub: 'Tap the heart icon on any song to pin it here.',
  justNow: 'Just now',
  minsAgo: (m) => `${m}m ago`,
  hrsAgo: (h) => `${h}h ago`,
  yesterday: 'Yesterday',
  daysAgo: (d) => `${d}d ago`,

  themeSectionTitle: 'Appearance',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  feedbackBtn: 'Send Feedback / Report',
  currentVersionLabel: 'Current version',
  updateCheckBtn: 'Check & Update',
  updatingBtn: 'Checking...',
  catalogLabel: 'Song library',
  songsUnit: 'songs',
  authorLabel: 'Author',

  detailOpenYoutube: 'Open Karaoke on YouTube',
  detailOpenBrave: 'Open in Brave (Ad-Free)',
  detailInstallBrave: 'Install Brave (Ad-Free)',
  detailCopyTitle: 'Copy title',
  detailCopied: 'Copied',
  detailToneLabel: 'Select singing key',
  detailClose: 'Close',
  detailFavorite: 'Save song',
  detailFavorited: 'Saved',
};

export function getTranslations(lang: AppLanguage): Translations {
  return lang === 'en' ? EN : VI;
}
