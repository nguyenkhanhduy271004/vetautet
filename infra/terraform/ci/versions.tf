terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # State backend: see backend.tf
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
