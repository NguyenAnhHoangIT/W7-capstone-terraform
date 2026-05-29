# 1. HTTP API Gateway Creation
resource "aws_apigatewayv2_api" "http_api" {
  name          = "${var.project_name}-http-api"
  protocol_type = "HTTP"

  # CORS configuration for client-side access
  cors_configuration {
    allow_headers = ["content-type", "x-amz-date", "authorization", "x-api-key", "x-amz-security-token"]
    allow_methods = ["POST", "GET", "OPTIONS"]
    allow_origins = ["*"]
    max_age       = 300
  }

  tags = {
    Name        = "${var.project_name}-http-api"
    Application = "${var.project_name}-api-gateway"
  }
}

# 2. Cognito User Pool & User Pool Client
resource "aws_cognito_user_pool" "pool" {
  name = "${var.project_name}-user-pool"

  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]

  password_policy {
    minimum_length    = 8
    require_lowercase = true
    require_numbers   = true
    require_symbols   = true
    require_uppercase = true
  }

  schema {
    attribute_data_type      = "String"
    developer_only_attribute = false
    mutable                  = true
    name                     = "email"
    required                 = true

    string_attribute_constraints {
      min_length = 1
      max_length = 256
    }
  }

  tags = {
    Name        = "${var.project_name}-user-pool"
    Application = "${var.project_name}-cognito"
  }
}

resource "aws_cognito_user_pool_client" "client" {
  name         = "${var.project_name}-user-pool-client"
  user_pool_id = aws_cognito_user_pool.pool.id

  explicit_auth_flows = [
    "ALLOW_USER_PASSWORD_AUTH",
    "ALLOW_REFRESH_TOKEN_AUTH",
    "ALLOW_USER_SRP_AUTH"
  ]

  generate_secret = false
}

# 3. Cognito JWT Authorizer for API Gateway
resource "aws_apigatewayv2_authorizer" "cognito" {
  api_id           = aws_apigatewayv2_api.http_api.id
  name             = "${var.project_name}-cognito-authorizer"
  authorizer_type  = "JWT"
  identity_sources = ["$request.header.Authorization"]

  jwt_configuration {
    audience = [aws_cognito_user_pool_client.client.id]
    issuer   = "https://${aws_cognito_user_pool.pool.endpoint}"
  }
}

# 4. Integrations for private Lambda functions
resource "aws_apigatewayv2_integration" "chatbot" {
  api_id           = aws_apigatewayv2_api.http_api.id
  integration_type = "AWS_PROXY"
  integration_uri  = var.chatbot_lambda_arn

  # AWS Lambda standard payload version for HTTP API
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_integration" "quiz" {
  api_id           = aws_apigatewayv2_api.http_api.id
  integration_type = "AWS_PROXY"
  integration_uri  = var.quiz_lambda_arn

  payload_format_version = "2.0"
}

# 5. Routes setup (Protected via JWT authorizer)
resource "aws_apigatewayv2_route" "chatbot_route" {
  api_id             = aws_apigatewayv2_api.http_api.id
  route_key          = "POST /api/chat"
  target             = "integrations/${aws_apigatewayv2_integration.chatbot.id}"
  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_apigatewayv2_route" "chatbot_proxy_route" {
  api_id             = aws_apigatewayv2_api.http_api.id
  route_key          = "POST /api/chat/{proxy+}"
  target             = "integrations/${aws_apigatewayv2_integration.chatbot.id}"
  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_apigatewayv2_route" "chatbot_get_route" {
  api_id             = aws_apigatewayv2_api.http_api.id
  route_key          = "GET /api/chat/{proxy+}"
  target             = "integrations/${aws_apigatewayv2_integration.chatbot.id}"
  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_apigatewayv2_route" "quiz_route" {
  api_id             = aws_apigatewayv2_api.http_api.id
  route_key          = "POST /api/quiz"
  target             = "integrations/${aws_apigatewayv2_integration.quiz.id}"
  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_apigatewayv2_route" "quiz_proxy_route" {
  api_id             = aws_apigatewayv2_api.http_api.id
  route_key          = "POST /api/quiz/{proxy+}"
  target             = "integrations/${aws_apigatewayv2_integration.quiz.id}"
  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

# Public routes (No auth for service health probes)
resource "aws_apigatewayv2_route" "chatbot_health_route" {
  api_id    = aws_apigatewayv2_api.http_api.id
  route_key = "GET /api/chat/health"
  target    = "integrations/${aws_apigatewayv2_integration.chatbot.id}"
}

resource "aws_apigatewayv2_route" "quiz_health_route" {
  api_id    = aws_apigatewayv2_api.http_api.id
  route_key = "GET /api/quiz/health"
  target    = "integrations/${aws_apigatewayv2_integration.quiz.id}"
}

# Catch-all OPTIONS route to bypass JWT Authorizer for CORS preflight requests
resource "aws_apigatewayv2_route" "options_preflight" {
  api_id    = aws_apigatewayv2_api.http_api.id
  route_key = "OPTIONS /{proxy+}"
  target    = "integrations/${aws_apigatewayv2_integration.chatbot.id}"
}


# 6. Stage (Auto-Deploy default stage)
resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.http_api.id
  name        = "$default"
  auto_deploy = true

  access_log_settings {
    destination_arn = aws_cloudwatch_log_group.api_gw.arn
    format = jsonencode({
      requestId      = "$context.requestId"
      ip             = "$context.identity.sourceIp"
      requestTime    = "$context.requestTime"
      httpMethod     = "$context.httpMethod"
      routeKey       = "$context.routeKey"
      status         = "$context.status"
      protocol       = "$context.protocol"
      responseLength = "$context.responseLength"
    })
  }

  tags = {
    Name        = "${var.project_name}-api-stage"
    Application = "${var.project_name}-api-gateway"
  }
}

# CloudWatch Log Group for API Gateway Access Logs
resource "aws_cloudwatch_log_group" "api_gw" {
  name              = "/aws/apigateway/${aws_apigatewayv2_api.http_api.name}-logs"
  retention_in_days = 7

  tags = {
    Name        = "${var.project_name}-api-logs"
    Application = "${var.project_name}-api-gateway"
  }
}

# 7. Lambda Invocations Permissions (Allow API Gateway to invoke any subpath of chat and quiz)
resource "aws_lambda_permission" "chatbot" {
  statement_id  = "AllowAPIGatewayInvokeChatbot"
  action        = "lambda:InvokeFunction"
  function_name = var.chatbot_lambda_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.http_api.execution_arn}/*/*"
}

resource "aws_lambda_permission" "quiz" {
  statement_id  = "AllowAPIGatewayInvokeQuiz"
  action        = "lambda:InvokeFunction"
  function_name = var.quiz_lambda_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.http_api.execution_arn}/*/*"
}
