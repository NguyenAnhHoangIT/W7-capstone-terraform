## Section 4 — MH-COST-V — Cost Visibility & Attribution

### 4.1 Tagging Schema áp dụng cho Capstone

| Tag Key        | Giá trị mẫu áp dụng                               | Phạm vi áp dụng      |
| :------------- | :------------------------------------------------ | :------------------- |
| *Project*    | W7Capstone                                      | Toàn bộ tài nguyên   |
| *Team*       | G6                                              | Toàn bộ tài nguyên   |
| *Owner*      | hoang                                           | Toàn bộ tài nguyên   |
| **Environment**| hackathon                                       | Toàn bộ tài nguyên   |

---

### 4.2 Gắn nhãn tài nguyên thực tế (Tagging Verification)

![Tags on S3 Bucket](./images/S3Tag.png)

<sub>Note: Ảnh chụp tab Properties/Tags của S3 Bucket chứa tài liệu bài học, hiển thị đầy đủ bộ 4 Tag key bắt buộc: Project, Team, Owner, và Environment.</sub>

---

### 4.3 AWS Budget Alerts & Cost Anomaly Detection Setup

*Cấu hình ngân sách AWS Budgets:*

![AWS Budgets Config](./images/BudgetAlert.png)

<sub>Note: Ngân sách Budget được thiết lập ở hạn mức $100 USD (cảnh báo ở mức 80% tức $80 USD) gửi cảnh báo về email nhóm thông qua cổng SNS. Trạng thái email đăng ký đã được xác nhận (Confirmed).</sub>

*Cấu hình Cost Anomaly Detection:*

![Cost Anomaly Detection Config](./images/AnomalyDetection.png)

<sub>Note: Monitor cảnh báo chi tiêu bất thường dựa trên thuật toán học máy (ML-based) đã được khởi tạo thành công để phát hiện sớm các sự cố chi phí.</sub>

---

### 4.4 Baseline Cost Breakdown (Theo dõi chi phí Cost Explorer)

*Cost Explorer Ngày 1 EOD:*

![Cost Explorer Day 1](./images/CostDay1.png)

<sub>Note: Ảnh chụp Cost Explorer lọc theo nhãn Team=G6 vào cuối ngày thứ nhất sau khi khởi tạo toàn bộ tài nguyên nền tảng.</sub>

*Cost Explorer Ngày 2 EOD:*

![Cost Explorer Day 2](./images/CostDay2.png)

<sub>Note: Ảnh chụp Cost Explorer vào cuối ngày thứ hai sau khi tích hợp toàn bộ các tính năng AI Bedrock và thiết lập giám sát.</sub>

*Cost Explorer Sáng Thứ Sáu (Pre-Demo):*

![Cost Explorer Friday](./images/CostFriday.png)

<sub>Note: Chi phí cập nhật mới nhất vào sáng Thứ Sáu trước giờ thuyết trình dự án Capstone, cam kết nằm dưới hạn mức $100 USD.</sub>
