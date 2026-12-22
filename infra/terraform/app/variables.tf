variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "instance_type" {
  description = "8 GB RAM is the floor for the whole stack (JVM, NestJS + embedding model, Next.js, 2x MySQL, Postgres, Redis, Kafka). m7i-flex.large is the largest free-tier-eligible type in this account."
  type        = string
  default     = "m7i-flex.large"
}

variable "ami_id" {
  description = "Amazon Linux 2023 x86_64 image the instance was launched from (al2023-ami-2023.12.20261219.0). Pinned: a newer AMI would mean a new instance."
  type        = string
  default     = "ami-0960c2f9139091f16"
}

variable "root_volume_gb" {
  description = "Images (java/nestjs/fe/mysql/kafka) + data + room for the next deploy's images"
  type        = number
  default     = 30
}
