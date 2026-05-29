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

variable "fe_bucket_name" {
  type        = string
  description = "Optional custom name for the Frontend S3 bucket. If left empty, one will be generated based on project name."
  default     = ""
}

variable "vector_bucket_name" {
  type        = string
  description = "Optional custom name for the Vector Store S3 bucket. If left empty, one will be generated based on project name."
  default     = ""
}

variable "extractor_lambda_arn" {
  type        = string
  description = "The ARN of the Extractor Lambda function."
  default     = ""
}
