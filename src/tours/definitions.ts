import type { TourDefinition } from './types';

/**
 * DANH SACH TOUR HUONG DAN
 * - Tour hien voi nguoi dung khi thoa `requires` (theo QUYEN, nen vai tro tuy chinh cung tu nhan tour phu hop).
 * - target: gia tri data-tour. Cac moc dung chung co tren moi trang:
 *     sidebar, topbar-toggle, topbar-bell, topbar-user, topbar-help, section-tabs,
 *     page-title, page-actions, filter-bar, data-table, export-buttons
 *   Neu khong tim thay phan tu, buoc hien o giua man hinh.
 */
export const TOURS: TourDefinition[] = [
  {
    key: 'getting-started',
    title: 'Làm quen với hệ thống',
    description: 'Bố cục màn hình, menu, thông báo, tài khoản và cách xem lại hướng dẫn.',
    audience: 'Mọi người dùng',
    steps: [
      {
        path: '/',
        title: 'Chào mừng bạn đến với HRM 👋',
        body: 'Hướng dẫn ngắn này giới thiệu bố cục chung của hệ thống. Bạn có thể bỏ qua bất cứ lúc nào và xem lại trong menu Trợ giúp (biểu tượng dấu hỏi).',
      },
      {
        target: 'sidebar',
        placement: 'right',
        title: 'Menu chính',
        body: 'Các chức năng được nhóm theo nghiệp vụ. Bạn chỉ thấy những mục mình có quyền sử dụng.',
      },
      {
        target: 'topbar-toggle',
        placement: 'bottom',
        title: 'Thu gọn menu',
        body: 'Bấm để thu menu thành dạng biểu tượng, có thêm chỗ cho nội dung. Rê chuột vào biểu tượng để xem tên trang. Trên điện thoại, nút này mở menu.',
      },
      {
        target: 'section-tabs',
        placement: 'bottom',
        title: 'Các trang liên quan',
        body: 'Mỗi mục trong menu có thể gồm nhiều trang liên quan, chuyển qua lại bằng các tab này.',
      },
      {
        target: 'topbar-bell',
        placement: 'bottom',
        title: 'Thông báo',
        body: 'Nhận thông báo khi đơn được duyệt, có việc cần bạn xử lý hoặc có tin mới. Số màu đỏ là số thông báo chưa đọc.',
      },
      {
        target: 'topbar-user',
        placement: 'bottom',
        title: 'Tài khoản của bạn',
        body: 'Xem hồ sơ, đổi mật khẩu, bật xác thực 2 bước và đăng xuất tại đây.',
      },
      {
        target: 'topbar-help',
        placement: 'bottom',
        title: 'Trợ giúp',
        body: 'Mở lại các hướng dẫn dành cho vai trò của bạn bất cứ lúc nào.',
      },
    ],
  },
  {
    key: 'employee-self-service',
    title: 'Tự phục vụ của nhân viên',
    description: 'Chấm công, xin nghỉ phép, đăng ký tăng ca, xem phiếu lương và cập nhật hồ sơ.',
    audience: 'Nhân viên',
    requiresEmployee: true,
    requires: [{ module: 'leave' }],
    steps: [
      {
        path: '/',
        target: 'dashboard-checkin',
        placement: 'bottom',
        title: 'Chấm công hằng ngày',
        body: 'Bấm "Chấm công vào" khi bắt đầu và "Chấm công ra" khi kết thúc ngày làm việc. Hệ thống tự tính đi muộn, về sớm và số công.',
      },
      {
        target: 'dashboard-my-kpis',
        placement: 'bottom',
        title: 'Số liệu của bạn',
        body: 'Công tháng này, số lần đi muộn, phép năm còn lại, đơn đang chờ duyệt và thực lĩnh kỳ gần nhất. Bấm vào thẻ để xem chi tiết.',
      },
      {
        path: '/attendance',
        target: 'data-table',
        title: 'Lịch sử chấm công',
        body: 'Xem giờ vào/ra từng ngày. Nếu quên chấm công hoặc có sai sót, vào tab "Giải trình công" để gửi đề nghị sửa.',
      },
      {
        path: '/leave',
        target: 'page-actions',
        placement: 'bottom',
        title: 'Xin nghỉ phép',
        body: 'Bấm "Tạo đơn" để xin nghỉ (có thể nghỉ nửa ngày). Hệ thống tự trừ ngày nghỉ cuối tuần, ngày lễ và kiểm tra quỹ phép còn lại. Đơn được gửi tới người duyệt theo luồng phê duyệt.',
      },
      {
        path: '/leave/calendar',
        target: 'page-title',
        title: 'Lịch nghỉ',
        body: 'Xem ai trong nhóm đang nghỉ hoặc đi công tác để chủ động sắp xếp công việc.',
      },
      {
        path: '/overtime',
        target: 'page-actions',
        title: 'Đăng ký làm thêm giờ',
        body: 'Đăng ký tăng ca trước khi làm. Tăng ca được duyệt sẽ tự động tính vào lương (hoặc quy đổi thành ngày nghỉ bù nếu bạn chọn).',
      },
      {
        path: '/payroll/my-payslips',
        target: 'data-table',
        title: 'Phiếu lương của tôi',
        body: 'Xem chi tiết từng khoản thu nhập, bảo hiểm, thuế và tải phiếu lương PDF sau khi kỳ lương được duyệt.',
      },
      {
        path: '/profile-requests',
        target: 'page-actions',
        title: 'Cập nhật thông tin cá nhân',
        body: 'Đổi số điện thoại, địa chỉ, tài khoản ngân hàng, người phụ thuộc... bằng cách gửi đề nghị. Phòng Nhân sự duyệt xong thông tin sẽ được cập nhật.',
      },
      {
        path: '/engagement',
        target: 'page-actions',
        title: 'Ghi nhận đồng nghiệp',
        body: 'Gửi lời cảm ơn tới đồng nghiệp, trả lời khảo sát và gửi góp ý ẩn danh trong mục Gắn kết nhân viên.',
      },
    ],
  },
  {
    key: 'manager-approvals',
    title: 'Quản lý nhóm & phê duyệt',
    description: 'Hộp duyệt tập trung, theo dõi nhóm, lịch nghỉ và đánh giá thử việc, hiệu suất.',
    audience: 'Trưởng nhóm / Trưởng phòng',
    requires: [{ module: 'leave', action: 'approve' }],
    steps: [
      {
        path: '/approvals',
        target: 'page-title',
        title: 'Hộp duyệt',
        body: 'Mọi đơn đang chờ bạn duyệt (nghỉ phép, tăng ca, giải trình công, chi phí, công tác, nghỉ việc...) được gom về một nơi. Có thể chọn nhiều đơn để duyệt cùng lúc.',
      },
      {
        target: 'data-table',
        title: 'Duyệt hoặc từ chối',
        body: 'Mở đơn để xem chi tiết và các bước duyệt. Từ chối bắt buộc nhập lý do. Khi vắng mặt, bạn có thể ủy quyền duyệt cho người khác.',
      },
      {
        path: '/',
        target: 'page-title',
        title: 'Theo dõi nhóm trên bảng điều khiển',
        body: 'Khối "Nhóm của tôi" cho biết số người có mặt hôm nay, ai đang nghỉ, số lượt đi muộn và số đơn đang chờ bạn.',
      },
      {
        path: '/leave/calendar',
        target: 'page-title',
        title: 'Lịch nghỉ của nhóm',
        body: 'Nhìn nhanh lịch nghỉ phép và công tác của cả nhóm theo tháng trước khi duyệt đơn mới.',
      },
      {
        path: '/onboarding/probation',
        target: 'page-title',
        title: 'Đánh giá thử việc',
        body: 'Khi nhân viên mới sắp hết thử việc, bạn nhận phiếu đánh giá: chấm điểm theo tiêu chí và đề xuất đạt / gia hạn / không đạt để Nhân sự quyết định.',
      },
      {
        path: '/performance',
        target: 'page-title',
        title: 'Đánh giá hiệu suất',
        body: 'Giao mục tiêu KPI và đánh giá nhân viên cấp dưới theo từng kỳ đánh giá.',
      },
    ],
  },
  {
    key: 'hr-operations',
    title: 'Nghiệp vụ nhân sự',
    description: 'Hồ sơ, nhập dữ liệu, hợp đồng, tiếp nhận nhân viên mới, bảng công, quỹ phép, tuyển dụng.',
    audience: 'Phòng Nhân sự',
    requires: [{ module: 'employees', action: 'manage' }],
    steps: [
      {
        path: '/employees',
        target: 'page-actions',
        title: 'Hồ sơ nhân viên',
        body: 'Thêm nhân viên mới, xuất danh sách ra Excel/PDF. Mã nhân viên tự sinh; khi đổi phòng ban, chức vụ, lương hệ thống tự ghi quá trình công tác.',
      },
      {
        target: 'filter-bar',
        title: 'Tìm kiếm & lọc',
        body: 'Lọc theo phòng ban, chức vụ, trạng thái... File xuất Excel/PDF luôn theo đúng bộ lọc đang chọn.',
      },
      {
        path: '/imports',
        target: 'page-title',
        title: 'Nhập dữ liệu từ Excel',
        body: 'Tải file mẫu, điền dữ liệu nhân viên / chấm công / phụ cấp rồi tải lên. Hệ thống kiểm tra từng dòng và cho xem trước khi ghi.',
      },
      {
        path: '/contracts/templates',
        target: 'page-title',
        title: 'Mẫu hợp đồng & văn bản',
        body: 'Soạn mẫu với các trường tự điền như {{employee.full_name}}, tạo hợp đồng cho nhân viên, xuất Word/PDF và gửi ký điện tử.',
      },
      {
        path: '/onboarding',
        target: 'page-title',
        title: 'Tiếp nhận & nghỉ việc',
        body: 'Nhân viên mới tự động có checklist tiếp nhận (cấp tài khoản, thiết bị, đào tạo hội nhập...). Khi nghỉ việc có checklist bàn giao, thu hồi tài sản.',
      },
      {
        path: '/attendance/summary',
        target: 'page-actions',
        title: 'Bảng công tháng & khóa công',
        body: 'Tổng hợp công theo tháng. Sau khi chốt công để tính lương, hãy khóa tháng để không ai sửa chấm công của tháng đó nữa.',
      },
      {
        path: '/leave/balances',
        target: 'page-actions',
        title: 'Quỹ phép',
        body: 'Khởi tạo quỹ phép năm (tự cộng thâm niên, chuyển phép năm cũ) và điều chỉnh quỹ phép từng người.',
      },
      {
        path: '/recruitment',
        target: 'page-title',
        title: 'Tuyển dụng',
        body: 'Đăng tin, quản lý ứng viên theo từng vòng, đặt lịch phỏng vấn và chuyển ứng viên trúng tuyển thành hồ sơ nhân viên.',
      },
    ],
  },
  {
    key: 'payroll-flow',
    title: 'Quy trình tính lương',
    description: 'Tạo kỳ lương, tính, điều chỉnh, duyệt, chi trả, phiếu lương, thưởng và báo cáo thuế/BHXH.',
    audience: 'Kế toán / Nhân sự phụ trách lương',
    requires: [{ module: 'payroll', action: 'manage' }],
    steps: [
      {
        path: '/payroll',
        target: 'page-actions',
        title: '1. Tạo kỳ lương',
        body: 'Mỗi tháng tạo một kỳ lương. Số ngày công chuẩn tự tính theo lịch làm việc và ngày lễ.',
      },
      {
        target: 'data-table',
        title: '2. Tính → Duyệt → Chi trả',
        body: 'Vào kỳ lương, bấm "Tính lương": hệ thống tự lấy chấm công, nghỉ phép, tăng ca, phụ cấp, thưởng/phạt, tạm ứng, bảo hiểm và thuế TNCN. Thêm điều chỉnh thủ công nếu cần, rồi duyệt và xác nhận chi trả.',
      },
      {
        path: '/payroll/salary-grades',
        target: 'page-title',
        title: 'Thang bảng lương',
        body: 'Quản lý ngạch / bậc lương và áp dụng hàng loạt cho nhân viên.',
      },
      {
        path: '/payroll/bonuses',
        target: 'page-title',
        title: 'Thưởng & hoa hồng',
        body: 'Tạo đợt thưởng tháng 13, thưởng theo KPI hoặc hoa hồng; đợt đã duyệt sẽ tự vào kỳ lương được chọn.',
      },
      {
        path: '/payroll/allowances/employees',
        target: 'page-title',
        title: 'Phụ cấp',
        body: 'Cấu hình loại phụ cấp (chịu thuế, mức miễn thuế, đóng bảo hiểm) và phụ cấp của từng nhân viên.',
      },
      {
        path: '/payroll/tax-finalization',
        target: 'page-title',
        title: 'Quyết toán thuế & báo cáo BHXH',
        body: 'Tổng hợp thuế TNCN cả năm để quyết toán, và báo cáo tăng/giảm lao động đóng BHXH (tab bên cạnh). Đây là số liệu tham khảo, cần đối chiếu mẫu biểu chính thức.',
      },
    ],
  },
  {
    key: 'finance-flow',
    title: 'Tài chính & chi phí',
    description: 'Duyệt và thanh toán đề nghị chi phí, tạm ứng, sổ thu chi và ngân sách phòng ban.',
    audience: 'Kế toán',
    requires: [{ module: 'finance', action: 'manage' }],
    steps: [
      {
        path: '/finance',
        target: 'page-title',
        title: 'Tổng quan tài chính',
        body: 'Thu chi theo tháng, theo danh mục và theo phòng ban trong năm.',
      },
      {
        path: '/finance/expense-claims',
        target: 'data-table',
        title: 'Đề nghị thanh toán',
        body: 'Nhân viên gửi chi phí kèm chứng từ. Sau khi duyệt, bấm "Ghi nhận thanh toán" để tự tạo phiếu chi trong sổ thu chi.',
      },
      {
        path: '/finance/advances',
        target: 'data-table',
        title: 'Tạm ứng lương',
        body: 'Tạm ứng được duyệt sẽ tự khấu trừ vào kỳ lương kế tiếp.',
      },
      {
        path: '/finance/budgets',
        target: 'data-table',
        title: 'Ngân sách phòng ban',
        body: 'Theo dõi % ngân sách đã dùng; dòng màu đỏ là đã vượt ngân sách.',
      },
    ],
  },
  {
    key: 'reports',
    title: 'Báo cáo & phân tích',
    description: 'Biểu đồ phân tích trên bảng điều khiển, xuất Excel/PDF và tự tạo báo cáo.',
    audience: 'Quản lý, Nhân sự, Kế toán',
    requires: [{ module: 'reports' }],
    steps: [
      {
        path: '/',
        target: 'page-title',
        title: 'Phân tích trên bảng điều khiển',
        body: 'Kéo xuống phần "Phân tích nhân sự": cơ cấu nhân sự, biến động, chi phí lương, nghỉ phép. Rê chuột lên biểu đồ để xem số liệu chi tiết.',
      },
      {
        path: '/reports',
        target: 'page-actions',
        title: 'Báo cáo tùy chỉnh',
        body: 'Chọn nguồn dữ liệu, các cột và bộ lọc để tạo báo cáo riêng, lưu lại dùng nhiều lần hoặc chia sẻ cho đồng nghiệp.',
      },
      {
        path: '/employees',
        target: 'export-buttons',
        title: 'Xuất Excel / PDF',
        body: 'Hầu hết các danh sách có nút xuất Excel và PDF, theo đúng bộ lọc bạn đang xem.',
      },
    ],
  },
  {
    key: 'admin-setup',
    title: 'Quản trị hệ thống',
    description: 'Người dùng, phân quyền, luồng phê duyệt, tác vụ tự động, email, nhật ký và cấu hình.',
    audience: 'Quản trị hệ thống',
    requires: [{ module: 'users', action: 'manage' }],
    steps: [
      {
        path: '/users',
        target: 'page-actions',
        title: 'Người dùng',
        body: 'Tạo tài khoản, gán vai trò và liên kết hồ sơ nhân viên (bắt buộc để dùng chức năng tự phục vụ). Có thể khóa tài khoản hoặc buộc đăng xuất.',
      },
      {
        path: '/roles',
        target: 'page-title',
        title: 'Phân quyền',
        body: 'Mỗi vai trò có ma trận quyền: Truy cập, Xem toàn bộ, Duyệt cấp dưới, Quản lý. Thay đổi có hiệu lực ngay.',
      },
      {
        path: '/approvals/workflows',
        target: 'page-title',
        title: 'Luồng phê duyệt',
        body: 'Cấu hình duyệt nhiều cấp cho từng loại đơn (vd nghỉ trên 3 ngày: Quản lý → Nhân sự), có điều kiện theo số ngày / số tiền.',
      },
      {
        path: '/system/jobs',
        target: 'page-title',
        title: 'Tác vụ tự động',
        body: 'Các tác vụ chạy định kỳ: gửi email, đánh dấu hợp đồng hết hạn, nhắc thử việc, chuyển phép năm mới... Có thể chạy ngay bằng tay và xem lịch sử.',
      },
      {
        path: '/system/emails',
        target: 'page-title',
        title: 'Email hệ thống',
        body: 'Theo dõi email đã gửi / lỗi. Cấu hình SMTP trong file .env để gửi email thật.',
      },
      {
        path: '/audit-logs',
        target: 'data-table',
        title: 'Nhật ký hệ thống',
        body: 'Mọi thao tác quan trọng (đăng nhập, tạo, sửa, xóa, duyệt, phân quyền) đều được ghi lại.',
      },
      {
        path: '/settings',
        target: 'page-title',
        title: 'Cấu hình',
        body: 'Thông tin công ty, tham số lương - bảo hiểm - thuế, bảo mật đăng nhập, nhắc việc... Hãy đối chiếu các tham số lương với quy định hiện hành.',
      },
    ],
  },
];
