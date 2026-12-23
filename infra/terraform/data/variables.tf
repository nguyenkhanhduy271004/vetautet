variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "instance_class" {
  description = "Smallest class: 2 vCPU (burstable), 1 GB RAM. Graviton (t4g) is ~10% cheaper than t3."
  type        = string
  default     = "db.t4g.micro"
}

variable "backup_retention_days" {
  description = "Automated backups / point-in-time restore window. The account's free plan rejects anything above 1; raise it after upgrading the plan."
  type        = number
  default     = 1
}

variable "secrets_path" {
  description = "SSM Parameter Store folder holding the app's secrets (read by deploy.sh on the server)"
  type        = string
  default     = "/vetautet/prod"
}
