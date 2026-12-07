import {
  Column,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import type { Loan } from './loan.entity.js';

@Entity('books')
export class Book {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 150 })
  title: string;

  @Column({ type: 'varchar', length: 100 })
  author: string;

  @Column({ type: 'varchar', length: 13, unique: true })
  isbn: string;

  @Column({ type: 'int' })
  totalCopies: number;

  @Column({ type: 'int' })
  availableCopies: number;

  @OneToMany('Loan', 'book')
  loans: Relation<Loan>[];
}