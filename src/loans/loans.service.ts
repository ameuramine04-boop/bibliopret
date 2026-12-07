import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import { Book } from '../entities/book.entity.js';
import { Loan } from '../entities/loan.entity.js';
import { Member, MemberStatus } from '../entities/member.entity.js';
import { CreateLoanDto } from './dto/create-loan.dto.js';

@Injectable()
export class LoansService {
  constructor(private readonly dataSource: DataSource) {}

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

      // RM2: Un membre SUSPENDED ne peut pas emprunter (403)
      if (member.status === MemberStatus.SUSPENDED) {
        throw new ForbiddenException('Suspended members cannot borrow books');
      }

      // RM1: Un livre sans exemplaire disponible ne peut pas etre emprunte (409)
      if (book.availableCopies <= 0) {
        throw new ConflictException('No available copies for this book');
      }

      // RM3: Un membre a 3 emprunts en cours au maximum (409)
      const activeLoansCount = await manager.count(Loan, {
        where: { memberId: member.id, returnedAt: IsNull() },
      });
      if (activeLoansCount >= 3) {
        throw new ConflictException(
          'Member has reached the maximum of 3 active loans',
        );
      }

      // RM4: Un membre n'emprunte pas deux fois le meme livre en meme temps (409)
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

      // RM5: dueDate calculee par le serveur (+14 jours)
      const borrowedAt = new Date();
      const dueDate = new Date(
        borrowedAt.getTime() + 14 * 24 * 60 * 60 * 1000,
      );

      // RM6: Diminuer availableCopies de 1 dans la transaction
      book.availableCopies -= 1;
      await manager.save(Book, book);

      const loan = manager.create(Loan, {
        book,
        bookId: book.id,
        member,
        memberId: member.id,
        borrowedAt,
        dueDate,
        returnedAt: null,
        penalty: 0,
      });

      return manager.save(Loan, loan);
    });
  }

  findAll(): Promise<Loan[]> {
    return this.dataSource.getRepository(Loan).find({
      relations: { book: true, member: true },
      order: { id: 'ASC' },
    });
  }
}