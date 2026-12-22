data "aws_caller_identity" "current" {}

# ---- GitHub OIDC: AWS trusts tokens signed by GitHub Actions ---------------------------------
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
  thumbprint_list = [
    "6938fd4d98bab03faadb97b34396831e3780aea1",
    "1c58a3a8518e8759bf075b76b750d4f2df264fcd",
  ]
}

# ---- ECR: one repository per service --------------------------------------------------------
resource "aws_ecr_repository" "service" {
  for_each = var.services

  name                 = "vetautet-${each.key}"
  image_tag_mutability = "IMMUTABLE" # a pushed :<sha> can never be overwritten
  force_delete         = true        # learning setup: let terraform destroy remove repos with images

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "service" {
  for_each   = aws_ecr_repository.service
  repository = each.value.name

  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "keep the last ${var.images_to_keep} images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = var.images_to_keep
      }
      action = { type = "expire" }
    }]
  })
}

# ---- IAM role GitHub Actions assumes to push images -----------------------------------------
data "aws_iam_policy_document" "github_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values   = [for ref in var.allowed_refs : "${var.github_subject_prefix}:ref:${ref}"]
    }
  }
}

resource "aws_iam_role" "github_actions" {
  name               = "vetautet-github-actions"
  assume_role_policy = data.aws_iam_policy_document.github_trust.json
}

data "aws_iam_policy_document" "push_to_ecr" {
  statement {
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"] # this action has no resource-level scoping
  }

  statement {
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:BatchGetImage",
      "ecr:GetDownloadUrlForLayer",
      "ecr:InitiateLayerUpload",
      "ecr:UploadLayerPart",
      "ecr:CompleteLayerUpload",
      "ecr:PutImage",
    ]
    resources = [for repo in aws_ecr_repository.service : repo.arn]
  }
}

# CD: after pushing, CI tells the app server to deploy through SSM Run Command - no SSH,
# no open port. Limited to instances tagged Project=vetautet and the stock shell document.
data "aws_iam_policy_document" "deploy_via_ssm" {
  statement {
    actions   = ["ssm:SendCommand"]
    resources = ["arn:aws:ec2:${var.region}:${data.aws_caller_identity.current.account_id}:instance/*"]
    condition {
      test     = "StringEquals"
      variable = "ssm:resourceTag/Project"
      values   = ["vetautet"]
    }
  }

  statement {
    actions   = ["ssm:SendCommand"]
    resources = ["arn:aws:ssm:${var.region}::document/AWS-RunShellScript"]
  }

  # Reading results and finding the instance; these actions have no resource-level scoping.
  statement {
    actions   = ["ssm:ListCommandInvocations", "ssm:GetCommandInvocation", "ec2:DescribeInstances"]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "deploy_via_ssm" {
  name   = "deploy-vetautet-via-ssm"
  role   = aws_iam_role.github_actions.id
  policy = data.aws_iam_policy_document.deploy_via_ssm.json
}

resource "aws_iam_role_policy" "push_to_ecr" {
  name   = "push-to-vetautet-ecr"
  role   = aws_iam_role.github_actions.id
  policy = data.aws_iam_policy_document.push_to_ecr.json
}
