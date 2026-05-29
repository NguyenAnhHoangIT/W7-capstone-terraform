output "knowledge_base_id" {
  value       = aws_bedrockagent_knowledge_base.kb.id
  description = "The unique identifier of the Bedrock Knowledge Base"
}

output "knowledge_base_arn" {
  value       = aws_bedrockagent_knowledge_base.kb.arn
  description = "The ARN of the Bedrock Knowledge Base"
}

output "agent_id" {
  value       = aws_bedrockagent_agent.agent.id
  description = "The unique identifier of the Bedrock Agent"
}

output "agent_alias_id" {
  value       = aws_bedrockagent_agent_alias.agent_alias.agent_alias_id
  description = "The unique identifier of the Bedrock Agent Alias"
}

output "opensearch_collection_arn" {
  value       = aws_opensearchserverless_collection.kb_collection.arn
  description = "The ARN of the OpenSearch Serverless collection"
}
