# 1. Package Lambda Source Code dynamically from Backend codebase
data "archive_file" "chatbot_code" {
  type        = "zip"
  output_path = "${path.module}/chatbot_lambda.zip"
  source_dir  = "${path.root}/Backend/chatbot"
}

data "archive_file" "quiz_code" {
  type        = "zip"
  output_path = "${path.module}/quiz_lambda.zip"
  source_dir  = "${path.root}/Backend/quiz"
}

data "archive_file" "extractor_code" {
  type        = "zip"
  output_path = "${path.module}/extractor_lambda.zip"
  source_dir  = "${path.root}/Backend/extractor"
}

# 2. IAM Role for Chatbot Lambda (Least Privilege)
resource "aws_iam_role" "chatbot_role" {
  name = "${var.project_name}-chatbot-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
      }
    ]
  })

  tags = {
    Name        = "${var.project_name}-chatbot-role"
    Application = "${var.project_name}-chatbot-lambda"
  }
}

# AWS Managed Policy for Lambda VPC Access (ENI management)
resource "aws_iam_role_policy_attachment" "chatbot_vpc_access" {
  role       = aws_iam_role.chatbot_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

# Custom Policy for Chatbot: Chat History DDB, S3 KB, and Bedrock
resource "aws_iam_role_policy" "chatbot_custom" {
  name = "${var.project_name}-chatbot-custom-policy"
  role = aws_iam_role.chatbot_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      # DynamoDB Access strictly to chat history table
      {
        Effect = "Allow"
        Action = [
          "dynamodb:GetItem",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem",
          "dynamodb:Query",
          "dynamodb:Scan"
        ]
        Resource = [
          var.chat_history_table_arn,
          var.document_context_table_arn
        ]
      },
      # S3 Access strictly to KB bucket
      {
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:ListBucket",
          "s3:DeleteObject"
        ]
        Resource = [
          var.vector_bucket_arn,
          "${var.vector_bucket_arn}/*",
          var.raw_bucket_arn,
          "${var.raw_bucket_arn}/*"
        ]
      },
      # Amazon Bedrock permission for querying LLM and Knowledge Base
      {
        Effect = "Allow"
        Action = [
          "bedrock:InvokeModel",
          "bedrock:InvokeModelWithResponseStream",
          "bedrock:InvokeAgent",
          "bedrock:Retrieve"
        ]
        Resource = "*"
      },
      # Secrets Manager permission to retrieve DB keys and credentials
      {
        Effect = "Allow"
        Action = [
          "secretsmanager:GetSecretValue"
        ]
        Resource = aws_secretsmanager_secret.db_secrets.arn
      }
    ]
  })
}

# 3. IAM Role for Quiz Lambda (Least Privilege)
resource "aws_iam_role" "quiz_role" {
  name = "${var.project_name}-quiz-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
      }
    ]
  })

  tags = {
    Name        = "${var.project_name}-quiz-role"
    Application = "${var.project_name}-quiz-lambda"
  }
}

# AWS Managed Policy for Quiz VPC Access
resource "aws_iam_role_policy_attachment" "quiz_vpc_access" {
  role       = aws_iam_role.quiz_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

# Custom Policy for Quiz: Read-only for Questions table, Read-Write for Rooms table
resource "aws_iam_role_policy" "quiz_custom" {
  name = "${var.project_name}-quiz-custom-policy"
  role = aws_iam_role.quiz_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      # Read-only access to Questions table
      {
        Effect = "Allow"
        Action = [
          "dynamodb:GetItem",
          "dynamodb:Query",
          "dynamodb:Scan"
        ]
        Resource = var.quiz_questions_table_arn
      },
      # Read-Write access to Rooms table
      {
        Effect = "Allow"
        Action = [
          "dynamodb:GetItem",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem",
          "dynamodb:DeleteItem"
        ]
        Resource = var.quiz_rooms_table_arn
      },
      # Secrets Manager permission to retrieve DB keys and credentials
      {
        Effect = "Allow"
        Action = [
          "secretsmanager:GetSecretValue"
        ]
        Resource = aws_secretsmanager_secret.db_secrets.arn
      }
    ]
  })
}

# 4. Lambda Functions
# Chatbot Lambda inside private VPC subnet
resource "aws_lambda_function" "chatbot" {
  filename         = data.archive_file.chatbot_code.output_path
  function_name    = "${var.project_name}-chatbot"
  role             = aws_iam_role.chatbot_role.arn
  handler          = "index.handler"
  runtime          = "nodejs18.x"
  source_code_hash = data.archive_file.chatbot_code.output_base64sha256
  timeout          = 30
  memory_size      = 512

  vpc_config {
    subnet_ids         = [var.private_subnet_id]
    security_group_ids = [var.lambda_security_group_id]
  }

  environment {
    variables = {
      DDB_TABLE         = var.chat_history_table_name
      DDB_CONTEXT_TABLE = var.document_context_table_name
      S3_VECTOR_KB      = var.raw_bucket_id
      PROJECT_ENV       = var.environment
      SECRETS_ARN       = aws_secretsmanager_secret.db_secrets.arn # Secret Manager database key
      BEDROCK_MODEL_ID  = "apac.amazon.nova-pro-v1:0"
      BEDROCK_AGENT_ID        = "YHFAOKADOO"
      BEDROCK_AGENT_ALIAS_ID  = "XJIT31Y1XX"
      USE_DIRECT_MODEL        = "true"
      BEDROCK_KB_ID           = var.bedrock_kb_id
    }
  }

  tags = {
    Name        = "${var.project_name}-chatbot-lambda"
    Application = "${var.project_name}-chatbot-lambda"
  }
}

# Quiz Application Lambda inside private VPC subnet
resource "aws_lambda_function" "quiz" {
  filename         = data.archive_file.quiz_code.output_path
  function_name    = "${var.project_name}-quiz"
  role             = aws_iam_role.quiz_role.arn
  handler          = "index.handler"
  runtime          = "nodejs18.x"
  source_code_hash = data.archive_file.quiz_code.output_base64sha256
  timeout          = 15
  memory_size      = 256

  vpc_config {
    subnet_ids         = [var.private_subnet_id]
    security_group_ids = [var.lambda_security_group_id]
  }

  environment {
    variables = {
      DDB_QUESTIONS = var.quiz_questions_table_name
      DDB_ROOMS     = var.quiz_rooms_table_name
      PROJECT_ENV   = var.environment
      SECRETS_ARN   = aws_secretsmanager_secret.db_secrets.arn # Secret Manager database key
    }
  }

  tags = {
    Name        = "${var.project_name}-quiz-lambda"
    Application = "${var.project_name}-quiz-lambda"
  }
}

# IAM Role for Extractor Lambda (Least Privilege)
resource "aws_iam_role" "extractor_role" {
  name = "${var.project_name}-extractor-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
      }
    ]
  })

  tags = {
    Name        = "${var.project_name}-extractor-role"
    Application = "${var.project_name}-extractor-lambda"
  }
}

resource "aws_iam_role_policy_attachment" "extractor_vpc_access" {
  role       = aws_iam_role.extractor_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

resource "aws_iam_role_policy" "extractor_custom" {
  name = "${var.project_name}-extractor-custom-policy"
  role = aws_iam_role.extractor_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      # S3 Access to download raw PDF files and upload processed text and metadata files
      {
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:ListBucket"
        ]
        Resource = [
          var.vector_bucket_arn,
          "${var.vector_bucket_arn}/*",
          var.raw_bucket_arn,
          "${var.raw_bucket_arn}/*"
        ]
      },
      # DynamoDB Access to write document text context
      {
        Effect = "Allow"
        Action = [
          "dynamodb:GetItem",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem"
        ]
        Resource = var.document_context_table_arn
      },
      # Amazon Textract access for scanned and layout-based PDF extraction
      {
        Effect = "Allow"
        Action = [
          "textract:AnalyzeDocument",
          "textract:DetectDocumentText"
        ]
        Resource = "*"
      },
      # Amazon Bedrock permission to trigger Knowledge Base Ingestion Sync Jobs
      {
        Effect = "Allow"
        Action = [
          "bedrock:StartIngestionJob"
        ]
        Resource = "*"
      }
    ]
  })
}

# Extractor Lambda function inside private VPC subnet
resource "aws_lambda_function" "extractor" {
  filename         = data.archive_file.extractor_code.output_path
  function_name    = "${var.project_name}-extractor"
  role             = aws_iam_role.extractor_role.arn
  handler          = "index.handler"
  runtime          = "nodejs18.x"
  source_code_hash = data.archive_file.extractor_code.output_base64sha256
  timeout          = 60
  memory_size      = 1024

  vpc_config {
    subnet_ids         = [var.private_subnet_id]
    security_group_ids = [var.lambda_security_group_id]
  }

  environment {
    variables = {
      DDB_CONTEXT_TABLE = var.document_context_table_name
      S3_CLEAN_BUCKET   = var.vector_bucket_id
      PROJECT_ENV       = var.environment
      BEDROCK_KB_ID     = var.bedrock_kb_id
    }
  }

  tags = {
    Name        = "${var.project_name}-extractor-lambda"
    Application = "${var.project_name}-extractor-lambda"
  }
}

# 5. AWS Secrets Manager Secret for secure database key & credentials
resource "aws_secretsmanager_secret" "db_secrets" {
  name                    = "${var.project_name}-db-secrets"
  recovery_window_in_days = 0 # Avoids pending deletion locks during capstone runs

  tags = {
    Name        = "${var.project_name}-db-secrets"
    Application = "${var.project_name}-database"
  }
}

resource "aws_secretsmanager_secret_version" "db_secrets" {
  secret_id = aws_secretsmanager_secret.db_secrets.id
  secret_string = jsonencode({
    API_KEY     = "capstone-super-secure-api-key-12345"
    DB_USER     = "w7_capstone_user"
    DB_PASSWORD = "w7_capstone_highly_secure_password_99"
  })
}

# 6. EventBridge warm up rule and triggers (Sandbox-friendly keeping Lambdas warmed every 5 mins)
resource "aws_cloudwatch_event_rule" "warm_up" {
  name                = "${var.project_name}-lambda-warmup-rule"
  description         = "Keep Chatbot and Quiz Lambdas warmed by pinging every 5 minutes"
  schedule_expression = "rate(5 minutes)"

  tags = {
    Name        = "${var.project_name}-lambda-warmup-rule"
    Application = "${var.project_name}-monitoring"
  }
}

resource "aws_cloudwatch_event_target" "warm_chatbot" {
  rule      = aws_cloudwatch_event_rule.warm_up.name
  target_id = "WarmChatbot"
  arn       = aws_lambda_function.chatbot.arn
  input     = jsonencode({ ping = true })
}

resource "aws_cloudwatch_event_target" "warm_quiz" {
  rule      = aws_cloudwatch_event_rule.warm_up.name
  target_id = "WarmQuiz"
  arn       = aws_lambda_function.quiz.arn
  input     = jsonencode({ ping = true })
}

resource "aws_lambda_permission" "allow_eventbridge_warm_chatbot" {
  statement_id  = "AllowExecutionFromEventBridgeChatbot"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.chatbot.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.warm_up.arn
}

resource "aws_lambda_permission" "allow_eventbridge_warm_quiz" {
  statement_id  = "AllowExecutionFromEventBridgeQuiz"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.quiz.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.warm_up.arn
}
