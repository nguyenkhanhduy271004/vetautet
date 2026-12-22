variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "vpc_cidr" {
  description = "Address range of the VPC. 10.20.x.x so it doesn't overlap the account's existing 10.0.0.0/16 devops-vpc (matters if they're ever peered)."
  type        = string
  default     = "10.20.0.0/16"
}

variable "az_count" {
  description = "How many availability zones to spread subnets over. 2 is the minimum RDS and load balancers accept."
  type        = number
  default     = 2
}
