import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Book } from '../entities/book.entity.js';
import { CreateBookDto } from './dto/create-book.dto.js';
import { UpdateBookDto } from './dto/update-book.dto.js';

@Injectable()
export class BooksService {
  constructor(
    @InjectRepository(Book)
    private readonly booksRepository: Repository<Book>,
  ) {}

  async create(dto: CreateBookDto): Promise<Book> {
    const existing = await this.booksRepository.findOne({
      where: { isbn: dto.isbn },
    });
    if (existing) {
      throw new ConflictException('A book with this ISBN already exists');
    }

    const book = this.booksRepository.create({
      title: dto.title,
      author: dto.author,
      isbn: dto.isbn,
      totalCopies: dto.totalCopies,
      availableCopies: dto.totalCopies,
    });

    return this.booksRepository.save(book);
  }

  findAll(): Promise<Book[]> {
    return this.booksRepository.find({ order: { id: 'ASC' } });
  }

  async findOne(id: number): Promise<Book> {
    const book = await this.booksRepository.findOne({ where: { id } });
    if (!book) {
      throw new NotFoundException(`Book #${id} not found`);
    }
    return book;
  }

  async update(id: number, dto: UpdateBookDto): Promise<Book> {
    const book = await this.findOne(id);

    if (dto.isbn && dto.isbn !== book.isbn) {
      const existing = await this.booksRepository.findOne({
        where: { isbn: dto.isbn },
      });
      if (existing) {
        throw new ConflictException('A book with this ISBN already exists');
      }
    }

    if (dto.totalCopies !== undefined) {
      const borrowedCount = book.totalCopies - book.availableCopies;
      if (dto.totalCopies < borrowedCount) {
        throw new ConflictException(
          'totalCopies cannot be lower than currently borrowed copies',
        );
      }
      book.totalCopies = dto.totalCopies;
      book.availableCopies = dto.totalCopies - borrowedCount;
    }

    if (dto.title !== undefined) book.title = dto.title;
    if (dto.author !== undefined) book.author = dto.author;
    if (dto.isbn !== undefined) book.isbn = dto.isbn;

    return this.booksRepository.save(book);
  }

  async remove(id: number): Promise<{ deleted: boolean; id: number }> {
    const book = await this.findOne(id);
    await this.booksRepository.remove(book);
    return { deleted: true, id };
  }
}