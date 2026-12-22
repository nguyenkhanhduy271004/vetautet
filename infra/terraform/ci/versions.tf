terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # State is local (terraform.tfstate in this folder, gitignored) for now.
  # Moving it to S3 so CI and teammates share it is a later lesson.
}

provider "aws" {
  region = var.region

  # Added to every resource that supports tags, so the console shows what owns what.
  default_tags {
    tags = {
      Project   = "vetautet"
      Stack     = "ci"
      ManagedBy = "terraform"
    }
  }
}
