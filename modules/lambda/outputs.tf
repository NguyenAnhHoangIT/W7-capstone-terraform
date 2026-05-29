output "chatbot_lambda_arn" {
  description = "The ARN of the Chatbot Lambda function."
  value       = aws_lambda_function.chatbot.arn
}

output "chatbot_lambda_name" {
  description = "The name of the Chatbot Lambda function."
  value       = aws_lambda_function.chatbot.function_name
}

output "quiz_lambda_arn" {
  description = "The ARN of the Quiz Lambda function."
  value       = aws_lambda_function.quiz.arn
}

output "quiz_lambda_name" {
  description = "The name of the Quiz Lambda function."
  value       = aws_lambda_function.quiz.function_name
}

output "extractor_lambda_arn" {
  description = "The ARN of the Extractor Lambda function."
  value       = aws_lambda_function.extractor.arn
}

output "extractor_lambda_name" {
  description = "The name of the Extractor Lambda function."
  value       = aws_lambda_function.extractor.function_name
}
