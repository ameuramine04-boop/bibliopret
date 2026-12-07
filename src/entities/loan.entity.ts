import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import type { Book } from './book.entity.js';
import type { Member } from './member.entity.js';

@Entity('loans')
export class Loan {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne('Book', 'loans', { nullable: false })
  @JoinColumn({ name: 'bookId' })
  book: Relation<Book>;

  @Column({ type: 'int' })
  bookId: number;

  @ManyToOne('Member', 'loans', { nullable: false })
  @JoinColumn({ name: 'memberId' })
  member: Relation<Member>;

  @Column({ type: 'int' })
  memberId: number;

  @Column({ type: 'datetime' })
  borrowedAt: Date;

  @Column({ type: 'datetime' })
  dueDate: Date;

  @Column({ type: 'datetime', nullable: true, default: null })
  returnedAt: Date | null;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 0,
    transformer: {
      to: (value?: number) => value ?? 0,
      from: (value: string | number | null) => (value === null ? 0 : Number(value)),
    },
  })
  penalty: number;
}