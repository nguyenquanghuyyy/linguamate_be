import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  englishLevel: true,
  learningGoal: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy thông tin tài khoản.');
    }

    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const data: {
      fullName?: string | null;
      englishLevel?: UpdateProfileDto['englishLevel'];
      learningGoal?: string | null;
    } = {};

    if (dto.fullName !== undefined) {
      data.fullName = dto.fullName.trim() || null;
    }
    if (dto.englishLevel !== undefined) {
      data.englishLevel = dto.englishLevel;
    }
    if (dto.learningGoal !== undefined) {
      data.learningGoal = dto.learningGoal.trim() || null;
    }

    return this.prisma.user.update({
      where: { id: userId },
      data,
      select: SAFE_USER_SELECT,
    });
  }

  async getByIdForOwnerOrAdmin(
    targetUserId: string,
    requester: AuthenticatedUser,
  ) {
    if (
      requester.userId !== targetUserId &&
      requester.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền truy cập dữ liệu của tài khoản khác.',
      );
    }

    return this.getProfile(targetUserId);
  }
}
