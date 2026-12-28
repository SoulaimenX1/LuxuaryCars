import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateReviewDto } from './dto/review.dto.js';

const check = (extra: object) =>
  validate(plainToInstance(CreateReviewDto, { reservationNumber: 'RES-2026-000001', rating: 5, ...extra }));

describe('CreateReviewDto', () => {
  it('accepts short comments, since the form presents them as optional', async () => {
    expect(await check({ title: 'OK', comment: 'Top', serviceRating: 5, serviceComment: 'Bien' })).toHaveLength(0);
  });

  it('still rejects comments that are too long', async () => {
    expect(await check({ comment: 'a'.repeat(1501) })).toHaveLength(1);
  });
});
