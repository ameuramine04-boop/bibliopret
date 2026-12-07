import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, IsNull, LessThan } from 'typeorm';
import { Book } from '../entities/book.entity.js';
import { Loan } from '../entities/loan.entity.js';
import { Member, MemberStatus } from '../entities/member.entity.js';
import { CreateLoanDto } from './dto/create-loan.dto.js';

@Injectable()
export class LoansService {
  private static readonly LOAN_DURATION_DAYS = 14;
  private static readonly MS_PER_DAY = 24 * 60 * 60 * 1000;
  private static readonly PENALTY_PER_DAY = 0.5;
  private static readonly MAX_PENALTY = 10;
  private static readonly SUSPENSION_THRESHOLD_DAYS = 7;

  constructor(private readonly dataSource: DataSource) {}

  private computeDueDate(borrowedAt: Date): Date {
    return new Date(
      borrowedAt.getTime() +
        LoansService.LOAN_DURATION_DAYS * LoansService.MS_PER_DAY,
    );
  }

  private computeLateDays(dueDate: Date, returnedAt: Date): number {
    const diffMs = returnedAt.getTime() - dueDate.getTime();
    if (diffMs <= 0) {
      return 0;
    }
    return Math.ceil(diffMs / LoansService.MS_PER_DAY);
  }

  private computePenalty(lateDays: number): number {
    if (lateDays <= 0) {
      return 0;
    }
    const rawPenalty = lateDays * LoansService.PENALTY_PER_DAY;
    return Number(Math.min(rawPenalty, LoansService.MAX_PENALTY).toFixed(2));
  }

  async create(dto: CreateLoanDto): Promise<Loan> {
    return this.dataSource.transaction(async (manager) => {
      const book = await manager.findOne(Book, { where: { id: dto.bookId } });
      if (!book) {
        throw new NotFoundException(`Book #${dto.bookId} not found`);
      }

      const member = await manager.findOne(Member, {
        where: { id: dto.memberId },
      });
      if (!member) {
        throw new NotFoundException(`Member #${dto.memberId} not found`);
      }

      if (member.status === MemberStatus.SUSPENDED) {
        throw new ForbiddenException('Suspended members cannot borrow books');
      }

      if (book.availableCopies <= 0) {
        throw new ConflictException('No available copies for this book');
      }

      const activeLoansCount = await manager.count(Loan, {
        where: { memberId: member.id, returnedAt: IsNull() },
      });
      if (activeLoansCount >= 3) {
        throw new ConflictException(
          'Member has reached the maximum of 3 active loans',
        );
      }

      const duplicateActiveLoan = await manager.findOne(Loan, {
        where: {
          memberId: member.id,
          bookId: book.id,
          returnedAt: IsNull(),
        },
      });
      if (duplicateActiveLoan) {
        throw new ConflictException(
          'Member already has an active loan for this book',
        );
      }

      const borrowedAt = new Date();
      const dueDate = this.computeDueDate(borrowedAt);

      await manager.decrement(Book, { id: book.id }, 'availableCopies', 1);

      const loan = manager.create(Loan, {
        bookId: book.id,
        memberId: member.id,
        borrowedAt,
        dueDate,
        returnedAt: null,
        penalty: 0,
      });

      const savedLoan = await manager.save(Loan, loan);
      const updatedBook = await manager.findOne(Book, {
        where: { id: book.id },
      });
      if (updatedBook) {
        savedLoan.book = updatedBook;
      }

      return savedLoan;
    });
  }

  async returnBook(loanId: number): Promise<Loan> {
    return this.dataSource.transaction(async (manager) => {
      const loan = await manager.findOne(Loan, {
        where: { id: loanId },
        relations: { book: true, member: true },
      });

      if (!loan) {
        throw new NotFoundException(`Loan #${loanId} not found`);
      }

      if (loan.returnedAt !== null) {
        throw new ConflictException(`Loan #${loanId} has already been returned`);
      }

      const returnedAt = new Date();
      const lateDays = this.computeLateDays(new Date(loan.dueDate), returnedAt);
      const penalty = this.computePenalty(lateDays);

      loan.returnedAt = returnedAt;
      loan.penalty = penalty;

      await manager.increment(Book, { id: loan.bookId }, 'availableCopies', 1);

      if (lateDays > LoansService.SUSPENSION_THRESHOLD_DAYS) {
        const member = await manager.findOne(Member, {
          where: { id: loan.memberId },
        });
        if (member) {
          member.status = MemberStatus.SUSPENDED;
          await manager.save(Member, member);
          loan.member = member;
        }
      }

      const savedLoan = await manager.save(Loan, loan);
      const updatedBook = await manager.findOne(Book, {
        where: { id: loan.bookId },
      });
      if (updatedBook) {
        savedLoan.book = updatedBook;
      }

      return savedLoan;
    });
  }

  findAll(): Promise<Loan[]> {
    return this.dataSource.getRepository(Loan).find({
      relations: { book: true, member: true },
      order: { id: 'ASC' },
    });
  }

  findOverdue(now: Date = new Date()): Promise<Loan[]> {
    return this.dataSource.getRepository(Loan).find({
      where: {
        returnedAt: IsNull(),
        dueDate: LessThan(now),
      },
      relations: { book: true, member: true },
      order: { dueDate: 'ASC' },
    });
  }
}