# vKara — Ứng dụng tra cứu bài hát Karaoke theo lời & giọng nói

> **Trang tải ứng dụng chính thức:** [https://vkara.pages.dev](https://vkara.pages.dev)  
> **Phiên bản mới nhất:** `v1.1.32` (`Android` & `iOS`) • **Tác giả:** Huy Nguyễn (`Designed in Dec 2026`)

---

## Lịch sử cập nhật phiên bản

| Phiên bản | Ngày | Cập nhật nổi bật |
| :--- | :--- | :--- |
| **`v1.1.32`** | 31/12/2026 | Khôi phục màn hình chuyển cảnh mở app tối giản cổ điển: **2 vòng tròn chớp cùng tone hồng Rose Pink (`#EC4899`) căn đúng tâm logo vKara** trên cả nền Sáng (`Pearl Studio`) & nền Tối (`Midnight Rose`), đưa **3 chấm nhảy xuống ngay dưới chữ ký `DEVELOPED BY / HUY NGUYỄN`**; đồng thời thu gọn thanh chọn giao diện thành **dải mảnh ở đầu trang (`Tự động` / `Sáng` / `Tối`)** dùng nhanh 1 chạm trên mọi tab và làm gọn tab **Tác giả**. |
| **`v1.1.31`** | 31/12/2026 | Khoá cứng thanh trạng thái `Online / Offline` gọn gàng (dồn cập nhật về mục Tác giả); đổi tab **"Hay hát"** thành **"Tủ bài"** và liên kết trực tiếp với nút **"Lưu tủ bài"** khi mở bài hát; chuẩn hoá riêng **iOS App Store** (bỏ nút cập nhật app, tự kiểm tra bản mới ngầm trên App Store và bấm thông báo nhảy thẳng sang trang tải vKara trên App Store); đổi lá cờ chuyển ngôn ngữ sang **cờ Mỹ (US)** và tự động bỏ dấu tiếng Việt toàn bộ tên bài hát, ca sĩ, lời gợi ý khi bật tiếng Anh (vẫn giữ gốc có dấu khi mở tìm YouTube/Brave). |
| **`v1.1.30`** | 31/12/2026 | Tăng tốc khởi động & chuyển cảnh mượt trên Android: chuyển lại **Phương án 1 (`Flagship System`: `SF Pro / Roboto`)** siêu nhẹ (`DEVELOPED BY / HUY NGUYỄN`), rút ngắn thời gian màn intro (`1.5s → 0.95s`, fade `280ms`), và bỏ sắp xếp `localeCompare('vi')` đồng bộ cho 803 bài ngay frame đầu tiên để hết khựng lúc mở app. |
| **`v1.1.29`** | 31/12/2026 | Hoàn thiện dịch **tiếng Anh 100% toàn bộ giao diện (`137/137` khóa VI ↔ EN)**: màn mở bài YouTube/Brave, chọn tông hát (`Standard / Male Key / Female Key / Duet / Remix`), cảnh báo cài Brave, thông báo & lỗi Micro, hộp đồng bộ kho, Lịch sử, Góp ý, Tác giả & Cập nhật, nhãn `Various Artists` / `Unknown Artist` — giữ nguyên tên bài hát, ca sĩ thật, lời gợi ý và tên tác giả. |
| **`v1.1.28`** | 30/12/2026 | Màn hình chuyển cảnh mở app (`SplashIntroOverlay`) **tự đổi màu đồng bộ theo `Midnight Rose` (Tối) / `Pearl Studio` (Sáng)** và đổi tagline theo nút cờ **VN / EN**; mặc định lần đầu cài app là **Midnight Rose**; nâng cấp dòng chữ ký dưới cùng kiểu **Signature Editorial (`Developed by / Huy Nguyễn`)** thanh lịch (font `Georgia / serif`, 0ms trễ). |
| **`v1.1.27`** | 30/12/2026 | Thêm tab **BXH top 100 bài hát VN hay nhất** kế bên *Nhạc ngoại lời Việt*, chia **2 cột song song** (`Nhạc trẻ` 100 bài & `Nhạc trữ tình` 100 bài, hiển thị *Tên bài hát — Ca sĩ*, có bộ lọc nhanh và nút chuyển xem 1 cột); bỏ icon **Tủ bài** trùng lặp với *Hay hát*, thay bằng **nút lá cờ chuyển đổi ngôn ngữ `VN` ↔ `ENG`** 1 chạm (tự lưu lựa chọn). |
| **`v1.1.26`** | 30/12/2026 | Đóng gói sẵn toàn bộ **803 bài hát** (`716` Nhạc Việt & `87` Nhạc ngoại lời Việt, chỉ `~139 KB`) ngay trong ứng dụng; thêm **tự cập nhật kho bài hát ngầm mỗi 24 giờ** (chỉ tải khi có phiên bản mới); chuyển sang **keystore ký APK phát hành cố định** (PKCS12, hiệu lực 30 năm); nâng cấp toàn bộ GitHub Actions lên bản Node.js 24 mới nhất. |
| **`v1.1.25`** | 30/12/2026 | Nâng cấp lớn **tìm kiếm theo tên ca sĩ & nguồn mở online**: gỡ bỏ giới hạn 8 kết quả cũ, kết hợp đồng thời **YouTube + Apple iTunes Việt Nam + Deezer** (tối đa **40 bài hát** chuẩn xác, hết trùng lặp, đủ tiếng Việt có dấu) — gõ **"Quang Lê"** hiện đầy đủ loạt bài nổi tiếng (*Về Đâu Mái Tóc Người Thương, Đêm Tâm Sự, Xin Gọi Nhau Là Cố Nhân, Xuân Này Con Không Về, Hai Chuyến Tàu Đêm, Đập Vỡ Cây Đàn...*). Thêm dòng đếm số kết quả & trạng thái *"Đang mở rộng..."*; vẫn giữ nguyên tìm lời chuẩn **Google.com.vn** ưu tiên **#1**. |
| **`v1.1.24`** | 30/12/2026 | Tích hợp **tìm kiếm lời bài hát chuẩn Google.com.vn** qua Cloudflare Edge (`/api/lyric-lookup`, hỗ trợ **Serper.dev** & **Google CSE**, cache biên 14 ngày tiết kiệm quota) — tra chính xác cả câu hát giữa bài Bolero/Nhạc vàng (ví dụ: *"Em quên câu yêu thương bao năm xa quê hương"* → **Gọi Đò — Dương Ngọc Thái**), tự ưu tiên lên **#1** và lọc sạch kết quả lạc đề. |
| **`v1.1.23`** | 30/12/2026 | Thêm **bảng liệt kê nhỏ gọn "Tính năng mới trong v..."** ngay phía dưới thanh báo cập nhật thành công trong tab **Tác giả & Cập nhật** (tự động đọc nội dung phát hành mới nhất, tự lọc sạch ký tự thừa và đồng bộ giao diện Sáng/Tối). |
| **`v1.1.22`** | 30/12/2026 | Tự động đồng bộ bài hát mới người dùng tìm thấy lên kho bài hát chung (qua Cloudflare Pages Function `/api/contribute-song` kèm bộ lọc chống rác & chống trùng lặp 4 lớp); thêm **chọn Tông 1 chạm** (`Chuẩn / Tone Nam / Tone Nữ / Song ca / Remix`) có **nhớ tông theo từng bài**; thêm công tắc chuyển giao diện **Mặc định / Sáng / Tối** ngay trong app; thêm mục **Hôm nay hát gì? / Đổi gợi ý** từ toàn kho và đồng bộ giao diện **Midnight Rose** lên `vkara.pages.dev`. |
| **`v1.1.21`** | 29/12/2026 | Đồng bộ **100% đúng demo chuyển cảnh mở app**: thu chuẩn kích thước `splash-icon.png` (296/1024px) khớp đúng `112dp` trên màn intro để hết chớp thu nhỏ từ ngoài vào trong; hiệu ứng **banh mượt từ trong ra ngoài** (`0.78 → 1.0 → 1.09`), **2 vòng sóng âm hồng**, **3 chấm `...` nhấp nháy bên dưới** trên `HUY NGUYỄN`, giữ 60fps bằng `useNativeDriver: true` và dời nạp SQLite/mạng (`620–980ms`). |
| **`v1.1.20`** | 29/12/2026 | Chuyển **màn hình giới thiệu (`SplashIntroOverlay`)** sang **`Modal` toàn màn hình native** (`statusBarTranslucent`, `overFullScreen`, `hardwareAccelerated`) — khắc phục triệt để lỗi bị đẩy xuống nửa dưới màn hình trên Android, tăng khoảng trống né thanh điều hướng 3 nút và giữ chuyển cảnh mượt 60fps. |
| **`v1.1.19`** | 29/12/2026 | Tối ưu chuyển cảnh mở app **`SplashIntroOverlay` mượt 60fps** (bỏ phóng to toàn bộ danh sách Home gây khựng GPU, giảm lớp animation/bóng đổ nặng và dời nạp SQLite/mạng về sau `450–650ms` trong lúc màn giới thiệu đang hiện). |
| **`v1.1.18`** | 29/12/2026 | Sửa lỗi bố cục & thời điểm chạy **màn hình giới thiệu chuyển cảnh (`SplashIntroOverlay`)** trên iOS & Android Fabric (cố định kích thước full-screen theo `useWindowDimensions()`, căn giữa tuyệt đối vòng sóng âm vào đúng tâm logo, tách lớp bóng & bo góc, khởi chạy sau `onLayout`). |
| **`v1.1.17`** | 29/12/2026 | Ra mắt bộ **icon logo `VKARA` tối giản mới** tông **Midnight Rose** (`#0B0712` / `#EC4899 → #D946EF`) đồng bộ trên app iOS, Android, favicon, màn hình chờ và website **`vkara.pages.dev`**; thêm **màn hình giới thiệu chuyển cảnh mượt (`1.5s`)** khi mở app. |
| **`v1.1.16`** | 29/12/2026 | Đổi giao diện Tối sang **Midnight Rose** (nền đen-mận `#0B0712`, thẻ `#161020`, điểm nhấn hồng rose `#EC4899 / #F9A8D4` tương phản cao, dịu mắt và sang hơn); giữ nguyên **Pearl Studio** cho chế độ Sáng. |
| **`v1.1.15`** | 29/12/2026 | Lột xác giao diện **Midnight Studio** (Tối) & **Pearl Studio** (Sáng) đồng bộ logo **VKARA** (thẻ bài hát bo mềm, thanh tìm kiếm pill, thanh tab nổi); tăng tốc mở app tức thì nhờ hiển thị trước dữ liệu cục bộ, kiểm tra mạng song song chạy nền, cache SQLite và giới hạn **Bài hát quen thuộc** còn tối đa **6 trang** (120 bài, vẫn tìm đủ toàn bộ kho bài). |
| **`v1.1.14`** | 29/12/2026 | Khắc phục lỗi mở **Brave** trên Android 13+ (`IntentDispatcher`); nâng cấp **Bài hát quen thuộc** hiện toàn bộ bài sắp xếp **A–Z** phân trang 20 bài/trang; ẩn số bài trên nút **Online/Offline**; lọc sạch bài gợi ý lạc đề và tiêu đề rác khi tìm theo lời. |
| **`v1.1.13`** | 29/12/2026 | Hiện thông báo hướng dẫn khi bấm nút cài đặt **Brave** (nhắc cài xong quay lại vKara để tiếp tục) và tự động mở thẳng bài hát đang chọn trong Brave ngay khi người dùng cài xong và quay lại app. |
| **`v1.1.12`** | 29/12/2026 | Thêm nút thông minh **Brave (Không quảng cáo)** ngay dưới nút YouTube (Android tự mở thẳng CH Play, iOS tự mở thẳng App Store nếu chưa cài; đã cài thì tự mở thẳng Brave kèm sẵn YouTube Karaoke); rút gọn thông báo cập nhật trong tab Tác giả. |
| **`v1.1.11`** | 29/12/2026 | Tích hợp nút Micro tìm kiếm bằng giọng nói tiếng Việt (`vi-VN`), tinh chỉnh dòng tác giả gọn 1 hàng ngang (`Designed in Dec 2026 • vKara`), cập nhật mô phỏng tương tác trên `vkara.pages.dev`. |
| **`v1.1.10`** | 29/12/2026 | Đồng bộ tìm kiếm ngầm ngoài kho dữ liệu trên cả iOS và Android (bổ sung cơ chế YouTube dự phòng không cần key), tăng độ ổn định nhận diện mạng Online/Offline trên iPhone. |
| **`v1.1.9`** | 29/12/2026 | Nâng cấp thuật toán tìm kiếm ưu tiên bài hát chính có nhiều lượt xem nhất; thêm nút thả tim tách biệt mục **Gần đây** (tối đa 25 bài) và **Hay hát**; bố cục tải trực tiếp 3 cột trên web. |
| **`v1.1.8`** | 29/12/2026 | Tinh gọn tab **Tác giả & Cập nhật**, gom nút góp ý gọn gàng trong tab Tác giả, ra mắt trang web giới thiệu & tải trực tiếp vKara. |
| **`v1.1.7`** | 29/12/2026 | Thống nhất hộp cập nhật ứng dụng thành 1 khối duy nhất và bổ sung mục gửi đánh giá & góp ý trực tiếp. |
| **`v1.1.6`** | 29/12/2026 | Nâng cấp tìm kiếm ưu tiên Online chuẩn xác, tự lưu ngầm bài đã xem/hát để dùng Offline và thêm tab **Lịch sử**. |
| **`v1.1.5`** | 29/12/2026 | Tự động kiểm tra và báo phiên bản mới khi khởi động ứng dụng; tích hợp tìm kiếm YouTube Data API v3. |
| **`v1.1.4`** | 29/12/2026 | Thêm chấm trạng thái Online/Offline trực tiếp, cơ chế tìm kiếm ngầm mở rộng và chuẩn hóa cấu hình sẵn sàng cho Google Play. |
| **`v1.1.3`** | 29/12/2026 | Hỗ trợ tải và mở trình cài đặt cập nhật Android APK trực tiếp ngay trong ứng dụng. |
| **`v1.1.0 – v1.1.2`** | 28/12/2026 | Bộ biểu tượng & màn hình chờ Neon vKara, tab **Tác giả & Cập nhật** và đồng bộ kho 725 bài hát (Nhạc Việt + Nhạc ngoại lời Việt). |

---

## Tính năng chính
- **Tìm kiếm theo lời không dấu & giọng nói tiếng Việt:** Gõ 3–5 chữ bất kỳ trong điệp khúc hoặc bấm nút **Micro** đọc tên bài/câu hát tiếng Việt để chuyển thành chữ và tra cứu tức thì.
- **Kết hợp Online & Offline thông minh:** Khi có Internet tự động ưu tiên tìm bài hát chính nhiều lượt nghe/xem nhất; khi mất mạng vẫn tra cứu mượt từ kho SQLite FTS5 trong máy (và tự học bài người dùng hay hát).
- **Lịch sử Gần đây & Hay hát tách biệt:** Tự dọn gọn danh sách **Gần đây** (tối đa 25 bài mới nhất) và tách riêng danh sách **Hay hát** theo những bài bạn thả tim.
- **Mở hát Karaoke 1 chạm:** Chọn nhanh beat chuẩn, lọc theo tông Nam / tông Nữ / Bolero / Remix, tự đồng bộ giao diện Sáng / Tối theo điện thoại.

## Cấu trúc thư mục
- `mobile/` — Ứng dụng Android & iOS xây dựng bằng React Native + Expo SDK 58 (TypeScript).
- `docs/` — Trang web giới thiệu & tải ứng dụng (`https://vkara.pages.dev`).
- `functions/` — Cloudflare Pages Functions phục vụ tải trực tiếp bộ cài APK mới nhất cùng tên miền.
- `backend/` — Backend API tùy chọn (`Express` + `SQLite FTS5`).
- `data/` — Bộ dữ liệu bài hát khởi tạo và mẫu CSV.
