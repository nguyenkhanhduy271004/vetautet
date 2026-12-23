# Fixed public IP for the app server, so DNS (duynk.asia) survives stop/start.
# Without it AWS hands out a new public IP on every start. Billed like any public IPv4
# (~0.005 USD/h), and unlike the auto-assigned one it is billed while the instance is stopped too.
resource "aws_eip" "app" {
  domain   = "vpc"
  instance = aws_instance.app.id

  tags = { Name = "vetautet-app" }
}
