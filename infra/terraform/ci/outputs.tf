output "role_arn" {
  description = "GitHub repo variable AWS_ROLE_ARN"
  value       = aws_iam_role.github_actions.arn
}

output "registry" {
  description = "ECR registry host"
  value       = "${data.aws_caller_identity.current.account_id}.dkr.ecr.${var.region}.amazonaws.com"
}

output "repositories" {
  value = { for k, r in aws_ecr_repository.service : k => r.repository_url }
}
