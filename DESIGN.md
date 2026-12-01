# Design System — Muzik

## 1. Visual World: Warm Analog / Hi-Fi Studio

- **Surface Mode:** `Operate` — ưu tiên độ rõ ràng, tính kỷ luật của công cụ nghe nhạc và sự dịu mắt khi mở nhiều giờ liền. Cá tính thương hiệu nằm ở chất liệu bề mặt tối ấm, viền mảnh chính xác, kiểu chữ có nhịp điệu và điểm nhấn ánh sáng ấm kiểu thiết bị hi-fi/phòng thu.
- **Anti-Reference (loại bỏ hoàn toàn):** Không dùng gradient tím–cyan–hồng, không dùng chữ gradient (`background-clip: text`), không dùng glow neon quá đà, không dùng emoji thay cho icon UI (`lucide-react` cho mọi icon), không dùng `transition: all` trên thuộc tính layout.

## 2. Color Tokens (Unified Dark + Light on `<html>`)

Theme được quản lý tập trung bằng class `.dark` / `.light` trên `document.documentElement` (mặc định `dark`), đồng bộ qua `localStorage` (`yt_together_theme`) giữa mọi route.

### Dark Mode (Default — Warm Charcoal Hi-Fi)
| Token | Value | Role |
|-------|-------|------|
| `--bg-canvas` | `#0E0E10` | Nền chính (charcoal ấm, không xanh lạnh) |
| `--bg-surface` | `#161619` | Panel, card, dock, header |
| `--bg-elevated` | `#1F1F24` | Item hover, input, popover, modal |
| `--bg-subtle` | `#27272E` | Badge, pill, track thanh tua |
| `--border-subtle` | `rgba(255, 250, 240, 0.08)` | Viền chia vùng mảnh 1px |
| `--border-strong` | `rgba(255, 250, 240, 0.16)` | Viền focus / active / hover |
| `--text-primary` | `#F5F3EE` | Tiêu đề, chữ chính |
| `--text-secondary` | `#A8A49C` | Metadata, phụ đề, nhãn |
| `--text-muted` | `#75716A` | Placeholder, thời gian phụ |
| `--accent` | `#E87A35` | Warm Amber / Studio Signal (nút chính, bài đang phát, thanh tua) |
| `--accent-hover` | `#F28B49` | Hover accent |
| `--accent-soft` | `rgba(232, 122, 53, 0.14)` | Nền highlight nhẹ cho mục đang chọn/đang phát |
| `--accent-fg` | `#120D0A` | Chữ trên nền `--accent` (contrast > 7:1) |
| `--status-live` | `#34D399` | Trạng thái ON AIR / online |
| `--status-warn` | `#FBBF24` | Tạm dừng / host crown / mention bản thân |
| `--status-danger` | `#F87171` | Xóa, rời phòng, lỗi, phòng khóa |

### Light Mode (Warm Paper / Alabaster)
| Token | Value | Role |
|-------|-------|------|
| `--bg-canvas` | `#F6F4EF` | Nền giấy ấm dịu mắt |
| `--bg-surface` | `#FFFFFF` | Card, panel, header |
| `--bg-elevated` | `#EFECE5` | Input, hover item, control bar |
| `--bg-subtle` | `#E5E0D6` | Badge, pill, track thanh tua |
| `--border-subtle` | `rgba(24, 22, 18, 0.09)` | Viền mảnh 1px |
| `--border-strong` | `rgba(24, 22, 18, 0.18)` | Viền focus / active |
| `--text-primary` | `#191714` | Chữ chính (contrast > 14:1) |
| `--text-secondary` | `#5C574F` | Chữ phụ (contrast > 6:1) |
| `--text-muted` | `#7A746A` | Chữ phụ nhẹ (contrast ≥ 4.5:1) |
| `--accent` | `#C85A17` | Burnt Amber đậm hơn để đạt WCAG AA trên nền sáng |
| `--accent-hover` | `#B04C10` | Hover accent |
| `--accent-soft` | `rgba(200, 90, 23, 0.11)` | Nền highlight nhẹ |
| `--accent-fg` | `#FFFFFF` | Chữ trên nền `--accent` |
| `--status-live` | `#059669` | ON AIR / online |
| `--status-warn` | `#B45309` | Tạm dừng / host / mention |
| `--status-danger` | `#DC2626` | Xóa, rời phòng, lỗi |

## 3. Typography (Vietnamese-First)

- **UI Sans:** `Be Vietnam Pro` (Google Fonts, `subsets: ["latin", "vietnamese"]`) — dấu tiếng Việt rõ nét, cân đối ở mọi kích thước.
- **Mono / Numerals:** `JetBrains Mono` (`subsets: ["latin", "vietnamese"]`) kết hợp `tabular-nums` cho bộ đếm thời gian, mã phòng (`ID`), và lệnh `/play`, `/voteskip`.
- **Scale & Floors:**
  - Body tối thiểu `14px` (`0.875rem`), metadata tối thiểu `12px` (`0.75rem`) — không dùng `9px`/`10px`.
  - Tiêu đề phòng & Sảnh: `18px–24px`, `tracking-tight`, `font-semibold`/`font-bold`.

## 4. Layout Architecture

### A. Sảnh (`/`) — Listening Lounge + Quick Bar
- **Top Bar:** Logo/Brand *Muzik* + chỉ số live gọn (số phòng mở, số người online) | Ô nhập tên hiển thị có label/focus ring rõ + nút chuyển Dark/Light.
- **Quick Bar:** Thanh hành động trực tiếp gồm nút **Tạo phòng mới** (mở modal thuần Tailwind accessible) và ô **Vào nhanh bằng mã phòng** (paste ID + Enter để vào thẳng).
- **Room Grid:** Lưới 1 / 2 / 3 cột thoáng (`gap-4`), card phòng hiển thị rõ tên phòng, Host, số người nghe, trạng thái khóa/công khai và mã phòng dạng mono. Empty state tinh gọn, không dùng icon rung/nháy thừa.

### B. Cổng Vào Phòng (Password & Name Gate)
- Dùng chung bề mặt `--bg-surface` + viền `--border-subtle` (loại bỏ toàn bộ class `glass-*` chết), hỗ trợ đủ Dark & Light.
- Bộ chọn màu avatar có `aria-label`, `aria-pressed`, kích thước tối thiểu `36–40px` và vòng focus rõ ràng.

### C. Phòng Nghe (`/room/[roomId]`) — Stage-First 2 Cột
- **Desktop (`lg:` ≥ 1024px):** Khóa khung vừa viewport (`lg:h-dvh lg:overflow-hidden`) với scroll nội bộ riêng cho từng vùng:
  - **Header gọn (1 hàng):** Tên phòng + mã phòng (bấm copy nhanh) + cụm avatar thành viên online (bấm để mở tab Mọi người) | Thanh tìm kiếm YouTube ở giữa | Cụm nút điều khiển gọn (Đồng bộ, Rạp hát, Tắt đèn, Ẩn/Hiện Video, Dark/Light, Mời bạn bè, Rời phòng) đều có `aria-label` và tooltip rõ ràng.
  - **Cột Trái — Sân khấu (~66%):**
    1. **YoutubePlayer:** Khung 16:9 / tối ưu chiều cao, chế độ Audio-only kiểu đĩa vinyl tối giản + equalizer dùng `transform: scaleY()` (màu Warm Amber), thanh timeline & volume thống nhất với `touch-action: none` và hit area chuẩn.
    2. **Hàng đợi (QueueList):** Nằm ngay bên dưới player, item dùng cấu trúc accessible cho bàn phím, nút thao tác hiển thị rõ khi hover, focus-within hoặc trên touch.
  - **Cột Phải — Side Dock (~34%, ẩn gọn ở Theater Mode):**
    - Thanh Tab sạch gồm **Chat & Lệnh** (kèm badge đếm tin) và **Mọi người** (kèm số lượng online).
    - Nút **Lệnh** mở popover hướng dẫn lệnh thuần Tailwind.
- **Mobile & Tablet (`< 1024px`):**
  - Không khóa `body { overflow: hidden }`.
  - Header rút gọn (Tên phòng + Search + Overflow menu có đủ cả **Đồng bộ lại**).
  - Player ghim gọn phía trên; bên dưới là **Tab Bar** 3 mục (**Hàng đợi** / **Chat** / **Mọi người**) chuyển đổi mượt, chạm thoải mái (touch target ≥ 44px).
- **Chế độ Tắt đèn (Lights Off):** Phóng rộng player tối đa trên nền tối dịu, ẩn header/dock bằng `opacity` & `transform` (không `transition: all`), nút "Bật đèn" nổi gọn góc trên phải.

## 5. Motion, Performance & Accessibility Guardrails

- Chỉ animate `transform`, `opacity`, `background-color`, `border-color` (tuyệt đối không `transition: all` trên `width`/`height`/`max-height`).
- Toàn bộ animation trang trí tôn trọng `@media (prefers-reduced-motion: reduce)`.
- Không còn inline `<style dangerouslySetInnerHTML>` trong component; mọi utility/keyframe nằm gọn trong `globals.css` & `tailwind.config.ts`.
- Gỡ bỏ `intro.js` và `@nextui-org/react` khỏi các màn hình đã redesign, xóa `src/app/page.module.css` và các file `rewrite-*.js` thừa.
