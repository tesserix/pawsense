terraform {
  required_version = ">= 1.11, < 2.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "= 5.100.0" }
  }
  backend "s3" {
    bucket       = "sst-state-atsmomkcmkhe"
    key          = "terraform/pawsense/library/library.tfstate"
    region       = "ap-south-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region              = "ap-south-1"
  allowed_account_ids = ["838547582458"]
}

module "vet" {
  source     = "./modules/reference_library"
  bucket     = "pawsense-production-vet-838547582458-ap-south-1"
  reader_arn = "arn:aws:iam::838547582458:role/pawsense-production-runtime"
  prefix     = "references"
}

output "bucket" {
  value = module.vet.name
}
