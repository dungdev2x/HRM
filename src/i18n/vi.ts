/**
 * Tu dien tieng Viet (ngon ngu goc). Moi khoa o day phai co trong en.ts (kiem tra boi kieu Dictionary).
 * Bien noi suy dang {ten}.
 */
export const vi = {
  // Chung
  'common.all': 'Tất cả',
  'common.save': 'Lưu',
  'common.saving': 'Đang lưu...',
  'common.cancel': 'Hủy',
  'common.close': 'Đóng',
  'common.delete': 'Xóa',
  'common.edit': 'Sửa',
  'common.view': 'Xem',
  'common.yes': 'Có',
  'common.no': 'Không',
  'common.confirm_delete': 'Bạn chắc chắn muốn xóa?',
  'common.approve': 'Duyệt',
  'common.reject': 'Từ chối',
  'common.confirm_approve': 'Phê duyệt yêu cầu này?',
  'common.reject_reason': 'Lý do từ chối:',
  'common.enter_content': 'Vui lòng nhập nội dung',
  'common.loading': 'Đang tải...',
  'common.no_data': 'Không có dữ liệu',
  'common.saved': 'Đã lưu thành công',

  // Bo loc / bang / phan trang
  'filter.apply': 'Lọc',
  'filter.clear': 'Xóa lọc',
  'filter.keyword': 'Nhập từ khóa...',
  'pagination.summary': 'Tổng {total} bản ghi · Trang {page}/{pages}',
  'select.placeholder': '-- Chọn --',
  'select.no_results': 'Không tìm thấy kết quả',
  'select.narrow': 'Gõ thêm để thu hẹp ({count} kết quả)',
  'upload.uploading': 'Đang tải lên...',
  'upload.view': 'Xem file đã tải',
  'upload.remove': 'Gỡ',
  'upload.failed': 'Tải file thất bại',

  // Khung ung dung
  'shell.main_menu': 'Menu chính',
  'shell.close_menu': 'Đóng menu',
  'shell.expand_menu': 'Mở rộng menu',
  'shell.collapse_menu': 'Thu gọn menu',
  'shell.notifications': 'Thông báo',
  'shell.unread': '{count} chưa đọc',
  'shell.my_profile': 'Hồ sơ của tôi',
  'shell.logout': 'Đăng xuất',
  'shell.help': 'Hướng dẫn sử dụng',
  'shell.help_page': 'Trang trợ giúp',

  // Tuy chon giao dien
  'prefs.title': 'Giao diện & ngôn ngữ',
  'prefs.theme': 'Chế độ',
  'prefs.theme.light': 'Sáng',
  'prefs.theme.dark': 'Tối',
  'prefs.theme.system': 'Theo hệ thống',
  'prefs.language': 'Ngôn ngữ',
  'prefs.locked': 'Quản trị viên đã cố định thiết lập này',

  // Trang cau hinh giao dien
  'appearance.title': 'Cấu hình giao diện',
  'appearance.description': 'Thiết lập chế độ sáng / tối, màu chủ đạo, ngôn ngữ mặc định cho toàn hệ thống',
  'appearance.theme_section': 'Chế độ giao diện',
  'appearance.default_theme': 'Chế độ mặc định',
  'appearance.default_theme_help': '“Theo hệ thống” tự chuyển sáng / tối theo cài đặt của máy tính hoặc điện thoại người dùng.',
  'appearance.allow_user_theme': 'Cho phép mỗi người dùng tự chọn chế độ',
  'appearance.brand_section': 'Màu chủ đạo',
  'appearance.locale_section': 'Ngôn ngữ',
  'appearance.default_locale': 'Ngôn ngữ mặc định',
  'appearance.allow_user_locale': 'Cho phép mỗi người dùng tự chọn ngôn ngữ',
  'appearance.app_name': 'Tên ứng dụng',
  'appearance.preview': 'Xem trước',
  'appearance.saved': 'Đã lưu cấu hình giao diện',
  'appearance.locale_note': 'Bản tiếng Anh hiện áp dụng cho khung giao diện, menu, tiêu đề bảng điều khiển và các thành phần dùng chung (bộ lọc, bảng, form, nút); nội dung chi tiết của từng trang vẫn hiển thị tiếng Việt.',

  // Bang dieu khien
  'dash.hello': 'Xin chào, {name}',
  'dash.today': '{role} · Hôm nay là {date}',
  'dash.no_employee': 'Tài khoản chưa liên kết hồ sơ nhân viên nên không dùng được chấm công và các chức năng tự phục vụ.',
  'dash.mine': 'Của tôi',
  'dash.news': 'Thông báo mới',
  'dash.see_all': 'Xem tất cả',
  'dash.no_news': 'Chưa có thông báo',
  'dash.team': 'Nhóm của tôi',
  'dash.team_desc': 'Nhân viên cấp dưới trực tiếp và thuộc phòng ban bạn quản lý',
  'dash.hr': 'Nhân sự',
  'dash.hr_desc': 'Tình hình nhân sự và các việc cần xử lý',
  'dash.finance': 'Lương & tài chính',
  'dash.analytics': 'Phân tích nhân sự',
  'dash.analytics_desc': 'Cơ cấu nhân sự, biến động, nghỉ phép, chi phí lương và đào tạo',
  'dash.admin': 'Quản trị hệ thống',
  'dash.admin_desc': 'Theo dõi tài khoản, hoạt động và xu hướng toàn hệ thống',
} as const;

export type MessageKey = keyof typeof vi;
export type Dictionary = Record<MessageKey, string>;
