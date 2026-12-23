# Firewall of the databases: MySQL and Postgres ports, and only from instances carrying the
# app server's security group. A security group as the source (not an IP range) keeps working
# when the server's IP changes or a second app server is added.
resource "aws_security_group" "db" {
  name        = "vetautet-db"
  description = "vetautet RDS: MySQL/Postgres only from the app server"
  vpc_id      = data.terraform_remote_state.network.outputs.vpc_id

  ingress {
    description     = "MySQL from the app server"
    from_port       = 3306
    to_port         = 3306
    protocol        = "tcp"
    security_groups = [data.terraform_remote_state.app.outputs.security_group_id]
  }

  ingress {
    description     = "PostgreSQL from the app server"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [data.terraform_remote_state.app.outputs.security_group_id]
  }

  # RDS never opens connections itself; replies to the app go out regardless (stateful).
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "vetautet-db" }
}

# Where RDS may place the databases: the two private subnets (no route to the internet).
# RDS requires subnets in at least two AZs even for a single-AZ instance.
resource "aws_db_subnet_group" "private" {
  name        = "vetautet-private"
  description = "Private subnets of the vetautet VPC for RDS"
  subnet_ids  = data.terraform_remote_state.network.outputs.private_subnet_ids
}
