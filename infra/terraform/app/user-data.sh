#!/bin/bash
# Runs once as root on first boot. Log: /var/log/cloud-init-output.log
set -euxo pipefail

# Docker engine, started now and on every boot
dnf install -y docker amazon-ecr-credential-helper git
systemctl enable --now docker

# Docker Compose v2 plugin (not packaged for Amazon Linux 2023)
mkdir -p /usr/local/lib/docker/cli-plugins
curl -fsSL https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64 \
  -o /usr/local/lib/docker/cli-plugins/docker-compose
chmod +x /usr/local/lib/docker/cli-plugins/docker-compose

# Pull from ECR with the instance role: no "docker login", no stored password
mkdir -p /root/.docker
echo '{"credsStore":"ecr-login"}' > /root/.docker/config.json

# 4 GB swap: a cushion so a memory spike slows the box down instead of killing a container
fallocate -l 4G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab