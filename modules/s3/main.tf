resource "random_string" "suffix" {
  length  = 6
  special = false
  upper   = false
}

# 1. Frontend Hosting S3 Bucket (Private, accessed strictly via CloudFront OAC)
resource "aws_s3_bucket" "fe_host" {
  bucket        = var.fe_bucket_name != "" ? var.fe_bucket_name : lower("${var.project_name}-fe-host-${random_string.suffix.result}")
  force_destroy = true

  tags = {
    Name        = "${var.project_name}-fe-host"
    Application = "${var.project_name}-fe-host"
  }
}

# Block all public access for Frontend S3 Bucket
resource "aws_s3_bucket_public_access_block" "fe_host" {
  bucket = aws_s3_bucket.fe_host.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Enable encryption for security best practices
resource "aws_s3_bucket_server_side_encryption_configuration" "fe_host" {
  bucket = aws_s3_bucket.fe_host.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# 2. Vector Store S3 Bucket (Private, accessed strictly by Chatbot Lambda)
resource "aws_s3_bucket" "vector_store" {
  bucket        = var.vector_bucket_name != "" ? var.vector_bucket_name : lower("${var.project_name}-vector-store-${random_string.suffix.result}")
  force_destroy = true

  tags = {
    Name        = "${var.project_name}-vector-store"
    Application = "${var.project_name}-chatbot-lambda"
  }
}

# Block all public access for Vector S3 Bucket
resource "aws_s3_bucket_public_access_block" "vector_store" {
  bucket = aws_s3_bucket.vector_store.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Enable encryption for Vector S3 Bucket
resource "aws_s3_bucket_server_side_encryption_configuration" "vector_store" {
  bucket = aws_s3_bucket.vector_store.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# 2b. Raw Uploads S3 Bucket (Private, triggers Extractor Lambda)
resource "aws_s3_bucket" "raw_uploads" {
  bucket        = lower("${var.project_name}-raw-uploads-${random_string.suffix.result}")
  force_destroy = true

  tags = {
    Name        = "${var.project_name}-raw-uploads"
    Application = "${var.project_name}-raw-storage"
  }
}

resource "aws_s3_bucket_public_access_block" "raw_uploads" {
  bucket = aws_s3_bucket.raw_uploads.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "raw_uploads" {
  bucket = aws_s3_bucket.raw_uploads.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# 3. CloudFront Origin Access Control (OAC)
resource "aws_cloudfront_origin_access_control" "oac" {
  name                              = "${var.project_name}-oac"
  description                       = "OAC for CloudFront access to S3 private frontend website bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# 4. Dynamic Asset Migration: Auto-upload static images to S3
resource "aws_s3_object" "assets" {
  for_each = fileset("${path.root}/HexaBrain-Hackathon/src/assets", "*")

  bucket        = aws_s3_bucket.fe_host.id
  key           = "assets/${each.value}"
  source        = "${path.root}/HexaBrain-Hackathon/src/assets/${each.value}"
  cache_control = "public, max-age=31536000, immutable" # Enable permanent browser caching for game assets
  content_type = lookup(
    {
      "png"  = "image/png"
      "jpg"  = "image/jpeg"
      "jpeg" = "image/jpeg"
      "gif"  = "image/gif"
      "avif" = "image/avif"
      "svg"  = "image/svg+xml"
    },
    element(split(".", each.value), length(split(".", each.value)) - 1),
    "application/octet-stream"
  )
  etag = filemd5("${path.root}/HexaBrain-Hackathon/src/assets/${each.value}")
}

# 5. S3 Event Notification to trigger Extractor Lambda on PDF upload
resource "aws_s3_bucket_notification" "uploads_trigger" {
  bucket = aws_s3_bucket.raw_uploads.id

  lambda_function {
    lambda_function_arn = var.extractor_lambda_arn
    events              = ["s3:ObjectCreated:*"]
    filter_prefix       = "uploads/"
  }
}

# 6. S3 CORS configuration for Raw Uploads to support direct presigned PUT uploads from the web app
resource "aws_s3_bucket_cors_configuration" "raw_uploads_cors" {
  bucket = aws_s3_bucket.raw_uploads.id

  cors_rule {
    allowed_headers = ["*"]
    allowed_methods = ["PUT", "POST", "GET", "HEAD"]
    allowed_origins = ["https://hexacode.codes", "http://localhost:5173"]
    expose_headers  = ["ETag"]
    max_age_seconds = 3000
  }
}

