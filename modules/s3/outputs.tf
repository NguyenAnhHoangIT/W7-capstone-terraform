output "fe_bucket_id" {
  description = "The ID of the S3 Frontend bucket."
  value       = aws_s3_bucket.fe_host.id
}

output "fe_bucket_arn" {
  description = "The ARN of the S3 Frontend bucket."
  value       = aws_s3_bucket.fe_host.arn
}

output "fe_bucket_domain_name" {
  description = "The regional domain name of the Frontend bucket."
  value       = aws_s3_bucket.fe_host.bucket_regional_domain_name
}

output "vector_bucket_id" {
  description = "The ID of the S3 Vector store bucket."
  value       = aws_s3_bucket.vector_store.id
}

output "vector_bucket_arn" {
  description = "The ARN of the S3 Vector store bucket."
  value       = aws_s3_bucket.vector_store.arn
}

output "raw_bucket_id" {
  description = "The ID of the S3 Raw uploads bucket."
  value       = aws_s3_bucket.raw_uploads.id
}

output "raw_bucket_arn" {
  description = "The ARN of the S3 Raw uploads bucket."
  value       = aws_s3_bucket.raw_uploads.arn
}

output "cloudfront_oac_id" {
  description = "The ID of the CloudFront Origin Access Control (OAC) resource."
  value       = aws_cloudfront_origin_access_control.oac.id
}
