terraform {
  required_version = ">= 1.11" # write-only attributes (password_wo) and ephemeral resources

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    bucket       = "vetautet-tfstate-231266553307"
    key          = "data/terraform.tfstate"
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
      Stack     = "data"
      ManagedBy = "terraform"
    }
  }
}

data "terraform_remote_state" "network" {
  backend = "s3"
  config = {
    bucket = "vetautet-tfstate-231266553307"
    key    = "network/terraform.tfstate"
    region = "ap-south-1"
  }
}

# The app server's security group: the only thing allowed to reach the databases.
data "terraform_remote_state" "app" {
  backend = "s3"
  config = {
    bucket = "vetautet-tfstate-231266553307"
    key    = "app/terraform.tfstate"
    region = "ap-south-1"
  }
}
