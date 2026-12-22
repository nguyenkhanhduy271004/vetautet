# Firewall on the instance. Only web ports are open; no SSH (SSM instead), and none of the
# internal service / database ports - those stay reachable only inside the box.
resource "aws_security_group" "app" {
  name        = "vetautet-app"
  description = "vetautet app server: HTTP/HTTPS from internet, no SSH"
  vpc_id      = data.terraform_remote_state.network.outputs.vpc_id

  ingress {
    description = "HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # Outbound open: ECR pulls, dnf, Gemini API, SSM. Replies to these are let back in
  # automatically (security groups are stateful).
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "vetautet-app" }
}
