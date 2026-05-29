variable "aws_region" {
  type        = string
  description = "The AWS Region where resources will be deployed."
}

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

variable "vpc_cidr" {
  type        = string
  description = "The CIDR block for the VPC."
  default     = "10.0.0.0/16"
}

variable "public_subnet_cidrs" {
  type        = list(string)
  description = "CIDR blocks for the public subnets."
  default     = ["10.0.1.0/24", "10.0.2.0/24"]
}

variable "private_subnet_cidr" {
  type        = string
  description = "CIDR block for the shared private subnet."
  default     = "10.0.10.0/24"
}

variable "enable_nat_gateway" {
  type        = bool
  description = "Set to true to provision NAT Gateways for private subnet internet access (adds costs)."
  default     = false
}
