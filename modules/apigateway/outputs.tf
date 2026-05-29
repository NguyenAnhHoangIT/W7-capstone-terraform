output "api_endpoint" {
  description = "The HTTP API Gateway endpoint."
  value       = aws_apigatewayv2_api.http_api.api_endpoint
}

output "api_id" {
  description = "The ID of the HTTP API."
  value       = aws_apigatewayv2_api.http_api.id
}

output "api_execution_arn" {
  description = "The Execution ARN of the API Gateway, used for Lambda permissions."
  value       = aws_apigatewayv2_api.http_api.execution_arn
}

output "cognito_user_pool_id" {
  description = "The ID of the Cognito User Pool."
  value       = aws_cognito_user_pool.pool.id
}

output "cognito_client_id" {
  description = "The ID of the Cognito User Pool Client."
  value       = aws_cognito_user_pool_client.client.id
}
