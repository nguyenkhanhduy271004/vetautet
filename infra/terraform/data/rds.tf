# Master passwords live only in SSM Parameter Store (the app reads the same values there).
# Read as *ephemeral* and passed through password_wo ("write-only"), they are sent to AWS but
# never written to the Terraform state. To rotate: change the parameter, then bump
# the matching *_password_version below and apply.
ephemeral "aws_ssm_parameter" "mysql_password" {
  arn             = "arn:aws:ssm:${var.region}:${data.aws_caller_identity.current.account_id}:parameter${var.secrets_path}/MYSQL_ROOT_PASSWORD"
  with_decryption = true
}

ephemeral "aws_ssm_parameter" "postgres_password" {
  arn             = "arn:aws:ssm:${var.region}:${data.aws_caller_identity.current.account_id}:parameter${var.secrets_path}/NOTIFY_DB_PASSWORD"
  with_decryption = true
}

data "aws_caller_identity" "current" {}

locals {
  # Settings both databases share
  common = {
    instance_class          = var.instance_class
    allocated_storage       = 20 # GiB, the minimum
    max_allocated_storage   = 40 # storage autoscaling ceiling (it only grows, never shrinks)
    storage_type            = "gp3"
    storage_encrypted       = true # can't be turned on after creation
    multi_az                = false
    publicly_accessible     = false
    backup_retention_period = var.backup_retention_days
  }
}

# ---- MySQL: order service (database "vetautet") + auth (database "vetautet_auth") ----------
# Created in the console first, then imported (imports.tf).
resource "aws_db_instance" "mysql" {
  identifier = "vetautet-mysql"

  engine                     = "mysql"
  engine_version             = "8.4.13" # version it was created with; later minors arrive via auto upgrade
  auto_minor_version_upgrade = true
  # 8.0 left standard support on 2026-07-31; never fall into paid Extended Support silently.
  engine_lifecycle_support = "open-source-rds-extended-support-disabled"
  parameter_group_name     = "default.mysql8.4"

  instance_class          = local.common.instance_class
  allocated_storage       = local.common.allocated_storage
  max_allocated_storage   = local.common.max_allocated_storage
  storage_type            = local.common.storage_type
  storage_encrypted       = local.common.storage_encrypted
  multi_az                = local.common.multi_az
  publicly_accessible     = local.common.publicly_accessible
  backup_retention_period = local.common.backup_retention_period

  db_name                   = "vetautet"
  username                  = "admin"
  password_wo               = ephemeral.aws_ssm_parameter.mysql_password.value
  password_wo_version       = 1
  port                      = 3306
  db_subnet_group_name      = aws_db_subnet_group.private.name
  vpc_security_group_ids    = [aws_security_group.db.id]
  copy_tags_to_snapshot     = true
  deletion_protection       = true # refuse deletes, terraform destroy included
  skip_final_snapshot       = false
  final_snapshot_identifier = "vetautet-mysql-final"
  apply_immediately         = true # don't wait for the weekly maintenance window

  lifecycle {
    # auto_minor_version_upgrade moves 8.4.13 -> 8.4.x by itself; don't fight it
    ignore_changes = [engine_version]
  }
}

# ---- PostgreSQL: notifications (pg-boss) + chatbot knowledge graph ---------------------------
# Created by Terraform. Postgres 15+ on RDS forces SSL (rds.force_ssl=1 in default.postgres17).
resource "aws_db_instance" "postgres" {
  identifier = "vetautet-postgres"

  engine                     = "postgres"
  engine_version             = "17" # same major as the postgres:17 container the app was built against
  auto_minor_version_upgrade = true
  engine_lifecycle_support   = "open-source-rds-extended-support-disabled"
  parameter_group_name       = "default.postgres17"

  instance_class          = local.common.instance_class
  allocated_storage       = local.common.allocated_storage
  max_allocated_storage   = local.common.max_allocated_storage
  storage_type            = local.common.storage_type
  storage_encrypted       = local.common.storage_encrypted
  multi_az                = local.common.multi_az
  publicly_accessible     = local.common.publicly_accessible
  backup_retention_period = local.common.backup_retention_period

  db_name                   = "vetautet_notify"
  username                  = "vetautet"
  password_wo               = ephemeral.aws_ssm_parameter.postgres_password.value
  password_wo_version       = 1
  port                      = 5432
  db_subnet_group_name      = aws_db_subnet_group.private.name
  vpc_security_group_ids    = [aws_security_group.db.id]
  copy_tags_to_snapshot     = true
  deletion_protection       = true
  skip_final_snapshot       = false
  final_snapshot_identifier = "vetautet-postgres-final"
  apply_immediately         = true
}

# ---- Endpoints for the app: deploy.sh loads everything under /vetautet/prod as env vars ------
# Plain String (not secret). The server's role already may read /vetautet/prod*.
resource "aws_ssm_parameter" "mysql_host" {
  name  = "${var.secrets_path}/MYSQL_HOST"
  type  = "String"
  value = aws_db_instance.mysql.address
}

resource "aws_ssm_parameter" "postgres_host" {
  name  = "${var.secrets_path}/POSTGRES_HOST"
  type  = "String"
  value = aws_db_instance.postgres.address
}
