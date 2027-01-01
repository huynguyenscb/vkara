export type AppLanguage = 'vi' | 'en';

export interface Translations {
  lang: AppLanguage;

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

  // Filter Pills & Categories
  filterAll: string;
  filterVn: string;
  filterForeignVn: string;
  filterTop100: string;
  badgeForeignShort: string;
  badgeForeignFull: string;
  badgeVn: string;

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
  top100YouthTitle: string;
  top100BalladTitle: string;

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
  historySearchPrefix: string;
  historyPlays: (n: number) => string;
  historyViews: (n: number) => string;
  justNow: string;
  minsAgo: (m: number) => string;
  hrsAgo: (h: number) => string;
  yesterday: string;
  daysAgo: (d: number) => string;

  // Karaoke Detail Sheet (when opening a song)
  detailOriginalTitle: string;
  detailLyricHint: string;
  detailToneLabel: string;
  detailToneSaved: string;
  toneLabels: Record<'standard' | 'male' | 'female' | 'duet' | 'remix', string>;
  detailOpenYoutube: string;
  detailOpenYoutubeClean: string;
  detailOpenBrave: string;
  detailOpenBraveSub: string;
  detailInstallBrave: string;
  detailInstallBraveSub: (store: string) => string;
  detailBraveAlertTitle: string;
  detailBraveAlertBody: (store: string) => string;
  detailBraveAlertLater: string;
  detailBraveAlertOpen: (store: string) => string;
  detailCopyTitle: string;
  detailCopied: string;
  detailSaveSong: string;
  detailSavedSong: string;

  // Sync Sheet Modal
  syncTitle: string;
  syncLastUpdated: string;
  syncNever: string;
  syncUpdating: string;
  syncButton: string;
  syncUpdatedMsg: string;
  syncAlreadyLatestMsg: string;
  syncErrorFallback: string;
  updateServerErrorFallback: string;

  // Accessibility & Artist placeholders
  historyAddFavLabel: string;
  historyRemoveFavLabel: string;
  historyRemoveItemLabel: string;
  variousArtistsLabel: string;
  unknownArtistLabel: string;

  // About & Update Tab
  aboutVersion: (ver: string) => string;
  aboutDesc: string;
  themeSectionTitle: string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  aboutUpdateSectionTitle: string;
  aboutUpdateSectionSub: string;
  aboutLibrarySectionTitle: string;
  aboutLibrarySectionSub: string;
  aboutSyncLibraryBtn: string;
  aboutSyncingLibrary: string;
  aboutLibraryUpToDate: string;
  aboutCurrentVersion: string;
  aboutCatalogVersion: string;
  aboutCatalogDefault: string;
  aboutLastUpdated: string;
  aboutNewVersion: (ver: string) => string;
  aboutCatalogUpToDate: string;
  aboutDownloading: (ver: string) => string;
  aboutDownloaded: (bytes: string) => string;
  aboutConnecting: string;
  aboutCancel: string;
  aboutOpenInstaller: (ver: string) => string;
  aboutUpdateNowTo: (ver: string) => string;
  aboutUpdateOnPlay: (ver: string) => string;
  aboutUpdateOnAppStore: string;
  aboutInstallerLaunched: (ver: string) => string;
  aboutManualBrowser: string;
  aboutCheckUpdating: string;
  aboutCheckUpdateBtn: string;
  aboutAllUpToDate: (ver: string) => string;
  aboutWhatsNewTitle: (ver: string) => string;
  aboutApkDownloadFailed: string;
  feedbackBtn: string;
  rateOnAppStoreBtn: string;
  iosFeedbackEmailBtn: string;
  rateAppStorePendingTitle: string;
  rateAppStorePendingMsg: string;
  rateAppStorePendingOk: string;
  rateAppStoreSendEmail: string;
  aboutPrivacyPolicy: string;
  aboutSupport: string;

  // Feedback Modal
  fbTitle: string;
  fbSubtitle: string;
  fbRatingLabel: string;
  fbRatingText: (rating: number) => string;
  fbMessageLabel: string;
  fbMessagePlaceholder: string;
  fbNameLabel: string;
  fbNamePlaceholder: string;
  fbValidationEmpty: string;
  fbSubmitError: string;
  fbSubmitting: string;
  fbSubmitBtn: string;
  fbThankYouTitle: string;
  fbThankYouDesc: string;
  fbDone: string;

  // Embedded YouTube Karaoke Player & Queue
  detailSingInApp: string;
  detailAddQueue: string;
  detailAddedQueue: string;
  playerOfflineTitle: string;
  playerOfflineSub: string;
  playerFindingBeats: string;
  playerEmbedBlockedTitle: string;
  playerEmbedBlockedDesc: string;
  playerSwitchBeat: string;
  playerOpenYoutube: string;
  playerNoBeatFound: string;
  playerToneHint: string;
  playerAddQueue: string;
  playerQueueAdded: string;
  playerRepeat: string;
  playerRepeating: string;
  playerShare: string;
  playerTabBeats: (n: number) => string;
  playerTabQueue: (n: number) => string;
  playerQueueEmptyTitle: string;
  playerQueueEmptySub: string;
  playerQueueMoveTop: string;
  playerQueuePriorityLabel: string;

  // First-Launch 4-Step Onboarding Walkthrough
  aboutReplayGuide: string;
  onboardingSkip: string;
  onboardingNext: string;
  onboardingStart: string;
  onboardingStepLabel: (step: number, total: number) => string;
  onboardingPickThemeHint: string;
  onboardingSlides: Array<{ title: string; desc: string }>;
}

const VI: Translations = {
  lang: 'vi',

  tabSearch: 'Tìm kiếm',
  tabHistory: 'Lịch sử',
  tabAbout: 'Tác giả & Cập nhật',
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
    'Thử nhập ngắn hơn 3–5 chữ rõ nhất trong điệp khúc, hoặc kiểm tra kết nối mạng để mở rộng tìm kiếm.',

  filterAll: 'Tất cả',
  filterVn: 'Nhạc Việt',
  filterForeignVn: 'Nhạc ngoại lời Việt',
  filterTop100: 'BXH top 100 bài hát VN hay nhất',
  badgeForeignShort: 'Nhạc ngoại',
  badgeForeignFull: 'Nhạc ngoại lời Việt',
  badgeVn: 'Nhạc Việt',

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

  top100YouthTitle: 'Nhạc trẻ',
  top100BalladTitle: 'Nhạc trữ tình',

  historyRecent: 'Gần đây',
  historyFavorites: 'Tủ bài',
  historyClear: 'Xóa tất cả',
  historyRecentHint: (max) =>
    `Bấm biểu tượng đánh dấu hoặc "Lưu tủ bài" khi mở bài để lưu vào Tủ bài. Danh sách gần đây tự động giữ tối đa ${max} bài mới nhất.`,
  historyFavHint:
    'Những bài hát bạn đã lưu vào Tủ bài sẽ luôn sẵn sàng trên máy để mở hát nhanh kể cả khi mất mạng.',
  historyEmptyRecentTitle: 'Chưa có lịch sử gần đây',
  historyEmptyRecentSub:
    'Khi bạn chọn xem hoặc mở hát bất kỳ bài nào ở mục Tìm kiếm, bài hát sẽ xuất hiện tại đây để mở lại nhanh.',
  historyEmptyFavTitle: 'Tủ bài của bạn đang trống',
  historyEmptyFavSub:
    'Bấm "Lưu tủ bài" khi mở bài hát hoặc chạm biểu tượng đánh dấu ở mục Gần đây để thêm bài tủ vào danh sách này.',
  historySearchPrefix: 'Tìm',
  historyPlays: (n) => `${n} lần hát`,
  historyViews: (n) => `${n} lượt xem`,
  justNow: 'Vừa xong',
  minsAgo: (m) => `${m} phút trước`,
  hrsAgo: (h) => `${h} giờ trước`,
  yesterday: 'Hôm qua',
  daysAgo: (d) => `${d} ngày trước`,

  detailOriginalTitle: 'Tên gốc',
  detailLyricHint: 'Gợi ý lời bài hát',
  detailToneLabel: 'Chọn tông hát',
  detailToneSaved: 'Đã nhớ tông',
  toneLabels: {
    standard: 'Chuẩn',
    male: 'Tone Nam',
    female: 'Tone Nữ',
    duet: 'Song ca',
    remix: 'Remix',
  },
  detailOpenYoutube: 'Mở Karaoke trên YouTube (Có quảng cáo)',
  detailOpenYoutubeClean: 'Mở Karaoke trên YouTube',
  detailOpenBrave: 'Mở Karaoke trên Brave (Không quảng cáo)',
  detailOpenBraveSub: 'Đã cài trên máy • Bấm để hát ngay không quảng cáo',
  detailInstallBrave: 'Cài đặt ứng dụng Brave (Không quảng cáo)',
  detailInstallBraveSub: (store) =>
    `Tải miễn phí trên ${store} • Lần sau tự mở thẳng Brave`,
  detailBraveAlertTitle: 'Hướng dẫn cài đặt Brave',
  detailBraveAlertBody: (store) =>
    `vKara sẽ mở ${store} để bạn tải ứng dụng Brave miễn phí.\n\nSau khi cài xong Brave, nhớ quay lại ứng dụng vKara để tiếp tục hát bài này không quảng cáo nhé!`,
  detailBraveAlertLater: 'Để sau',
  detailBraveAlertOpen: (store) => `Mở ${store}`,
  detailCopyTitle: 'Copy tên bài',
  detailCopied: 'Đã copy tên bài',
  detailSaveSong: 'Lưu tủ bài',
  detailSavedSong: 'Đã lưu tủ bài',

  syncTitle: 'Kho bài hát',
  syncLastUpdated: 'Cập nhật lần cuối',
  syncNever: 'Chưa cập nhật',
  syncUpdating: 'Đang cập nhật bài hát...',
  syncButton: 'Cập nhật bài hát mới',
  syncUpdatedMsg: 'Đã cập nhật kho bài hát mới nhất!',
  syncAlreadyLatestMsg: 'Kho bài hát là mới nhất',
  syncErrorFallback: 'Không thể cập nhật kho bài hát. Vui lòng kiểm tra Internet.',
  updateServerErrorFallback: 'Không thể kết nối máy chủ cập nhật. Vui lòng kiểm tra Internet.',

  historyAddFavLabel: 'Lưu vào tủ bài',
  historyRemoveFavLabel: 'Bỏ khỏi tủ bài',
  historyRemoveItemLabel: 'Xóa khỏi danh sách',
  variousArtistsLabel: 'Nhiều ca sĩ',
  unknownArtistLabel: 'Chưa rõ ca sĩ',

  aboutVersion: (ver) => `Phiên bản ${ver}`,
  aboutDesc:
    'Ứng dụng tìm tên bài hát karaoke nhanh theo lời bài hát, hỗ trợ tra cứu thông minh và đồng bộ trực tiếp trên ứng dụng.',
  themeSectionTitle: 'Giao diện',
  themeSystem: 'Tự động',
  themeLight: 'Sáng',
  themeDark: 'Tối',
  aboutUpdateSectionTitle: 'Cập nhật ứng dụng',
  aboutUpdateSectionSub:
    'Kiểm tra phiên bản mới và đồng bộ kho bài hát trực tiếp trên ứng dụng. Yêu cầu thiết bị có kết nối Internet.',
  aboutLibrarySectionTitle: 'Kho bài hát',
  aboutLibrarySectionSub:
    'Đồng bộ danh sách bài hát và lời gợi ý mới nhất về máy để tra cứu nhanh kể cả khi không có mạng.',
  aboutSyncLibraryBtn: 'Cập nhật kho bài hát mới',
  aboutSyncingLibrary: 'Đang đồng bộ kho bài hát...',
  aboutLibraryUpToDate: 'Kho bài hát trên ứng dụng đã được cập nhật mới nhất!',
  aboutCurrentVersion: 'Phiên bản hiện tại',
  aboutCatalogVersion: 'Bản kho bài hát',
  aboutCatalogDefault: 'Mặc định',
  aboutLastUpdated: 'Lần cập nhật cuối',
  aboutNewVersion: (ver) => `Có phiên bản mới v${ver}`,
  aboutCatalogUpToDate: 'Đã cập nhật kho bài hát mới nhất.',
  aboutDownloading: (ver) => `Đang tải v${ver}...`,
  aboutDownloaded: (bytes) => `Đã tải ${bytes}`,
  aboutConnecting: 'Đang kết nối máy chủ tải gói cài đặt...',
  aboutCancel: 'Hủy',
  aboutOpenInstaller: (ver) => `Mở trình cài đặt v${ver}`,
  aboutUpdateNowTo: (ver) => `Cập nhật ngay lên v${ver}`,
  aboutUpdateOnPlay: (ver) => `Cập nhật v${ver} trên Google Play`,
  aboutUpdateOnAppStore: 'Mở App Store',
  aboutInstallerLaunched: (ver) =>
    `Đã mở trình cài đặt Android cho v${ver}. Nếu máy yêu cầu, hãy bật "Cho phép từ nguồn này" cho vKara rồi bấm cài đặt lại.`,
  aboutManualBrowser: 'Hoặc mở trình duyệt để tải thủ công',
  aboutCheckUpdating: 'Đang kiểm tra & cập nhật...',
  aboutCheckUpdateBtn: 'Cập nhật ứng dụng và kho bài hát mới',
  aboutAllUpToDate: (ver) =>
    `Phiên bản hiện tại v${ver} và kho bài hát trên ứng dụng này đã được cập nhật lên phiên bản mới nhất!`,
  aboutWhatsNewTitle: (ver) => `Tính năng mới trong v${ver}`,
  aboutApkDownloadFailed: 'Không thể tải và cài đặt gói cập nhật APK.',
  feedbackBtn: 'Gửi đánh giá & góp ý',
  rateOnAppStoreBtn: 'Đánh giá vKara trên App Store',
  iosFeedbackEmailBtn: 'Gửi góp ý / Báo lỗi riêng',
  rateAppStorePendingTitle: 'Sắp mở đánh giá trên App Store',
  rateAppStorePendingMsg:
    'Nút này sẽ mở thẳng ô đánh giá công khai ngay khi vKara chính thức lên App Store. Hiện tại bạn có thể gửi góp ý riêng cho tác giả qua email nhé!',
  rateAppStorePendingOk: 'Đã hiểu',
  rateAppStoreSendEmail: 'Gửi email',
  aboutPrivacyPolicy: 'Chính sách bảo mật',
  aboutSupport: 'Hỗ trợ',

  fbTitle: 'Đánh giá & Góp ý',
  fbSubtitle:
    'Ý kiến nhận xét, báo lỗi hoặc đề xuất tính năng của bạn giúp vKara ngày càng tốt hơn.',
  fbRatingLabel: 'Mức độ hài lòng của bạn',
  fbRatingText: (r) =>
    r === 1
      ? 'Chưa hài lòng'
      : r === 2
        ? 'Cần cải thiện'
        : r === 3
          ? 'Tạm ổn'
          : r === 4
            ? 'Hài lòng'
            : 'Rất hài lòng',
  fbMessageLabel: 'Nội dung nhận xét, góp ý',
  fbMessagePlaceholder:
    'Nhập cảm nhận, góp ý tính năng hoặc bài hát bạn muốn bổ sung...',
  fbNameLabel: 'Tên của bạn (không bắt buộc)',
  fbNamePlaceholder: 'Ví dụ: Anh Minh, Chị Lan...',
  fbValidationEmpty: 'Vui lòng nhập nội dung đánh giá hoặc góp ý của bạn.',
  fbSubmitError: 'Không thể gửi đánh giá lúc này. Vui lòng thử lại.',
  fbSubmitting: 'Đang gửi đánh giá...',
  fbSubmitBtn: 'Gửi đánh giá góp ý',
  fbThankYouTitle: 'Đã gửi đánh giá góp ý!',
  fbThankYouDesc:
    'Cảm ơn bạn đã dành thời gian chia sẻ nhận xét về vKara. Mọi ý kiến đóng góp của bạn đều giúp ứng dụng ngày càng hoàn thiện và phục vụ tốt hơn!',
  fbDone: 'Hoàn tất',

  detailSingInApp: 'Hát Karaoke ngay',
  detailAddQueue: 'Hàng chờ',
  detailAddedQueue: 'Đã thêm',
  playerOfflineTitle: 'Cần kết nối Internet để phát beat',
  playerOfflineSub:
    'Hãy bật Wi-Fi hoặc 4G/5G để mở trình phát Karaoke trực tiếp.',
  playerFindingBeats: 'Đang tìm bản beat Karaoke chuẩn nhất...',
  playerEmbedBlockedTitle: 'Chủ kênh giới hạn phát nhúng video này',
  playerEmbedBlockedDesc:
    'Bạn có thể đổi sang bản beat khác ngay bên dưới hoặc mở trực tiếp trên YouTube.',
  playerSwitchBeat: 'Đổi bản beat khác',
  playerOpenYoutube: 'Mở trên YouTube',
  playerNoBeatFound: 'Không tìm thấy bản beat phù hợp lúc này',
  playerToneHint: 'Tông hát (chạm để tự đổi beat)',
  playerAddQueue: 'Vào hàng chờ',
  playerQueueAdded: 'Đã vào chờ',
  playerRepeat: 'Phát lại',
  playerRepeating: 'Phát lại (1)',
  playerShare: 'Chia sẻ',
  playerTabBeats: (n) => `Bản beat khác (${n})`,
  playerTabQueue: (n) => `Hàng chờ hát (${n})`,
  playerQueueEmptyTitle: 'Hàng chờ hát đang trống',
  playerQueueEmptySub:
    'Bấm "Vào hàng chờ" ở bất kỳ bài hát nào để xếp danh sách hát nối tiếp nhau.',
  playerQueueMoveTop: 'Đưa lên đầu hàng chờ',
  playerQueuePriorityLabel: 'Ưu tiên',

  aboutReplayGuide: 'Xem lại hướng dẫn sử dụng',
  onboardingSkip: 'Bỏ qua',
  onboardingNext: 'Tiếp tục',
  onboardingStart: 'Bắt đầu hát ngay',
  onboardingStepLabel: (step, total) => `Bước ${step} / ${total}`,
  onboardingPickThemeHint: 'Chạm để thử giao diện ngay:',
  onboardingSlides: [
    {
      title: 'Đi hát karaoke với bạn bè\nnhưng quên tên bài hát?',
      desc: 'Chỉ cần gõ vài chữ không dấu trong điệp khúc hoặc chạm Micro đọc lời hát — vKara tìm ngay đúng tên bài và ca sĩ cho bạn.',
    },
    {
      title: 'Hát karaoke trực tiếp trên ứng dụng\nchỉ với 1 chạm',
      desc: 'Phát beat trực tiếp ngay trong vKara, dễ dàng chọn nhiều bản beat khác nhau và đổi tông hát (Nam / Nữ / Song ca / Remix) tức thì.',
    },
    {
      title: 'Hàng chờ và tự chuyển bài\nnhư tại quán Karaoke',
      desc: 'Thêm sẵn nhiều bài vào Hàng chờ để tự động chuyển sang bài kế tiếp khi hát xong, đồng thời lưu Tủ bài yêu thích dùng cả khi mất mạng.',
    },
    {
      title: 'Chọn phong cách mà bạn yêu thích',
      desc: 'Chuyển mượt giữa Pearl Studio (Sáng), Midnight Rose (Tối) hoặc Tự động theo máy — sẵn sàng tỏa sáng!',
    },
  ],
};

const EN: Translations = {
  lang: 'en',

  tabSearch: 'Search',
  tabHistory: 'History',
  tabAbout: 'About',
  headerAbout: 'About',
  headerHistory: 'History',
  statusOnline: 'Online',
  statusOffline: 'Offline',
  langBadge: 'EN',
  langFlag: '🇺🇸',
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
    'Try 3–5 clear words from the chorus, or check your Internet connection to expand search.',

  filterAll: 'All',
  filterVn: 'Vietnamese',
  filterForeignVn: 'VN Lyrics',
  filterTop100: 'Top 100 VN Chart',
  badgeForeignShort: 'Foreign',
  badgeForeignFull: 'Foreign (VN Lyrics)',
  badgeVn: 'Vietnamese',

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

  top100YouthTitle: 'V-Pop / Youth',
  top100BalladTitle: 'Bolero / Ballad',

  historyRecent: 'Recent',
  historyFavorites: 'My Songs',
  historyClear: 'Clear all',
  historyRecentHint: (max) =>
    `Tap "Save song" or the bookmark icon to keep songs in My Songs. Recent history keeps up to ${max} latest songs.`,
  historyFavHint:
    'Songs saved to My Songs stay ready on your device for instant offline access.',
  historyEmptyRecentTitle: 'No recent history yet',
  historyEmptyRecentSub:
    'Songs you view or sing from Search will appear here for quick replay.',
  historyEmptyFavTitle: 'No saved songs yet',
  historyEmptyFavSub:
    'Tap "Save song" when viewing a track or tap the bookmark icon in Recent to add it to My Songs.',
  historySearchPrefix: 'Search',
  historyPlays: (n) => `${n} ${n === 1 ? 'play' : 'plays'}`,
  historyViews: (n) => `${n} ${n === 1 ? 'view' : 'views'}`,
  justNow: 'Just now',
  minsAgo: (m) => `${m}m ago`,
  hrsAgo: (h) => `${h}h ago`,
  yesterday: 'Yesterday',
  daysAgo: (d) => `${d}d ago`,

  detailOriginalTitle: 'Original title',
  detailLyricHint: 'Matched lyric hint',
  detailToneLabel: 'Select singing key',
  detailToneSaved: 'Key saved',
  toneLabels: {
    standard: 'Standard',
    male: 'Male Key',
    female: 'Female Key',
    duet: 'Duet',
    remix: 'Remix',
  },
  detailOpenYoutube: 'Open Karaoke on YouTube (With Ads)',
  detailOpenYoutubeClean: 'Open Karaoke on YouTube',
  detailOpenBrave: 'Open Karaoke in Brave (Ad-Free)',
  detailOpenBraveSub: 'Installed on device • Tap to sing ad-free now',
  detailInstallBrave: 'Install Brave Browser (Ad-Free)',
  detailInstallBraveSub: (store) =>
    `Free on ${store} • Auto-opens Brave next time`,
  detailBraveAlertTitle: 'Install Brave Browser',
  detailBraveAlertBody: (store) =>
    `vKara will open ${store} so you can download Brave for free.\n\nOnce installed, return to vKara to sing this song ad-free!`,
  detailBraveAlertLater: 'Later',
  detailBraveAlertOpen: (store) => `Open ${store}`,
  detailCopyTitle: 'Copy title',
  detailCopied: 'Title copied',
  detailSaveSong: 'Save song',
  detailSavedSong: 'Saved',

  syncTitle: 'Song Library',
  syncLastUpdated: 'Last updated',
  syncNever: 'Not synced yet',
  syncUpdating: 'Updating songs...',
  syncButton: 'Update Song Library',
  syncUpdatedMsg: 'Song library updated to the latest version!',
  syncAlreadyLatestMsg: 'Song library is already up to date',
  syncErrorFallback: 'Could not update song library. Please check your Internet connection.',
  updateServerErrorFallback: 'Could not reach update server. Please check your Internet connection.',

  historyAddFavLabel: 'Save to My Songs',
  historyRemoveFavLabel: 'Remove from My Songs',
  historyRemoveItemLabel: 'Remove from list',
  variousArtistsLabel: 'Various Artists',
  unknownArtistLabel: 'Unknown Artist',

  aboutVersion: (ver) => `Version ${ver}`,
  aboutDesc:
    'Fast karaoke song finder by lyrics & voice, with smart matching and seamless in-app library sync.',
  themeSectionTitle: 'Theme',
  themeSystem: 'Auto',
  themeLight: 'Light',
  themeDark: 'Dark',
  aboutUpdateSectionTitle: 'App & Library Updates',
  aboutUpdateSectionSub:
    'Check for new app versions and sync the song library directly. Requires an Internet connection.',
  aboutLibrarySectionTitle: 'Song Library',
  aboutLibrarySectionSub:
    'Sync the latest karaoke catalog and lyric hints to your device for fast offline lookup.',
  aboutSyncLibraryBtn: 'Update Song Library',
  aboutSyncingLibrary: 'Syncing song library...',
  aboutLibraryUpToDate: 'Your song library is completely up to date!',
  aboutCurrentVersion: 'Current version',
  aboutCatalogVersion: 'Catalog version',
  aboutCatalogDefault: 'Bundled',
  aboutLastUpdated: 'Last updated',
  aboutNewVersion: (ver) => `New version v${ver} available`,
  aboutCatalogUpToDate: 'Song library is up to date.',
  aboutDownloading: (ver) => `Downloading v${ver}...`,
  aboutDownloaded: (bytes) => `Downloaded ${bytes}`,
  aboutConnecting: 'Connecting to update server...',
  aboutCancel: 'Cancel',
  aboutOpenInstaller: (ver) => `Open installer v${ver}`,
  aboutUpdateNowTo: (ver) => `Update now to v${ver}`,
  aboutUpdateOnPlay: (ver) => `Update v${ver} on Google Play`,
  aboutUpdateOnAppStore: 'Update on App Store',
  aboutInstallerLaunched: (ver) =>
    `Android installer opened for v${ver}. If prompted, enable "Allow from this source" for vKara and install again.`,
  aboutManualBrowser: 'Or open browser to download manually',
  aboutCheckUpdating: 'Checking & updating...',
  aboutCheckUpdateBtn: 'Check for App & Song Updates',
  aboutAllUpToDate: (ver) =>
    `Version v${ver} and your song library are completely up to date!`,
  aboutWhatsNewTitle: (ver) => `What's new in v${ver}`,
  aboutApkDownloadFailed: 'Could not download or install the APK update.',
  feedbackBtn: 'Send Feedback & Rating',
  rateOnAppStoreBtn: 'Rate vKara on App Store',
  iosFeedbackEmailBtn: 'Send Feedback / Report Issue',
  rateAppStorePendingTitle: 'App Store Review Coming Soon',
  rateAppStorePendingMsg:
    'This button will open the App Store review form once vKara is published. In the meantime, feel free to send private feedback via email!',
  rateAppStorePendingOk: 'Got it',
  rateAppStoreSendEmail: 'Send Email',
  aboutPrivacyPolicy: 'Privacy Policy',
  aboutSupport: 'Support',

  fbTitle: 'Feedback & Rating',
  fbSubtitle:
    'Share your review, report a bug, or suggest features to help improve vKara.',
  fbRatingLabel: 'How satisfied are you?',
  fbRatingText: (r) =>
    r === 1
      ? 'Poor'
      : r === 2
        ? 'Needs work'
        : r === 3
          ? 'Okay'
          : r === 4
            ? 'Good'
            : 'Excellent',
  fbMessageLabel: 'Your feedback',
  fbMessagePlaceholder:
    'Share your thoughts, feature ideas, or songs you would like added...',
  fbNameLabel: 'Your name (optional)',
  fbNamePlaceholder: 'e.g. Alex, Anna...',
  fbValidationEmpty: 'Please enter your feedback or review message.',
  fbSubmitError: 'Could not send feedback right now. Please try again.',
  fbSubmitting: 'Sending feedback...',
  fbSubmitBtn: 'Submit Feedback',
  fbThankYouTitle: 'Feedback submitted!',
  fbThankYouDesc:
    'Thank you for taking the time to share your thoughts on vKara. Your feedback helps make the app better for everyone!',
  fbDone: 'Done',

  detailSingInApp: 'Sing Karaoke Now',
  detailAddQueue: 'Queue',
  detailAddedQueue: 'Queued',
  playerOfflineTitle: 'Internet connection required',
  playerOfflineSub:
    'Connect to Wi-Fi or cellular data to play karaoke beats directly.',
  playerFindingBeats: 'Finding the best karaoke beats...',
  playerEmbedBlockedTitle: 'Embedding disabled by video owner',
  playerEmbedBlockedDesc:
    'Switch to another karaoke beat below or open directly on YouTube.',
  playerSwitchBeat: 'Switch beat',
  playerOpenYoutube: 'Open on YouTube',
  playerNoBeatFound: 'No karaoke beat found right now',
  playerToneHint: 'Singing key (tap to switch beat)',
  playerAddQueue: 'Add queue',
  playerQueueAdded: 'Queued',
  playerRepeat: 'Repeat',
  playerRepeating: 'Repeat (1)',
  playerShare: 'Share',
  playerTabBeats: (n) => `Other beats (${n})`,
  playerTabQueue: (n) => `Up next (${n})`,
  playerQueueEmptyTitle: 'Your karaoke queue is empty',
  playerQueueEmptySub:
    'Tap "Add queue" on any song to line up tracks back-to-back.',
  playerQueueMoveTop: 'Move to top of queue',
  playerQueuePriorityLabel: 'Top',

  aboutReplayGuide: 'View App Walkthrough',
  onboardingSkip: 'Skip',
  onboardingNext: 'Continue',
  onboardingStart: 'Start Singing',
  onboardingStepLabel: (step, total) => `Step ${step} / ${total}`,
  onboardingPickThemeHint: 'Tap to preview your theme:',
  onboardingSlides: [
    {
      title: 'Out for karaoke with friends and forgot the song title?',
      desc: 'Just type a few lyric words or tap the microphone to speak — vKara instantly finds the exact song and artist for you.',
    },
    {
      title: 'Sing karaoke right in the app with just 1 tap',
      desc: 'Play karaoke beats directly inside vKara, switch between multiple beat versions, and pick Male / Female / Duet / Remix keys in 1 tap.',
    },
    {
      title: 'Karaoke queue & auto-next just like a KTV room',
      desc: 'Line up tracks in Up Next so the next song plays automatically when one finishes, and save favorite songs offline in My Songs.',
    },
    {
      title: 'Choose the style you love',
      desc: 'Switch seamlessly between Pearl Studio (Light), Midnight Rose (Dark), or Auto — ready to shine anytime!',
    },
  ],
};

/**
 * Strips Vietnamese tone marks/diacritics while preserving original capitalization
 * and punctuation (e.g. "Cô Hàng Xóm" -> "Co Hang Xom", "Sơn Tùng M-TP" -> "Son Tung M-TP").
 */
export function stripVietnameseDiacriticsKeepCase(input: string): string {
  if (!input) return '';
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Formats any Vietnamese song title, lyric cue, or text for display:
 * - In Vietnamese mode ('vi'): returns the original accented text untouched.
 * - In English mode ('en'): strips Vietnamese diacritics while preserving casing.
 */
export function formatDisplayText(input: string, t?: Translations): string {
  if (!input) return '';
  if (!t || t.lang !== 'en') return input;
  return stripVietnameseDiacriticsKeepCase(input);
}

export function formatArtistsDisplay(artists: string[], t?: Translations): string {
  if (!t || t.lang !== 'en') return artists.join(' • ');
  return artists
    .map((a) => {
      if (a === 'Nhiều ca sĩ') return t.variousArtistsLabel;
      if (a === 'Chưa rõ ca sĩ') return t.unknownArtistLabel;
      return stripVietnameseDiacriticsKeepCase(a);
    })
    .join(' • ');
}

export function getTranslations(lang: AppLanguage): Translations {
  return lang === 'en' ? EN : VI;
}
