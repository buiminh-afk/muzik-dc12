# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Nhóm bạn thân và team nhỏ nghe nhạc YouTube cùng nhau trong lúc làm việc, học tập hoặc thư giãn buổi tối. Người dùng thường mở Muzik ở màn hình phụ, tab nền, hoặc trên điện thoại để vừa nghe chung vừa thêm bài và trò chuyện nhanh.

## Product Purpose

Muzik (YouTube Together) cung cấp phòng nghe nhạc YouTube đồng bộ thời gian thực không cần đăng nhập phức tạp: tạo phòng hoặc vào bằng mã/link, cùng quản lý hàng đợi phát nhạc, đồng bộ tiến độ phát theo chủ phòng, bỏ phiếu chuyển bài và trò chuyện/dùng lệnh ngay trong phòng. Thành công nghĩa là vào phòng trong vài giây, giữ đồng bộ ổn định, dễ theo dõi bài đang phát và ít gây mỏi mắt khi mở suốt nhiều giờ.

## Positioning

Không gian nghe nhạc chung gọn nhẹ, mở trực tiếp trên trình duyệt (desktop & mobile), tập trung vào trải nghiệm nghe cùng nhau ít xao nhãng (hỗ trợ cả chế độ video, audio-only, rạp hát và tắt đèn) thay vì một mạng xã hội ồn ào.

## Operating Context

- **Sảnh (`/`):** Xem các phòng đang hoạt động qua Supabase Presence, lọc phòng, đặt tên hiển thị, tạo phòng mới (công khai hoặc có mật khẩu) hoặc vào nhanh bằng mã phòng.
- **Cổng vào phòng:** Xác thực mật khẩu (nếu phòng riêng tư) và chọn tên hiển thị + màu nhận diện khi người dùng mở trực tiếp link phòng.
- **Phòng nghe (`/room/[roomId]`):** Tìm kiếm video YouTube và thêm vào hàng đợi, phát/tạm dừng/tua đồng bộ (chủ phòng), chuyển chế độ Video/Audio-only, Rạp hát, Tắt đèn, Đồng bộ thủ công, quản lý hàng đợi (phát ngay, đưa lên tiếp theo, xóa), trò chuyện thời gian thực với `@mention`, lệnh `/play`, `/voteskip`, `/pause`, `/resume`, `/clear`, `/queue`, `/help` và thả reaction.

## Capabilities and Constraints

- **Stack hiện tại:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 3, Supabase Realtime & DB, `lucide-react`.
- **Ràng buộc UI đã chốt:** Tối giản tối đa phụ thuộc UI — sử dụng **Tailwind CSS thuần + CSS semantic tokens** cho toàn bộ giao diện (không phụ thuộc `@nextui-org/react` ở UI mới); loại bỏ hoàn toàn `intro.js` để giảm kích thước bundle.
- **Bắt buộc bảo toàn:** Toàn bộ logic đồng bộ realtime (`useRoomSync`, `useQueue`, `useChatCommands`), YouTube IFrame API & đồng bộ timeline/audio mode, cơ chế xác thực mật khẩu phòng và dọn phòng lobby.
- **Ngôn ngữ giao diện:** Tiếng Việt (`lang="vi"`).

## Brand Commitments

- **Tên sản phẩm:** Muzik (YouTube Together).
- **Giọng điệu:** Thân thiện, ngắn gọn, tự nhiên bằng tiếng Việt; không dùng ngôn từ tiếp thị sáo rỗng.

## Product Principles

1. **Vào phòng không ma sát:** Tạo phòng hoặc nhập mã phòng để vào nghe chung chỉ trong vài thao tác.
2. **Dịu mắt cho phiên nghe dài:** Giao diện ưu tiên sự tập trung và thoải mái thị giác khi mở nhiều giờ liền cạnh cửa sổ làm việc.
3. **Sân khấu là trung tâm, tương tác gọn gàng:** Trình phát và hàng đợi luôn dễ kiểm soát; chat và danh sách thành viên hỗ trợ mà không lấn át.
4. **Hoạt động trọn vẹn trên cả desktop lẫn mobile:** Mọi thao tác chính (nghe, tua, quản lý hàng đợi, chat, đồng bộ) đều dùng mượt bằng chuột, bàn phím và cảm ứng.

## Accessibility & Inclusion

- Đạt chuẩn WCAG 2.1 AA về độ tương phản (≥ 4.5:1 cho chữ thường, ≥ 3:1 cho chữ lớn/UI control) trên cả chế độ Tối và Sáng.
- Hỗ trợ đầy đủ điều hướng bàn phím, focus ring rõ ràng, `aria-label` cho mọi nút chỉ có icon, `aria-live` cho thông báo Toast và tôn trọng `prefers-reduced-motion`.
- Touch target tối thiểu 40–44px trên màn hình cảm ứng; không có thao tác quan trọng nào bị ẩn chỉ hiện khi hover.
