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

# Frontend S3 details
variable "fe_bucket_id" {
  type        = string
  description = "The ID of the S3 Frontend website bucket."
}

variable "fe_bucket_arn" {
  type        = string
  description = "The ARN of the S3 Frontend website bucket."
}

variable "fe_bucket_domain_name" {
  type        = string
  description = "The regional domain name of the S3 Frontend website bucket."
}

variable "cloudfront_oac_id" {
  type        = string
  description = "The ID of the CloudFront Origin Access Control (OAC) resource."
}

# API Gateway details
variable "api_endpoint" {
  type        = string
  description = "The full HTTP API Gateway endpoint (e.g. https://xyz.execute-api.region.amazonaws.com)."
}

variable "api_id" {
  type        = string
  description = "The ID of the HTTP API."
}

# Optional Custom Domain / Route 53
variable "custom_domain_name" {
  type        = string
  description = "Optional custom domain name for the application (e.g., app.example.com)."
  default     = ""
}

variable "route53_zone_name" {
  type        = string
  description = "Optional Route 53 hosted zone name (e.g., example.com)."
  default     = ""
}

variable "create_route53_record" {
  type        = bool
  description = "Whether to create a Route 53 DNS record pointing to CloudFront."
  default     = false
}
