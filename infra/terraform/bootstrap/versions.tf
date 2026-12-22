terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # Chicken-and-egg: this config creates the bucket every other config keeps its state in,
  # so its own (tiny) state stays local. If it's ever lost, re-import the bucket:
  #   terraform import aws_s3_bucket.state vetautet-tfstate-<account id>
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project   = "vetautet"
      Stack     = "bootstrap"
      ManagedBy = "terraform"
    }
  }
}

variable "region" {
  type    = string
  default = "ap-south-1"
}
