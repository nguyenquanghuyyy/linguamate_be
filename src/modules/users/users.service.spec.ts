import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { EnglishLevel, UserRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      update: jest.Mock;
    };
  };

  const sampleUser = {
    id: 'user-a',
    email: 'a@example.com',
    fullName: 'User A',
    role: UserRole.LEARNER,
    englishLevel: EnglishLevel.ELEMENTARY,
    learningGoal: 'Giao tiếp tự tin',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it('updates learner profile fields cleanly', async () => {
    prisma.user.update.mockResolvedValue({
      ...sampleUser,
      fullName: 'Nguyen Minh',
      englishLevel: EnglishLevel.INTERMEDIATE,
    });

    const updated = await service.updateProfile('user-a', {
      fullName: '  Nguyen Minh  ',
      englishLevel: EnglishLevel.INTERMEDIATE,
      learningGoal: '  Luyện phát âm Mỹ  ',
    });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-a' },
        data: {
          fullName: 'Nguyen Minh',
          englishLevel: EnglishLevel.INTERMEDIATE,
          learningGoal: 'Luyện phát âm Mỹ',
        },
      }),
    );
    expect(updated.englishLevel).toBe(EnglishLevel.INTERMEDIATE);
  });

  it('blocks a learner from accessing another user profile (ERR-02)', async () => {
    await expect(
      service.getByIdForOwnerOrAdmin('user-b', {
        userId: 'user-a',
        email: 'a@example.com',
        role: UserRole.LEARNER,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows owner to read own profile by ID', async () => {
    prisma.user.findUnique.mockResolvedValue(sampleUser);

    const profile = await service.getByIdForOwnerOrAdmin('user-a', {
      userId: 'user-a',
      email: 'a@example.com',
      role: UserRole.LEARNER,
    });

    expect(profile.id).toBe('user-a');
  });

  it('throws NotFoundException when profile does not exist', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.getProfile('missing')).rejects.toThrow(
      NotFoundException,
    );
  });
});
