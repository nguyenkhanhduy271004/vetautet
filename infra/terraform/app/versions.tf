terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    bucket       = "vetautet-tfstate-231266553307"
    key          = "app/terraform.tfstate"
    region       = "ap-south-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project   = "vetautet"
      Stack     = "app"
      ManagedBy = "terraform"
    }
  }
}

# VPC and subnet IDs come from the network config's state, not copy-pasted IDs.
data "terraform_remote_state" "network" {
  backend = "s3"
  config = {
    bucket = "vetautet-tfstate-231266553307"
    key    = "network/terraform.tfstate"
    region = "ap-south-1"
  }
}
