variable "aws_region" {
  type        = string
  description = "The AWS Region to deploy all resources in."
  default     = "ap-southeast-1" # Default to Singapore region
}

variable "project_name" {
  type        = string
  description = "Project name tag."
  default     = "W7Capstone"
}

variable "environment" {
  type        = string
  description = "Deployment environment."
  default     = "Hackathon"
}

variable "team_name" {
  type        = string
  description = "Team tag."
  default     = "G6"
}

variable "owner_name" {
  type        = string
  description = "Owner tag."
  default     = "Hoang"
}

# Network customization
variable "vpc_cidr" {
  type        = string
  description = "The CIDR block for the VPC."
  default     = "10.0.0.0/16"
}

variable "public_subnet_cidrs" {
  type        = list(string)
  description = "CIDR blocks for public subnets (spans 2 AZs)."
  default     = ["10.0.1.0/24", "10.0.2.0/24"]
}

variable "private_subnet_cidr" {
  type        = string
  description = "CIDR block for the shared private subnet (Lambdas live here)."
  default     = "10.0.10.0/24"
}

variable "enable_nat_gateway" {
  type        = bool
  description = "Set to true to provision NAT Gateways for internet routing in private subnet."
  default     = false
}

# S3 Custom Names
variable "fe_bucket_name" {
  type        = string
  description = "Optional custom name for frontend bucket (must be globally unique)."
  default     = ""
}

variable "vector_bucket_name" {
  type        = string
  description = "Optional custom name for KB Vector bucket (must be globally unique)."
  default     = ""
}

# DNS Settings (Route 53)
variable "custom_domain_name" {
  type        = string
  description = "Optional custom domain for CloudFront (e.g., chatbot.w7capstone.com)."
  default     = ""
}

variable "route53_zone_name" {
  type        = string
  description = "Optional Route 53 zone name (e.g., w7capstone.com)."
  default     = ""
}

variable "create_route53_record" {
  type        = bool
  description = "Set to true to configure Route 53 A-record to alias CloudFront."
  default     = false
}

variable "enable_bedrock_kb" {
  type        = bool
  description = "Set to true to provision Amazon Bedrock Knowledge Base and Agent with OpenSearch Serverless"
  default     = false
}

variable "bedrock_kb_id" {
  type        = string
  description = "The ID of the pre-created or discovered Bedrock Knowledge Base to avoid control plane discovery timeouts in private VPC subnets."
  default     = "LCCR9X21WN"
}


