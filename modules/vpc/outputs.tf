output "vpc_id" {
  description = "The ID of the created VPC."
  value       = aws_vpc.main.id
}

output "private_subnet_id" {
  description = "The ID of the private subnet where Lambdas will reside."
  value       = aws_subnet.private.id
}

output "public_subnet_ids" {
  description = "List of public subnet IDs."
  value       = aws_subnet.public[*].id
}

output "lambda_security_group_id" {
  description = "Security Group ID for the Lambda functions."
  value       = aws_security_group.lambda.id
}

output "endpoint_security_group_id" {
  description = "Security Group ID for the VPC endpoints."
  value       = aws_security_group.vpc_endpoints.id
}
