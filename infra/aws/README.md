# AWS cho vetautet

Đi từng bước. Hiện mới có bước **CI → ECR**.

```
push code → GitHub Actions: test → build image → push lên ECR   (CI, đã có)
          → ECS / EC2 kéo image về chạy                           (CD, bước sau)
```

## Bước 1: chuẩn bị tài khoản AWS (làm 1 lần)

1. Đăng nhập bằng root, bật **MFA** cho root (IAM → Security credentials).
2. Billing → **Budgets** → tạo budget 10 USD/tháng có gửi email cảnh báo.
3. Xác định **region** sẽ dùng cho mọi bước:
   - Tài khoản đăng ký kiểu thường (không phải *Sign up for AWS (advanced)*): AWS tự gán **một** region theo quốc gia trong địa chỉ liên hệ, và không đổi được. Region đó là cái hiện ở góc phải console khi mở CloudFormation hoặc ECR (ví dụ `ap-northeast-1` Tokyo, `ap-south-1` Mumbai, `ap-southeast-2` Sydney).
   - Tài khoản advanced: tự chọn, nên dùng `ap-southeast-1` (Singapore) vì gần Việt Nam.

   Các lệnh và biến bên dưới ghi `<REGION>`: thay bằng region của bạn.

## Bước 2: tạo ECR + IAM role cho GitHub (CloudFormation)

File `ci-bootstrap.yml` tạo:

| Tài nguyên | Để làm gì |
|---|---|
| OIDC provider `token.actions.githubusercontent.com` | AWS tin token do GitHub Actions ký |
| ECR `vetautet-java`, `vetautet-nestjs`, `vetautet-fe` | Nơi chứa image. Tag bất biến, quét lỗ hổng khi push, giữ 30 image gần nhất |
| IAM role `vetautet-github-actions` | GitHub Actions "đóng vai" role này để push image. Chỉ chấp nhận push từ `main`, `develop`, `release/*` và tag `v*` của repo này |

Làm trên console:

1. CloudFormation → **Create stack** → *With new resources* → **Upload a template file** → chọn `infra/aws/ci-bootstrap.yml`.
2. Stack name: `vetautet-ci`. Giữ nguyên tham số. `GitHubSubjectPrefix` phải khớp với tiền tố `sub` trong token OIDC của repo. Repo này dùng *immutable subject* của GitHub (`repo:owner@id/repo@id`) chứ không phải `repo:owner/repo`. Xem giá trị bằng `gh api repos/OWNER/REPO/actions/oidc/customization/sub`, trường `sub_claim_prefix`. Nếu tài khoản đã có GitHub OIDC provider thì đặt `CreateOidcProvider = false`.
3. Ở bước cuối, tick *I acknowledge that AWS CloudFormation might create IAM resources with custom names* → Submit.
4. Khi stack báo `CREATE_COMPLETE`, mở tab **Outputs** và copy `RoleArn`.

Hoặc dùng CLI:

```bash
aws cloudformation deploy --region <REGION> --stack-name vetautet-ci \
  --template-file infra/aws/ci-bootstrap.yml --capabilities CAPABILITY_NAMED_IAM
aws cloudformation describe-stacks --region <REGION> --stack-name vetautet-ci \
  --query "Stacks[0].Outputs" --output table
```

## Bước 3: khai báo cho GitHub

Repo → Settings → Secrets and variables → Actions → tab **Variables** → New repository variable:

| Tên | Giá trị |
|---|---|
| `AWS_ROLE_ARN` | `RoleArn` vừa copy |
| `AWS_REGION` | region của bạn, ví dụ `ap-northeast-1` |
| `NEXT_PUBLIC_API_URL` | (tuỳ chọn) URL API mà FE gọi. Chưa có thì bỏ qua |

Mấy giá trị này là **Variables, không phải Secrets**: role ARN không phải bí mật, vì nếu không đi qua OIDC từ đúng repo thì không ai dùng được nó. Ngoài ra workflow cần đọc `vars.AWS_ROLE_ARN` trong `if:` để quyết định có chạy job hay không, mà GitHub cho đọc `vars` ở đó còn `secrets` thì không.

Chưa đặt `AWS_ROLE_ARN` thì job `build-and-push` sẽ **skipped**, CI vẫn xanh.

## Bước 4: kiểm tra

Push một thay đổi trong `java/`, `nestjs/` hoặc `fe/` lên `main` → mở tab Actions → job `build-and-push` sẽ in URI image trong Summary.
Trên console: ECR → Repositories → `vetautet-java` → thấy image có tag là commit SHA.

## Chi phí

ECR tính khoảng 0,10 USD/GB/tháng. 3 repo, mỗi repo giữ tối đa 30 image, thường tốn dưới 1–2 USD/tháng. IAM và OIDC miễn phí.
Muốn dọn sạch: xoá hết image trong 3 repo, rồi xoá stack `vetautet-ci`.
