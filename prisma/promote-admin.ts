import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const rawEmail = process.argv[2]?.trim().toLowerCase();
  if (!rawEmail) {
    console.error(
      'Vui lòng nhập email tài khoản cần nâng quyền Admin.\nVí dụ: npm run admin:promote -- your-email@example.com',
    );
    process.exit(1);
  }

  const user = await prisma.user.findUnique({ where: { email: rawEmail } });
  if (!user) {
    console.error(
      `Không tìm thấy tài khoản với email "${rawEmail}". Hãy đăng ký tài khoản trên giao diện trước rồi chạy lại lệnh này.`,
    );
    process.exit(1);
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { role: UserRole.ADMIN },
    select: { id: true, email: true, fullName: true, role: true },
  });

  console.log(
    `Đã nâng quyền thành công: ${updated.email} (${updated.fullName ?? 'Không tên'}) -> ${updated.role}`,
  );
}

main()
  .catch((error) => {
    console.error('Lỗi khi nâng quyền Admin:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
