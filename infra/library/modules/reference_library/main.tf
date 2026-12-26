variable "bucket" {
  type = string
}
variable "reader_arn" {
  type = string
  validation {
    condition     = can(regex("^arn:aws:iam::[0-9]{12}:role/[a-zA-Z0-9_-]+$", var.reader_arn))
    error_message = "Use an explicit workload role."
  }
}
variable "prefix" {
  type = string
  validation {
    condition     = can(regex("^[a-z0-9_-]+$", var.prefix))
    error_message = "Use one literal folder name."
  }
}

resource "aws_s3_bucket" "library" {
  bucket = var.bucket
  lifecycle {
    prevent_destroy = true
  }
}
resource "aws_s3_bucket_versioning" "versions" {
  bucket = aws_s3_bucket.library.id
  versioning_configuration {
    status = "Enabled"
  }
}
resource "aws_s3_bucket_server_side_encryption_configuration" "encryption" {
  bucket = aws_s3_bucket.library.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}
resource "aws_s3_bucket_public_access_block" "private" {
  bucket                  = aws_s3_bucket.library.id
  block_public_acls       = true
  ignore_public_acls      = true
  block_public_policy     = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_policy" "access" {
  depends_on = [aws_s3_bucket_public_access_block.private]
  bucket     = aws_s3_bucket.library.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "RequireTLS"
        Effect    = "Deny"
        Principal = "*"
        Action    = "s3:*"
        Resource  = [aws_s3_bucket.library.arn, "${aws_s3_bucket.library.arn}/*"]
        Condition = { Bool = { "aws:SecureTransport" = "false" } }
      },
      {
        Sid       = "ListReferencePrefix"
        Effect    = "Allow"
        Principal = { AWS = var.reader_arn }
        Action    = "s3:ListBucket"
        Resource  = aws_s3_bucket.library.arn
        Condition = { StringLike = { "s3:prefix" = "${var.prefix}/*" } }
      },
      {
        Sid       = "ReadReferenceObjects"
        Effect    = "Allow"
        Principal = { AWS = var.reader_arn }
        Action    = "s3:GetObject"
        Resource  = "${aws_s3_bucket.library.arn}/${var.prefix}/*"
      }
    ]
  })
}
output "name" {
  value = aws_s3_bucket.library.id
}
