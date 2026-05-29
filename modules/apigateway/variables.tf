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

variable "chatbot_lambda_arn" {
  type        = string
  description = "The ARN of the Chatbot Lambda function."
}

variable "chatbot_lambda_name" {
  type        = string
  description = "The name of the Chatbot Lambda function."
}

variable "quiz_lambda_arn" {
  type        = string
  description = "The ARN of the Quiz Lambda function."
}

variable "quiz_lambda_name" {
  type        = string
  description = "The name of the Quiz Lambda function."
}
