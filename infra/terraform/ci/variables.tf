variable "region" {
  description = "AWS region. A non-advanced AWS account has one fixed region (this one: Mumbai)."
  type        = string
  default     = "ap-south-1"
}

variable "services" {
  description = "One ECR repository vetautet-<name> per service image CI builds"
  type        = set(string)
  default     = ["java", "auth", "nestjs", "fe"]
}

variable "github_subject_prefix" {
  description = <<-EOT
    Start of the "sub" claim in this repo's GitHub OIDC tokens. The repo uses GitHub's immutable
    subject (owner@ownerId/repo@repoId), so a different repo re-created under the same name can't
    assume the role. Check: gh api repos/OWNER/REPO/actions/oidc/customization/sub (sub_claim_prefix)
  EOT
  type        = string
  default     = "repo:nguyenkhanhduy271004@149454856/vetautet@1502990297"
}

variable "allowed_refs" {
  description = "Git refs whose workflow runs may push images"
  type        = list(string)
  default     = ["refs/heads/main", "refs/heads/develop", "refs/heads/release/*", "refs/tags/v*"]
}

variable "images_to_keep" {
  description = "ECR lifecycle: keep this many most recent images per repository"
  type        = number
  default     = 30
}
