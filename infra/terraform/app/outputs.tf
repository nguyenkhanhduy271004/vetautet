output "instance_id" {
  value = aws_instance.app.id
}

output "public_ip" {
  description = "Elastic IP: fixed across stop/start; the DNS records point here"
  value       = aws_eip.app.public_ip
}

output "security_group_id" {
  value = aws_security_group.app.id
}
