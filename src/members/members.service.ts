import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Member, MemberStatus } from '../entities/member.entity.js';
import { CreateMemberDto } from './dto/create-member.dto.js';
import { UpdateMemberDto } from './dto/update-member.dto.js';

@Injectable()
export class MembersService {
  constructor(
    @InjectRepository(Member)
    private readonly membersRepository: Repository<Member>,
  ) {}

  async create(dto: CreateMemberDto): Promise<Member> {
    const existing = await this.membersRepository.findOne({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('A member with this email already exists');
    }

    const member = this.membersRepository.create({
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      status: dto.status ?? MemberStatus.ACTIVE,
    });

    return this.membersRepository.save(member);
  }

  findAll(): Promise<Member[]> {
    return this.membersRepository.find({ order: { id: 'ASC' } });
  }

  async findOne(id: number): Promise<Member> {
    const member = await this.membersRepository.findOne({ where: { id } });
    if (!member) {
      throw new NotFoundException(`Member #${id} not found`);
    }
    return member;
  }

  async update(id: number, dto: UpdateMemberDto): Promise<Member> {
    const member = await this.findOne(id);

    if (dto.email && dto.email !== member.email) {
      const existing = await this.membersRepository.findOne({
        where: { email: dto.email },
      });
      if (existing) {
        throw new ConflictException('A member with this email already exists');
      }
    }

    if (dto.firstName !== undefined) member.firstName = dto.firstName;
    if (dto.lastName !== undefined) member.lastName = dto.lastName;
    if (dto.email !== undefined) member.email = dto.email;
    if (dto.status !== undefined) member.status = dto.status;

    return this.membersRepository.save(member);
  }

  async remove(id: number): Promise<{ deleted: boolean; id: number }> {
    const member = await this.findOne(id);
    await this.membersRepository.remove(member);
    return { deleted: true, id };
  }
}