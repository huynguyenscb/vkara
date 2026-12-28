# vKara — Ứng dụng iOS tra cứu bài hát karaoke theo lời (Offline + Online)

Ứng dụng iOS xây dựng bằng **React Native (Expo)** kết hợp **Backend API (Node.js + SQLite FTS5)**, thiết kế tối giản chuẩn Apple iOS (tự động Chế độ Sáng / Tối), tập trung hoàn toàn vào việc **nhập 1 đoạn lời bài hát để tìm nhanh tên bài & ca sĩ hát karaoke** (ưu tiên **Nhạc Việt** và **Nhạc ngoại lời Việt**).

## Tính năng chính
- **Tìm kiếm Offline tức thì (`expo-sqlite` + FTS5):** Hỗ trợ gõ **tiếng Việt có dấu, không dấu** và sai lỗi chính tả nhẹ.
- **Tránh rủi ro bản quyền lời bài hát:** Chỉ lưu & lập chỉ mục các câu trích ngắn quen thuộc; giao diện chỉ hiện **đúng 1 dòng gợi ý khớp từ khóa** (tô đậm từ khóa khớp), **không hiển thị toàn bộ lời bài hát**.
- **Tập trung cho Karaoke:** Bấm vào bài hát sẽ mở bảng chi tiết gồm Tên bài (kèm Tên gốc nếu là nhạc ngoại lời Việt), Ca sĩ nổi tiếng, nút **Mở Karaoke trên YouTube**, **Copy tên bài** (1 chạm) và **Lưu tủ bài**.
- **Online Fallback & Đồng bộ Delta Sync:** Nếu kho offline có ít kết quả, app tự động tìm bổ sung trên Backend API và cho phép bấm **Đồng bộ bài hát mới** về máy.

## Cấu trúc thư mục
- `mobile/` — Ứng dụng iOS bằng React Native + Expo (TypeScript).
- `backend/` — Backend API (`Express` + `SQLite FTS5`) phục vụ tìm kiếm mở rộng & đồng bộ.
- `data/` — Bộ dữ liệu mẫu (`songs.seed.json`, `songs.online-extra.json`) và file mẫu CSV (`songs.template.csv`).

## Cách chạy nhanh

### 1. Chạy Backend API
```bash
cd backend
npm install
npm run build
npm start
# Mặc định chạy tại http://0.0.0.0:8787
```

### 2. Chạy thử App trên iPhone (không cần máy Mac)
1. Cài ứng dụng **Expo Go** từ App Store trên iPhone.
2. Chạy lệnh sau trên máy tính cùng mạng Wi-Fi với iPhone:
```bash
cd mobile
npm install
npx expo start
```
3. Quét mã QR bằng Camera iPhone để mở app trực tiếp trong Expo Go.
4. Trong app, bấm nút **Offline** ở góc trên bên phải để nhập địa chỉ Backend (ví dụ `http://<IP-máy-tính>:8787` hoặc URL server đã deploy) rồi bấm **Đồng bộ bài hát mới ngay**.

### 3. Nạp thêm hàng nghìn bài hát từ file Excel / CSV hoặc JSON
Điền danh sách bài hát theo mẫu [`data/songs.template.csv`](data/songs.template.csv) (dùng dấu `|` ngăn cách nhiều ca sĩ hoặc nhiều câu trích ngắn), sau đó chạy:
```bash
cd backend
npm run build
node dist/scripts/import-songs.js ../data/songs.template.csv
```

### 4. Đóng gói file iOS (`.ipa`) lên TestFlight / App Store không cần Mac
Sử dụng **Expo EAS Build**:
```bash
npm install -g eas-cli
cd mobile
eas login
eas build --platform ios
```
