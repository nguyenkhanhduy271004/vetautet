# Terraform cho vetautet

```
infra/terraform/
├── bootstrap/   S3 bucket chứa state của mọi config khác (state của chính nó để local)
├── ci/          ECR, GitHub OIDC provider, IAM role cho CI   (state: s3://…/ci/)
├── network/     VPC 10.20.0.0/16, 2 subnet public + 2 private (2 AZ), IGW, route table   (state: s3://…/network/)
└── app/         EC2 vetautet-app (m7i-flex.large, AL2023), IAM role + instance profile, security group 80/443   (state: s3://…/app/)
                 đọc VPC/subnet từ state của network/ qua terraform_remote_state
```

## Cài công cụ (Windows, làm 1 lần)

```powershell
winget install Hashicorp.Terraform Amazon.AWSCLI
```
Mở terminal mới rồi kiểm tra: `terraform -version` (cần ≥ 1.10), `aws --version` (cần ≥ 2.32 để có `aws login`).

## Đăng nhập AWS từ máy (không tạo access key)

```powershell
aws login --profile vetautet --region ap-south-1
aws sts get-caller-identity --profile vetautet     # phải hiện account 231266553307
$env:AWS_PROFILE = "vetautet"   # cho Terraform biết dùng profile nào (trong cửa sổ PowerShell này)
```
Dùng profile riêng tên `vetautet` để không đụng các profile AWS khác trên máy. Tên profile không ghi vào code Terraform: sau này chạy trong CI sẽ dùng OIDC, ở đó không có profile.
`aws login` mở trình duyệt, dùng phiên đăng nhập console và cấp credentials tạm thời. Không có access key dài hạn nào nằm trên máy.

## Lịch sử

Tài nguyên CI ban đầu được tạo bằng CloudFormation, sau đó (2026-12-22) được chuyển sang Terraform bằng `import`: đặt `DeletionPolicy: Retain`, xoá stack, rồi import 9 tài nguyên. Từ giờ chỉ sửa bằng Terraform, không sửa tay trên console.

## Dùng hằng ngày

```powershell
terraform fmt       # format code
terraform validate  # kiểm tra cú pháp
terraform plan      # xem sẽ thay đổi gì: luôn chạy trước apply
terraform apply
```

## Khái niệm chính

| Khái niệm | Ở đây |
|---|---|
| **provider** | `hashicorp/aws`: plugin nói chuyện với AWS API |
| **resource** | thứ Terraform tạo và quản lý (`aws_ecr_repository`…) |
| **data** | thứ chỉ đọc (`aws_caller_identity` lấy account ID) |
| **for_each** | 1 khối code, 4 repo ECR, từ `var.services` |
| **state** | Terraform ghi nhớ tài nguyên nào ứng với code nào. `ci/` lưu state trên S3 (có versioning nên quay lại bản cũ được). `bootstrap/` để local |
| **backend** | nơi lưu state (`backend.tf`). Đổi backend thì chạy `terraform init -migrate-state` |
| **lock** | `use_lockfile = true`: khi một người đang `apply`, người khác (hoặc CI) phải chờ |
| **import** | nhận tài nguyên đã có vào state thay vì tạo mới |
| **plan / apply** | xem trước, rồi mới thực hiện |
