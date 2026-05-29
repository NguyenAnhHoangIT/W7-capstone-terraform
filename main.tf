terraform {
  required_version = ">= 1.2.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.0"
    }
  }
}

provider "aws" {
  region = var.aws_region

  # Standard tags will be auto-applied to all resources that support tags
  default_tags {
    tags = {
      Project     = var.project_name
      Team        = var.team_name
      Owner       = var.owner_name
      Environment = var.environment
    }
  }
}

provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
}

# 1. VPC Infrastructure (Subnets, Gateway Endpoints, Interface Endpoint)
module "vpc" {
  source              = "./modules/vpc"
  aws_region          = var.aws_region
  project_name        = var.project_name
  environment         = var.environment
  vpc_cidr            = var.vpc_cidr
  public_subnet_cidrs = var.public_subnet_cidrs
  private_subnet_cidr = var.private_subnet_cidr
  enable_nat_gateway  = var.enable_nat_gateway
}

# 2. S3 Storage (FE Host website and S3 Vector store KB)
module "s3" {
  source               = "./modules/s3"
  project_name         = var.project_name
  environment          = var.environment
  fe_bucket_name       = var.fe_bucket_name
  vector_bucket_name   = var.vector_bucket_name
  extractor_lambda_arn = module.lambda.extractor_lambda_arn
}

# 3. DynamoDB Tables (Chat history, Quiz questions, Quiz rooms)
module "dynamodb" {
  source       = "./modules/dynamodb"
  project_name = var.project_name
  environment  = var.environment
}

# 4. Lambda Functions (Inside private subnets, with custom least-privilege IAM policies)
module "lambda" {
  source                      = "./modules/lambda"
  project_name                = var.project_name
  environment                 = var.environment
  vpc_id                      = module.vpc.vpc_id
  private_subnet_id           = module.vpc.private_subnet_id
  lambda_security_group_id    = module.vpc.lambda_security_group_id
  chat_history_table_arn      = module.dynamodb.chat_history_table_arn
  chat_history_table_name     = module.dynamodb.chat_history_table_name
  quiz_questions_table_arn    = module.dynamodb.quiz_questions_table_arn
  quiz_questions_table_name   = module.dynamodb.quiz_questions_table_name
  quiz_rooms_table_arn        = module.dynamodb.quiz_rooms_table_arn
  quiz_rooms_table_name       = module.dynamodb.quiz_rooms_table_name
  vector_bucket_arn           = module.s3.vector_bucket_arn
  vector_bucket_id            = module.s3.vector_bucket_id
  raw_bucket_arn              = module.s3.raw_bucket_arn
  raw_bucket_id               = module.s3.raw_bucket_id
  document_context_table_name = module.dynamodb.document_context_table_name
  document_context_table_arn  = module.dynamodb.document_context_table_arn
  bedrock_kb_id               = var.bedrock_kb_id
}

# Grant S3 bucket permissions to invoke the Extractor Lambda function
resource "aws_lambda_permission" "allow_s3_extractor" {
  statement_id  = "AllowExecutionFromS3Bucket"
  action        = "lambda:InvokeFunction"
  function_name = module.lambda.extractor_lambda_name
  principal     = "s3.amazonaws.com"
  source_arn    = module.s3.raw_bucket_arn
}

# Grant Amazon Bedrock permissions to invoke the Chatbot Lambda function (for Action Group execution)
resource "aws_lambda_permission" "allow_bedrock_chatbot" {
  statement_id  = "AllowExecutionFromBedrock"
  action        = "lambda:InvokeFunction"
  function_name = module.lambda.chatbot_lambda_name
  principal     = "bedrock.amazonaws.com"
  source_arn    = "arn:aws:bedrock:ap-southeast-1:121638211057:agent/YHFAOKADOO"
}

# 5. API Gateway (HTTP endpoints mapping to Private Lambdas)
module "apigateway" {
  source              = "./modules/apigateway"
  project_name        = var.project_name
  environment         = var.environment
  chatbot_lambda_arn  = module.lambda.chatbot_lambda_arn
  chatbot_lambda_name = module.lambda.chatbot_lambda_name
  quiz_lambda_arn     = module.lambda.quiz_lambda_arn
  quiz_lambda_name    = module.lambda.quiz_lambda_name
}

# 6. CloudFront CDN & Route 53 (OAC website and dynamic API integration behaviors)
module "cloudfront" {
  source                = "./modules/cloudfront"
  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }
  project_name          = var.project_name
  environment           = var.environment
  fe_bucket_id          = module.s3.fe_bucket_id
  fe_bucket_arn         = module.s3.fe_bucket_arn
  fe_bucket_domain_name = module.s3.fe_bucket_domain_name
  cloudfront_oac_id     = module.s3.cloudfront_oac_id
  api_endpoint          = module.apigateway.api_endpoint
  api_id                = module.apigateway.api_id
  custom_domain_name    = var.custom_domain_name
  route53_zone_name     = var.route53_zone_name
  create_route53_record = var.create_route53_record
}

# 7. Bedrock Agent & Knowledge Base module (Provisioned conditionally for new deployment account)
module "bedrock" {
  count  = var.enable_bedrock_kb ? 1 : 0
  source = "./modules/bedrock"

  project_name        = var.project_name
  environment         = var.environment
  aws_region          = var.aws_region
  vector_bucket_arn   = module.s3.vector_bucket_arn
  vector_bucket_id    = module.s3.vector_bucket_id
  chatbot_lambda_arn  = module.lambda.chatbot_lambda_arn
  chatbot_lambda_name = module.lambda.chatbot_lambda_name
}

