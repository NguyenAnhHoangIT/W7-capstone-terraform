terraform {
  required_providers {
    aws = {
      source                = "hashicorp/aws"
      configuration_aliases = [ aws.us_east_1 ]
    }
  }
}

# 1. Fetch ACM Certificate if custom domain is provided
data "aws_acm_certificate" "domain_cert" {
  count    = var.custom_domain_name != "" ? 1 : 0
  domain   = var.custom_domain_name
  statuses = ["ISSUED"]
  provider = aws.us_east_1
}

# 2. CloudFront Distribution
resource "aws_cloudfront_distribution" "cdn" {
  enabled             = true
  is_ipv6_enabled     = true
  default_root_object = "index.html"
  aliases             = var.custom_domain_name != "" ? [var.custom_domain_name] : []

  # Origin 1: S3 Frontend website hosting
  origin {
    domain_name              = var.fe_bucket_domain_name
    origin_id                = "S3-Frontend"
    origin_access_control_id = var.cloudfront_oac_id
  }

  # Origin 2: API Gateway Endpoint
  origin {
    # Extract domain name only (stripping https:// and path if present)
    domain_name = replace(replace(var.api_endpoint, "https://", ""), "/$default", "")
    origin_id   = "APIGateway-Backend"

    custom_origin_config {
      http_port                = 80
      https_port               = 443
      origin_protocol_policy   = "https-only"
      origin_ssl_protocols     = ["TLSv1.2"]
      origin_read_timeout      = 30
      origin_keepalive_timeout = 5
    }
  }

  # Cache Behavior 1: Default (S3 static frontend website)
  default_cache_behavior {
    allowed_methods  = ["GET", "HEAD", "OPTIONS"]
    cached_methods   = ["GET", "HEAD"]
    target_origin_id = "S3-Frontend"
    compress         = true # Enable dynamic Brotli/Gzip compression

    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }

    viewer_protocol_policy = "redirect-to-https"
    min_ttl                = 0
    default_ttl            = 3600
    max_ttl                = 86400
  }

  # Cache Behavior 2: Dynamic API (/api/* routed straight to API Gateway)
  ordered_cache_behavior {
    path_pattern     = "/api/*"
    allowed_methods  = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods   = ["GET", "HEAD"]
    target_origin_id = "APIGateway-Backend"
    compress         = true # Compress dynamic JSON payloads

    # Forward headers and parameters to support REST behaviors
    forwarded_values {
      query_string = true
      headers      = ["Accept", "Authorization", "Content-Type", "Origin", "Referer"]
      cookies {
        forward = "all"
      }
    }

    viewer_protocol_policy = "https-only"

    # Disable caching to ensure API requests execute Lambda immediately
    min_ttl     = 0
    default_ttl = 0
    max_ttl     = 0
  }

  # Geographic restrictions (none)
  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  # SSL/TLS Viewer Certificate settings
  viewer_certificate {
    cloudfront_default_certificate = var.custom_domain_name == "" ? true : false
    acm_certificate_arn            = var.custom_domain_name != "" ? data.aws_acm_certificate.domain_cert[0].arn : null
    ssl_support_method             = var.custom_domain_name != "" ? "sni-only" : null
    minimum_protocol_version       = var.custom_domain_name != "" ? "TLSv1.2_2021" : "TLSv1.2_2021"
  }

  # Custom error responses for SPA routing (e.g. React/Vue router support)
  custom_error_response {
    error_code            = 403
    response_code         = 200
    response_page_path    = "/index.html"
    error_caching_min_ttl = 10
  }

  custom_error_response {
    error_code            = 404
    response_code         = 200
    response_page_path    = "/index.html"
    error_caching_min_ttl = 10
  }

  tags = {
    Name        = "${var.project_name}-cloudfront"
    Application = "${var.project_name}-cloudfront"
  }
}

# 3. S3 Frontend website Bucket Policy (Attach strictly here to break the cyclic dependency)
resource "aws_s3_bucket_policy" "fe_host" {
  bucket = var.fe_bucket_id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "AllowCloudFrontOACReadOnly"
        Effect = "Allow"
        Principal = {
          Service = "cloudfront.amazonaws.com"
        }
        Action   = "s3:GetObject"
        Resource = "${var.fe_bucket_arn}/*"
        Condition = {
          StringEquals = {
            "AWS:SourceArn" = aws_cloudfront_distribution.cdn.arn
          }
        }
      }
    ]
  })
}

# 4. Route 53 DNS Record pointing to CloudFront (Optional/Variable-driven)
data "aws_route53_zone" "primary" {
  count = var.create_route53_record ? 1 : 0
  name  = var.route53_zone_name
}

resource "aws_route53_record" "cdn_alias" {
  count           = var.create_route53_record ? 1 : 0
  zone_id         = data.aws_route53_zone.primary[0].zone_id
  name            = var.custom_domain_name
  type            = "A"
  allow_overwrite = true

  alias {
    name                   = aws_cloudfront_distribution.cdn.domain_name
    zone_id                = aws_cloudfront_distribution.cdn.hosted_zone_id
    evaluate_target_health = false
  }
}

