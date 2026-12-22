# State lives in S3 (bucket created by ../bootstrap), not on one laptop.
# use_lockfile: Terraform writes a .tflock object next to the state while it runs, so two
# "terraform apply" at the same time (you + CI) can't corrupt it. No DynamoDB table needed.
# Backend blocks can't use variables, hence the literal values.
terraform {
  backend "s3" {
    bucket       = "vetautet-tfstate-231266553307"
    key          = "ci/terraform.tfstate"
    region       = "ap-south-1"
    encrypt      = true
    use_lockfile = true
  }
}
