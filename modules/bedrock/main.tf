data "aws_caller_identity" "current" {}

locals {
  collection_name = lower("${var.project_name}-kb-coll")
}


# ==============================================================================
# 1. IAM Roles & Policies for Bedrock Knowledge Base & Agent
# ==============================================================================

# A. Knowledge Base IAM Role
resource "aws_iam_role" "bedrock_kb_role" {
  name = "${var.project_name}-bedrock-kb-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "bedrock.amazonaws.com"
        }
      }
    ]
  })
}

# Knowledge Base IAM Policies
resource "aws_iam_role_policy" "bedrock_kb_policy" {
  name = "${var.project_name}-bedrock-kb-policy"
  role = aws_iam_role.bedrock_kb_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        # S3 access to read ingested documents
        Action = [
          "s3:GetObject",
          "s3:ListBucket"
        ]
        Effect   = "Allow"
        Resource = [
          var.vector_bucket_arn,
          "${var.vector_bucket_arn}/*"
        ]
      },
      {
        # Access to Bedrock embedding models
        Action = [
          "bedrock:InvokeModel"
        ]
        Effect   = "Allow"
        Resource = [
          "arn:aws:bedrock:${var.aws_region}::foundation-model/amazon.titan-embed-text-v1",
          "arn:aws:bedrock:${var.aws_region}::foundation-model/amazon.titan-embed-text-v2:0"
        ]
      },
      {
        # OpenSearch Serverless access
        Action = [
          "aoss:APIAccessAll"
        ]
        Effect   = "Allow"
        Resource = [
          aws_opensearchserverless_collection.kb_collection.arn
        ]
      }
    ]
  })
}

# B. Bedrock Agent IAM Role
resource "aws_iam_role" "bedrock_agent_role" {
  name = "${var.project_name}-bedrock-agent-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "bedrock.amazonaws.com"
        }
      }
    ]
  })
}

# Agent IAM Policies
resource "aws_iam_role_policy" "bedrock_agent_policy" {
  name = "${var.project_name}-bedrock-agent-policy"
  role = aws_iam_role.bedrock_agent_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        # Invoke FM models
        Action = [
          "bedrock:InvokeModel",
          "bedrock:InvokeModelWithResponseStream"
        ]
        Effect   = "Allow"
        Resource = [
          "arn:aws:bedrock:${var.aws_region}::foundation-model/amazon.nova-pro-v1:0",
          "arn:aws:bedrock:${var.aws_region}::foundation-model/us.amazon.nova-pro-v1:0",
          "arn:aws:bedrock:${var.aws_region}::foundation-model/apac.amazon.nova-pro-v1:0",
          "arn:aws:bedrock:${var.aws_region}::foundation-model/anthropic.claude-3-haiku-20240307-v1:0",
          "arn:aws:bedrock:${var.aws_region}::foundation-model/anthropic.claude-3-5-sonnet-20240620-v1:0"
        ]
      },
      {
        # Retrieve from Knowledge Base
        Action = [
          "bedrock:Retrieve"
        ]
        Effect   = "Allow"
        Resource = [
          aws_bedrockagent_knowledge_base.kb.arn
        ]
      },
      {
        # Lambda execution for action group
        Action = [
          "lambda:InvokeFunction"
        ]
        Effect   = "Allow"
        Resource = [
          var.chatbot_lambda_arn
        ]
      }
    ]
  })
}

# ==============================================================================
# 2. Amazon OpenSearch Serverless (Vector Store)
# ==============================================================================

# Collection Encryption Policy
resource "aws_opensearchserverless_security_policy" "encryption" {
  name = lower("${var.project_name}-enc-policy")
  type = "encryption"
  policy = jsonencode({
    Rules = [
      {
        ResourceType = "collection"
        Resource     = ["collection/${local.collection_name}"]
      }
    ]
    AWSOwnedKey = true
  })
}

# Collection Network Policy (Enable Public Access for API/Dashboard)
resource "aws_opensearchserverless_security_policy" "network" {
  name = lower("${var.project_name}-net-policy")
  type = "network"
  policy = jsonencode([
    {
      Rules = [
        {
          ResourceType = "collection"
          Resource     = ["collection/${local.collection_name}"]
        },
        {
          ResourceType = "dashboard"
          Resource     = ["collection/${local.collection_name}"]
        }
      ]
      AllowFromPublic = true
    }
  ])
}

# Collection Data Access Policy
resource "aws_opensearchserverless_access_policy" "data_access" {
  name = lower("${var.project_name}-access-policy")
  type = "data"
  policy = jsonencode([
    {
      Rules = [
        {
          ResourceType = "collection"
          Resource     = ["collection/${local.collection_name}"]
          Permission   = [
            "aoss:CreateCollectionItems",
            "aoss:DeleteCollectionItems",
            "aoss:UpdateCollectionItems",
            "aoss:DescribeCollectionItems"
          ]
        },
        {
          ResourceType = "index"
          Resource     = ["index/${local.collection_name}/*"]
          Permission   = [
            "aoss:CreateIndex",
            "aoss:DeleteIndex",
            "aoss:UpdateIndex",
            "aoss:DescribeIndex",
            "aoss:ReadDocument",
            "aoss:WriteDocument"
          ]
        }
      ]
      Principal = [
        aws_iam_role.bedrock_kb_role.arn,
        data.aws_caller_identity.current.arn
      ]
    }
  ])
}

# Serverless Collection
resource "aws_opensearchserverless_collection" "kb_collection" {
  name             = local.collection_name
  type             = "VECTORSEARCH"
  depends_on       = [
    aws_opensearchserverless_security_policy.encryption,
    aws_opensearchserverless_security_policy.network
  ]
}

# ==============================================================================
# 3. Amazon Bedrock Knowledge Base & S3 Data Source
# ==============================================================================

# Bedrock Knowledge Base
resource "aws_bedrockagent_knowledge_base" "kb" {
  name     = "${var.project_name}-kb"
  role_arn = aws_iam_role.bedrock_kb_role.arn

  knowledge_base_configuration {
    type = "VECTOR"
    vector_knowledge_base_configuration {
      embedding_model_arn = "arn:aws:bedrock:${var.aws_region}::foundation-model/amazon.titan-embed-text-v2:0"
    }
  }

  storage_configuration {
    type = "OPENSEARCH_SERVERLESS"
    opensearch_serverless_configuration {
      collection_arn    = aws_opensearchserverless_collection.kb_collection.arn
      vector_index_name = "bedrock-knowledge-base-default-index"
      field_mapping {
        metadata_field = "AMAZON_BEDROCK_METADATA"
        text_field     = "AMAZON_BEDROCK_TEXT_CHUNK"
        vector_field   = "bedrock-knowledge-base-default-vector"
      }
    }
  }

  depends_on = [
    aws_opensearchserverless_access_policy.data_access
  ]
}

# Data Source pointing to S3 Bucket
resource "aws_bedrockagent_data_source" "s3_source" {
  knowledge_base_id = aws_bedrockagent_knowledge_base.kb.id
  name              = "${var.project_name}-s3-datasource"
  
  data_source_configuration {
    type = "S3"
    s3_configuration {
      bucket_arn         = var.vector_bucket_arn
      inclusion_prefixes = ["uploads/"]
    }
  }
}

# ==============================================================================
# 4. Amazon Bedrock Agent & Action Group
# ==============================================================================

# Bedrock Agent
resource "aws_bedrockagent_agent" "agent" {
  agent_name                  = "${var.project_name}-agent"
  agent_resource_role_arn     = aws_iam_role.bedrock_agent_role.arn
  foundation_model            = "amazon.nova-pro-v1:0" # Cross-Region apac.amazon.nova-pro-v1:0 will be resolved dynamically
  instruction                 = "Bạn là trợ lý học tập AI Study Buddy của hệ thống HexaBrain. Hãy giúp học sinh ôn tập bằng cách trả lời câu hỏi dựa trên tài liệu bài giảng và lịch sử cuộc trò chuyện."
}

# Associate Knowledge Base with Agent
resource "aws_bedrockagent_agent_knowledge_base_association" "kb_association" {
  agent_id             = aws_bedrockagent_agent.agent.id
  agent_version        = "DRAFT"
  knowledge_base_id    = aws_bedrockagent_knowledge_base.kb.id
  description          = "Access university lecture notes and documents for answers"
  knowledge_base_state = "ENABLED"
}

# Bedrock Agent Action Group integrating with Chatbot Lambda
resource "aws_bedrockagent_agent_action_group" "action_group" {
  agent_id             = aws_bedrockagent_agent.agent.id
  agent_version        = "DRAFT"
  action_group_name    = "${var.project_name}-action-group"
  action_group_executor {
    lambda = var.chatbot_lambda_arn
  }
  
  api_schema {
    payload = jsonencode({
      openapi = "3.0.0"
      info = {
        title       = "HexaBrain Chatbot API"
        version     = "1.0.0"
        description = "Query database for user flashcards and quiz rooms"
      }
      paths = {
        "/query" = {
          post = {
            summary     = "Query chat database"
            description = "Get study flashcards and game logs"
            operationId = "queryDatabase"
            parameters = [
              {
                name        = "userId"
                in          = "query"
                description = "The user ID to fetch records for"
                required    = true
                schema = {
                  type = "string"
                }
              }
            ]
            responses = {
              "200" = {
                description = "Successful operation"
                content = {
                  "application/json" = {
                    schema = {
                      type = "object"
                    }
                  }
                }
              }
            }
          }
        }
      }
    })
  }
}

# Bedrock Agent Alias (Deploying DRAFT / LATEST version of Agent)
resource "aws_bedrockagent_agent_alias" "agent_alias" {
  agent_id         = aws_bedrockagent_agent.agent.id
  agent_alias_name = "${var.project_name}-agent-alias"
  depends_on       = [aws_bedrockagent_agent.agent]
}
