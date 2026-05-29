# 1. Chat History Table
# PK: SessionId (String), SK: Timestamp (String)
resource "aws_dynamodb_table" "chat_history" {
  name         = "${var.project_name}-chat-history"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "SessionId"
  range_key    = "Timestamp"

  attribute {
    name = "SessionId"
    type = "S"
  }

  attribute {
    name = "Timestamp"
    type = "S"
  }

  point_in_time_recovery {
    enabled = false
  }

  tags = {
    Name        = "${var.project_name}-chat-history"
    Application = "${var.project_name}-chatbot-lambda"
  }
}

# 2. Quiz Questions Table
# PK: QuestionId (String)
resource "aws_dynamodb_table" "quiz_questions" {
  name         = "${var.project_name}-quiz-questions"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "QuestionId"

  attribute {
    name = "QuestionId"
    type = "S"
  }

  point_in_time_recovery {
    enabled = false
  }

  tags = {
    Name        = "${var.project_name}-quiz-questions"
    Application = "${var.project_name}-quiz-lambda"
  }
}

# 3. Quiz Rooms Table
# PK: RoomId (String)
resource "aws_dynamodb_table" "quiz_rooms" {
  name         = "${var.project_name}-quiz-rooms"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "RoomId"

  attribute {
    name = "RoomId"
    type = "S"
  }

  point_in_time_recovery {
    enabled = false
  }

  tags = {
    Name        = "${var.project_name}-quiz-rooms"
    Application = "${var.project_name}-quiz-lambda"
  }
}

# 4. Document Context Table
# PK: SessionId (String), SK: Filename (String)
resource "aws_dynamodb_table" "document_context" {
  name         = "${var.project_name}-document-context"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "SessionId"
  range_key    = "Filename"

  attribute {
    name = "SessionId"
    type = "S"
  }

  attribute {
    name = "Filename"
    type = "S"
  }

  point_in_time_recovery {
    enabled = false
  }

  tags = {
    Name        = "${var.project_name}-document-context"
    Application = "${var.project_name}-chatbot-lambda"
  }
}
