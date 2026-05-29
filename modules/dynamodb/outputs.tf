output "chat_history_table_name" {
  description = "The name of the chat history DynamoDB table."
  value       = aws_dynamodb_table.chat_history.name
}

output "chat_history_table_arn" {
  description = "The ARN of the chat history DynamoDB table."
  value       = aws_dynamodb_table.chat_history.arn
}

output "quiz_questions_table_name" {
  description = "The name of the quiz questions DynamoDB table."
  value       = aws_dynamodb_table.quiz_questions.name
}

output "quiz_questions_table_arn" {
  description = "The ARN of the quiz questions DynamoDB table."
  value       = aws_dynamodb_table.quiz_questions.arn
}

output "quiz_rooms_table_name" {
  description = "The name of the quiz rooms DynamoDB table."
  value       = aws_dynamodb_table.quiz_rooms.name
}

output "quiz_rooms_table_arn" {
  description = "The ARN of the quiz rooms DynamoDB table."
  value       = aws_dynamodb_table.quiz_rooms.arn
}

output "document_context_table_name" {
  description = "The name of the document context DynamoDB table."
  value       = aws_dynamodb_table.document_context.name
}

output "document_context_table_arn" {
  description = "The ARN of the document context DynamoDB table."
  value       = aws_dynamodb_table.document_context.arn
}
