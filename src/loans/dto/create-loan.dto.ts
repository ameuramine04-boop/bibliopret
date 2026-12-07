import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class CreateLoanDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  bookId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  memberId: number;
}