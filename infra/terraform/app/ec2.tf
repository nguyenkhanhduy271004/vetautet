resource "aws_instance" "app" {
  ami                    = var.ami_id
  instance_type          = var.instance_type
  subnet_id              = data.terraform_remote_state.network.outputs.public_subnet_ids[0] # ap-south-1a
  vpc_security_group_ids = [aws_security_group.app.id]
  iam_instance_profile   = aws_iam_instance_profile.ec2.name
  # no key_name: nobody SSHes in, Session Manager is the way in

  # Docker, compose plugin, ECR credential helper, 4 GB swap. Runs once, on first boot.
  user_data = file("${path.module}/user-data.sh")

  root_block_device {
    volume_size = var.root_volume_gb
    volume_type = "gp3"
    # Launched unencrypted from the console. Flipping this to true replaces the instance
    # (EBS encryption can't be turned on in place) - worth doing before real data lands on it.
    encrypted = false
  }

  # IMDSv2 only: blocks SSRF tricks that steal the role's credentials from 169.254.169.254
  metadata_options {
    http_tokens                 = "required"
    http_endpoint               = "enabled"
    http_put_response_hop_limit = 2 # containers sit one network hop further than the host
  }

  tags        = { Name = "vetautet-app" }
  volume_tags = { Name = "vetautet-app" }

  lifecycle {
    # user_data only runs on first boot; editing the script must not rebuild a running server
    ignore_changes = [user_data]
  }
}
