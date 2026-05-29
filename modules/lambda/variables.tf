variable "project_name" {
  type        = string
  description = "Name of the project."
  default     = "W7Capstone"
}

variable "environment" {
  type        = string
  description = "Deployment environment."
  default     = "Hackathon"
}

variable "vpc_id" {
  type        = string
  description = "The ID of the VPC."
}

variable "private_subnet_id" {
  type        = string
  description = "The ID of the private subnet where Lambdas will be deployed."
}

variable "lambda_security_group_id" {
  type        = string
  description = "The ID of the security group for the Lambda functions."
}

# DynamoDB ARNs & Names
variable "chat_history_table_arn" {
  type        = string
  description = "The ARN of the chat history DynamoDB table."
}

variable "chat_history_table_name" {
  type        = string
  description = "The name of the chat history DynamoDB table."
}

variable "quiz_questions_table_arn" {
  type        = string
  description = "The ARN of the quiz questions DynamoDB table."
}

variable "quiz_questions_table_name" {
  type        = string
  description = "The name of the quiz questions DynamoDB table."
}

variable "quiz_rooms_table_arn" {
  type        = string
  description = "The ARN of the quiz rooms DynamoDB table."
}

variable "quiz_rooms_table_name" {
  type        = string
  description = "The name of the quiz rooms DynamoDB table."
}

# S3 KB Vector Store details
variable "vector_bucket_arn" {
  type        = string
  description = "The ARN of the S3 Vector store bucket."
}

variable "vector_bucket_id" {
  type        = string
  description = "The ID of the S3 Vector store bucket."
}

variable "raw_bucket_arn" {
  type        = string
  description = "The ARN of the S3 Raw uploads bucket."
}

variable "raw_bucket_id" {
  type        = string
  description = "The ID of the S3 Raw uploads bucket."
}

variable "document_context_table_name" {
  type        = string
  description = "The name of the document context DynamoDB table."
}

variable "document_context_table_arn" {
  type        = string
  description = "The ARN of the document context DynamoDB table."
}

variable "bedrock_kb_id" {
  type        = string
  description = "The ID of the pre-created or discovered Bedrock Knowledge Base to avoid control plane discovery timeouts."
}

