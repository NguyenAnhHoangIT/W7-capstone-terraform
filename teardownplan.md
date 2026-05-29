

## 📝 Các bước thực hiện chi tiết trên AWS Console

### Bước 1: CloudFront & Route 53 (Hạ tầng mạng ngoài)
1. **CloudFront CDN:**
   * Vào **CloudFront Console** ➡️ Chọn Distribution của dự án.
   * Bấm **Disable** (Chờ khoảng 3-5 phút để trạng thái chuyển sang disabled).
   * Sau khi đã Disable thành công, chọn Distribution đó và bấm **Delete**.
2. **Route 53 DNS (Nếu có cấu hình tên miền riêng):**
   * Vào **Route 53 Console** ➡️ Chọn **Hosted Zones** ➡️ Chọn tên miền của bạn.
   * Chọn các bản ghi `A` hoặc `CNAME` trỏ về CloudFront CDN và bấm **Delete Record** (Lưu ý: Không xóa các bản ghi `NS` và `SOA` mặc định).

### Bước 2: API Gateway
* Vào **API Gateway Console**.
* Tìm API có tên `W7Capstone-http-api` (hoặc tên tương ứng).
* Chọn API này, bấm **Actions** ➡️ Chọn **Delete** và xác nhận.

### Bước 3: Cognito User Pool
* Vào **Cognito Console** ➡️ Chọn **User Pools**.
* Chọn pool `W7Capstone-user-pool` (hoặc tên tương ứng).
* Chọn tab **App Integration** ➡️ Cuộn xuống dưới cùng xóa các **App Clients** trước.
* Quay trở lại màn hình chính của User Pool và bấm nút **Delete User Pool**.

### Bước 4: Xóa 3 Lambda Functions (Cực kỳ quan trọng!)
> [!WARNING]
> **BẮT BUỘC PHẢI XÓA LAMBDA TRƯỚC VPC!**
> Khi chạy trong Private Subnet, Lambda sẽ tạo ra các Network Interface (ENI) kết nối trực tiếp vào mạng ảo. Nếu bạn không xóa Lambda trước, các ENI này sẽ bị treo và AWS sẽ khóa chặt không cho phép bạn xóa Subnet/VPC.

1. **Xóa Function:**
   * Vào **Lambda Console** ➡️ Chọn lần lượt 3 functions: `W7Capstone-chatbot`, `W7Capstone-quiz`, `W7Capstone-extractor`.
   * Bấm **Actions** ➡️ Chọn **Delete**.
2. **Xóa IAM Roles liên quan:**
   * Vào **IAM Console** ➡️ Chọn **Roles**.
   * Tìm và xóa các Role: `W7Capstone-chatbot-role`, `W7Capstone-quiz-role`, `W7Capstone-extractor-role`.

### Bước 5: Làm rỗng và Xóa 3 S3 Buckets
> [!CAUTION]
> AWS không cho phép xóa một Bucket S3 nếu bên trong nó vẫn còn chứa tệp tin.

* Vào **S3 Console** ➡️ Đối với mỗi bucket (`w7capstone-fe-host-*`, `w7capstone-raw-uploads-*`, `w7capstone-vector-store-*`):
  1. Tích chọn Bucket ➡️ Bấm nút **Empty** (Làm rỗng) ➡️ Nhập `permanently delete` để xác nhận xóa sạch file thô và file RAG bên trong.
  2. Sau khi đã làm rỗng, tích chọn lại Bucket đó ➡️ Bấm nút **Delete** (Xóa) ➡️ Nhập tên bucket để xác nhận xóa vĩnh viễn.

### Bước 6: Xóa 4 DynamoDB Tables
* Vào **DynamoDB Console** ➡️ Chọn **Tables** ở thanh menu trái.
* Tích chọn lần lượt 4 bảng: `W7Capstone-chat-history`, `W7Capstone-quiz-rooms`, `W7Capstone-quiz-questions`, `W7Capstone-document-context`.
* Bấm nút **Delete** và gõ `delete` để xác nhận xóa toàn bộ database.

### Bước 7: Xóa AWS Secrets Manager
* Vào **Secrets Manager Console** ➡️ Chọn secret `W7Capstone-db-secrets`.
* Bấm **Actions** ➡️ Chọn **Delete secret**.
* Tích chọn **Force deletion without recovery** (Xóa ngay lập tức không khôi phục) để giải phóng tài nguyên lập tức, hoặc chọn thời gian chờ tối thiểu 7 ngày nếu AWS bắt buộc.

### Bước 8: Xóa các VPC Endpoints nội bộ
* Vào **VPC Console** ➡️ Chọn mục **Endpoints** ở menu trái.
* Tích chọn toàn bộ 5 cổng Endpoints của dự án (`s3`, `dynamodb`, `bedrock-runtime`, `bedrock-agent-runtime`, `secretsmanager`).
* Bấm **Actions** ➡️ **Delete VPC endpoints** và xác nhận. *(Việc này giúp giải phóng hoàn toàn các card mạng nội bộ đang gắn vào private subnet).*

### Bước 9: Xóa hoàn toàn hạ tầng mạng VPC
Khi các card mạng ảo của Lambda và Endpoints đã được giải phóng hoàn toàn ở các bước trên, bạn có thể xóa sạch VPC một cách dễ dàng:

1. **Xóa Internet Gateway:**
   * Vào **VPC Console** ➡️ Chọn mục **Internet Gateways**.
   * Tích chọn Internet Gateway của dự án ➡️ Bấm **Actions** ➡️ Chọn **Detach from VPC** (Ngắt kết nối).
   * Sau khi ngắt kết nối xong, chọn lại và bấm **Actions** ➡️ **Delete Internet gateway**.
2. **Xóa Security Groups (Nhóm bảo mật):**
   * Vào mục **Security Groups** ➡️ Xóa các group tự tạo của dự án (Giữ lại group `default` mặc định của AWS).
3. **Xóa VPC:**
   * Vào mục **Your VPCs**.
   * Tích chọn VPC của dự án (ví dụ: `W7Capstone-vpc`).
   * Bấm **Actions** ➡️ Chọn **Delete VPC**.
   * *AWS sẽ tự động dọn dẹp toàn bộ Private Subnet, Public Subnets, Route Tables và Route Associations liên quan đi kèm mà không gặp bất kỳ lỗi cản trở nào!*

---

✨ **Hoàn tất!** Tài khoản AWS của bạn đã được dọn dẹp sạch sẽ hoàn toàn 100%, bảo mật tuyệt đối và không phát sinh bất kỳ hóa đơn bất ngờ nào! ✨
