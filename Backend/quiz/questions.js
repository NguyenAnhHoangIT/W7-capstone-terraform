// Default seed questions representing dynamic difficulties (easy, medium, hard)
const DEFAULT_QUESTIONS = [
  {
    questionId: "q1",
    text: "AWS EC2 là viết tắt của từ gì?",
    options: ["Elastic Compute Cloud", "Elastic Container Cloud", "Elastic Core Cloud", "Elastic Cloud Compute"],
    answer: 0,
    difficulty: "easy"
  },
  {
    questionId: "q2",
    text: "Dịch vụ NoSQL quản lý hoàn toàn tối ưu nhất trên AWS là?",
    options: ["RDS", "Redshift", "DynamoDB", "Aurora"],
    answer: 2,
    difficulty: "easy"
  },
  {
    questionId: "q3",
    text: "Bảo mật mạng mức Subnet trong AWS VPC sử dụng thành phần nào?",
    options: ["Security Group", "Network ACL (NACL)", "Route Table", "NAT Gateway"],
    answer: 1,
    difficulty: "medium"
  },
  {
    questionId: "q4",
    text: "Dịch vụ serverless compute nổi tiếng nhất của AWS là gì?",
    options: ["EC2", "Fargate", "Lambda", "Beanstalk"],
    answer: 2,
    difficulty: "easy"
  },
  {
    questionId: "q5",
    text: "Dịch vụ nào của AWS cung cấp khả năng lưu trữ đối tượng không giới hạn, độ bền cao?",
    options: ["EBS", "EFS", "S3", "Glacier Deep Archive"],
    answer: 2,
    difficulty: "easy"
  },
  {
    questionId: "q6",
    text: "Để kết nối API Gateway với Lambda chạy trong VPC private hoàn toàn không đi qua internet, ta dùng dịch vụ gì?",
    options: ["Internet Gateway", "NAT Gateway", "VPC Endpoint (Interface/Gateway)", "VPC Peering"],
    answer: 2,
    difficulty: "hard"
  },
  {
    questionId: "q7",
    text: "Cơ chế nào của CloudFront cho phép phân phối file từ S3 an toàn mà S3 hoàn toàn KHÔNG public?",
    options: ["IAM Public Policies", "Origin Access Control (OAC)", "Bucket ACL Reader", "KMS Key Configuration"],
    answer: 1,
    difficulty: "hard"
  },
  {
    questionId: "q8",
    text: "Mục đích chính của việc áp dụng nguyên tắc Đặc quyền tối thiểu (Least Privilege) là gì?",
    options: ["Tăng tốc độ truy xuất cơ sở dữ liệu", "Giới hạn tối đa rủi ro bảo mật bằng cách cấp vừa đủ quyền cần thiết", "Cho phép mọi tài khoản quản trị viên truy cập", "Giảm chi phí hóa đơn AWS hàng tháng"],
    answer: 1,
    difficulty: "easy"
  },
  {
    questionId: "q9",
    text: "AWS Route 53 thực hiện chức năng gì chủ yếu?",
    options: ["Lưu trữ cache phân phối toàn cầu", "Quản lý DNS, định tuyến tên miền", "Giám sát tài nguyên máy chủ", "Tự động sao lưu dữ liệu"],
    answer: 1,
    difficulty: "easy"
  },
  {
    questionId: "q10",
    text: "Nếu NAT Gateway được kích hoạt cho VPC của bạn, nó sẽ được đặt ở subnet nào?",
    options: ["Private Subnet", "Public Subnet", "Mất kỳ subnet nào", "Chạy ngoài VPC"],
    answer: 1,
    difficulty: "medium"
  },
  {
    questionId: "q11",
    text: "Dịch vụ AI tạo sinh nào của AWS cung cấp quyền truy cập bảo mật qua API tới các mô hình LLM nổi tiếng?",
    options: ["Amazon SageMaker", "Amazon Rekognition", "Amazon Bedrock", "Amazon Lex"],
    answer: 2,
    difficulty: "easy"
  },
  {
    questionId: "q12",
    text: "Security Group hoạt động ở cấp độ nào trong hạ tầng mạng AWS?",
    options: ["Subnet level (Stateless)", "Instance/ENI level (Stateful)", "VPC level", "Internet Gateway level"],
    answer: 1,
    difficulty: "medium"
  },
  {
    questionId: "q13",
    text: "Dịch vụ nào của AWS theo dõi hoạt động của tài khoản (API calls) cho mục đích kiểm toán (audit)?",
    options: ["CloudWatch", "CloudTrail", "AWS Config", "Inspector"],
    answer: 1,
    difficulty: "medium"
  },
  {
    questionId: "q14",
    text: "Kho cơ sở dữ liệu vector RAG cho chatbot học tập riêng tư không dùng Bedrock Knowledge base có thể lưu trữ ở đâu?",
    options: ["Lưu tệp Vector trong S3 bucket và tải vào bộ nhớ Lambda khi khởi chạy", "Lưu trực tiếp trong IAM Role", "Lưu tại local máy khách hàng", "Lưu trên Route 53"],
    answer: 0,
    difficulty: "hard"
  },
  {
    questionId: "q15",
    text: "Để kết nối Lambda trong Private Subnet tới DynamoDB một cách miễn phí và hoàn toàn khép kín, ta nên tạo endpoint loại nào?",
    options: ["Interface Endpoint (ENI)", "Gateway Endpoint", "NAT Gateway", "VPN Connection"],
    answer: 1,
    difficulty: "hard"
  }
];

module.exports = {
  DEFAULT_QUESTIONS
};
