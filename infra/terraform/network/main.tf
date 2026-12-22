data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  azs = slice(data.aws_availability_zones.available.names, 0, var.az_count)
}

# ---- VPC: our own private network inside AWS -----------------------------------------------
resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true # instances get DNS names; needed by SSM and RDS endpoints

  tags = { Name = "vetautet" }
}

# ---- Public subnets: reachable from the internet (EC2 web server lives here) ----------------
# cidrsubnet("10.20.0.0/16", 8, 0) = 10.20.0.0/24, (…, 1) = 10.20.1.0/24 ...
resource "aws_subnet" "public" {
  count = var.az_count

  vpc_id                  = aws_vpc.main.id
  cidr_block              = cidrsubnet(var.vpc_cidr, 8, count.index)
  availability_zone       = local.azs[count.index]
  map_public_ip_on_launch = true

  tags = { Name = "vetautet-public-${local.azs[count.index]}", Tier = "public" }
}

# ---- Private subnets: no route to/from the internet (databases later: RDS, ElastiCache) -----
# No NAT gateway (~35 USD/month): nothing in here needs to reach the internet yet.
resource "aws_subnet" "private" {
  count = var.az_count

  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 8, count.index + 10) # 10.20.10.0/24, 10.20.11.0/24
  availability_zone = local.azs[count.index]

  tags = { Name = "vetautet-private-${local.azs[count.index]}", Tier = "private" }
}

# ---- Internet gateway + route: what makes the public subnets public ------------------------
resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = "vetautet" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"                  # everything not inside the VPC ...
    gateway_id = aws_internet_gateway.main.id # ... goes out through the internet gateway
  }

  tags = { Name = "vetautet-public" }
}

resource "aws_route_table_association" "public" {
  count          = var.az_count
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

# Private subnets keep the VPC's main route table: only local (in-VPC) traffic.
