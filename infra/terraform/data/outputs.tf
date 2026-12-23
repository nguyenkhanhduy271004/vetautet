output "mysql_address" {
  value = aws_db_instance.mysql.address
}

output "postgres_address" {
  value = aws_db_instance.postgres.address
}

output "db_security_group_id" {
  value = aws_security_group.db.id
}
