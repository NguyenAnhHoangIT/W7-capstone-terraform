variable "project_name" {
  type        = string
  description = "Project name used for resource naming"
}

variable "environment" {
  type        = string
  description = "Deployment environment (e.g. dev, prod)"
}

variable "aws_region" {
  type        = string
  description = "AWS region for resources"
  default     = "ap-southeast-1"
}

variable "vector_bucket_arn" {
  type        = string
  description = "ARN of the S3 bucket used for document ingestion"
}

variable "vector_bucket_id" {
  type        = string
  description = "ID/Name of the S3 bucket used for document ingestion"
}

variable "chatbot_lambda_arn" {
  type        = string
  description = "ARN of the Chatbot Lambda function for Action Group integration"
}

variable "chatbot_lambda_name" {
  type        = string
  description = "Name of the Chatbot Lambda function"
}
