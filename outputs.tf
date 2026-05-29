output "vpc_id" {
  description = "The ID of the VPC."
  value       = module.vpc.vpc_id
}

output "private_subnet_id" {
  description = "The shared Private Subnet ID."
  value       = module.vpc.private_subnet_id
}

output "public_subnet_ids" {
  description = "List of Public Subnet IDs."
  value       = module.vpc.public_subnet_ids
}

output "s3_frontend_bucket" {
  description = "S3 Frontend hosting bucket name."
  value       = module.s3.fe_bucket_id
}

output "s3_vector_bucket" {
  description = "S3 Vector bucket name."
  value       = module.s3.vector_bucket_id
}

output "dynamodb_chat_history_table" {
  description = "DynamoDB table for chat history."
  value       = module.dynamodb.chat_history_table_name
}

output "dynamodb_quiz_questions_table" {
  description = "DynamoDB table for quiz questions."
  value       = module.dynamodb.quiz_questions_table_name
}

output "dynamodb_quiz_rooms_table" {
  description = "DynamoDB table for quiz rooms."
  value       = module.dynamodb.quiz_rooms_table_name
}

output "chatbot_lambda_function" {
  description = "Chatbot Lambda function name."
  value       = module.lambda.chatbot_lambda_name
}

output "quiz_lambda_function" {
  description = "Quiz Lambda function name."
  value       = module.lambda.quiz_lambda_name
}

output "api_gateway_endpoint" {
  description = "The direct API Gateway HTTPS URL."
  value       = module.apigateway.api_endpoint
}

output "cloudfront_domain_name" {
  description = "The CloudFront CDN domain name (expose this to users)."
  value       = module.cloudfront.cloudfront_domain_name
}

output "cloudfront_distribution_id" {
  description = "The CloudFront distribution ID."
  value       = module.cloudfront.cloudfront_distribution_id
}

output "cognito_user_pool_id" {
  description = "The Cognito User Pool ID."
  value       = module.apigateway.cognito_user_pool_id
}

output "cognito_client_id" {
  description = "The Cognito User Pool Client ID."
  value       = module.apigateway.cognito_client_id
}

output "bedrock_knowledge_base_id" {
  description = "The ID of the Bedrock Knowledge Base"
  value       = var.enable_bedrock_kb ? module.bedrock[0].knowledge_base_id : null
}

output "bedrock_agent_id" {
  description = "The ID of the Bedrock Agent"
  value       = var.enable_bedrock_kb ? module.bedrock[0].agent_id : null
}

output "bedrock_agent_alias_id" {
  description = "The ID of the Bedrock Agent Alias"
  value       = var.enable_bedrock_kb ? module.bedrock[0].agent_alias_id : null
}

