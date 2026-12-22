# Role the EC2 instance runs as: AWS hands the box short-lived credentials for it, so no
# access key ever sits on the disk.
data "aws_iam_policy_document" "ec2_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "ec2" {
  name               = "vetautet-ec2"
  description        = "EC2 app server: pull images from ECR, SSM access"
  assume_role_policy = data.aws_iam_policy_document.ec2_trust.json
}

# Session Manager shell + Run Command (how CI will deploy), instead of SSH on port 22
resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.ec2.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

# Pull images only - the server never needs to push or delete
resource "aws_iam_role_policy_attachment" "ecr_read" {
  role       = aws_iam_role.ec2.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly"
}

# deploy.sh reads the app's secrets from SSM Parameter Store - only under /vetautet/prod/.
# SecureStrings use the AWS-managed aws/ssm KMS key, whose key policy already lets SSM decrypt
# for any principal in the account that may read the parameter; no kms:Decrypt grant needed.
data "aws_caller_identity" "current" {}

data "aws_iam_policy_document" "read_secrets" {
  statement {
    actions   = ["ssm:GetParametersByPath", "ssm:GetParameters", "ssm:GetParameter"]
    resources = ["arn:aws:ssm:${var.region}:${data.aws_caller_identity.current.account_id}:parameter/vetautet/prod*"]
  }
}

resource "aws_iam_role_policy" "read_secrets" {
  name   = "read-vetautet-prod-secrets"
  role   = aws_iam_role.ec2.id
  policy = data.aws_iam_policy_document.read_secrets.json
}

# The wrapper that attaches a role to an instance (the console creates it silently).
resource "aws_iam_instance_profile" "ec2" {
  name = "vetautet-ec2"
  role = aws_iam_role.ec2.name
}
