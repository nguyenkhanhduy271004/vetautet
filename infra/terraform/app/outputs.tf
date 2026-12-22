output "instance_id" {
  value = aws_instance.app.id
}

output "public_ip" {
  description = "Changes on every stop/start until an Elastic IP is attached"
  value       = aws_instance.app.public_ip
}

output "security_group_id" {
  value = aws_security_group.app.id
}
