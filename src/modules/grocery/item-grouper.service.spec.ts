import { GoogleGenAI } from '@google/genai';
import { Repository } from 'typeorm';
import { GroceryGroup } from 'src/database/typeorm-entities/grocery-group.entity';
import { TransactionItem } from 'src/database/typeorm-entities/transaction-item.entity';
import { ItemGrouperService } from './item-grouper.service';

describe('ItemGrouperService', () => {
  const create = jest.fn();
  const client = { interactions: { create } } as unknown as GoogleGenAI;
  const history = [
    { description: 'COCA COLA 1,75L', groupId: 'soda' },
    { description: 'Coca Cola 1,75l', groupId: 'old-choice' },
  ];
  const chain = {
    innerJoin: () => chain,
    select: () => chain,
    addSelect: () => chain,
    where: () => chain,
    orderBy: () => chain,
    getRawMany: () => Promise.resolve(history),
  };
  const repository = {
    createQueryBuilder: () => chain,
  } as unknown as Repository<TransactionItem>;
  const groups = [
    { id: 'soda', name: 'Soft drinks' },
    { id: 'dairy', name: 'Dairy & Eggs' },
  ] as GroceryGroup[];

  beforeEach(() => create.mockReset());

  it('uses the latest past choice first, asks the model for the rest, and drops invalid answers', async () => {
    create.mockResolvedValue({
      output_text: JSON.stringify({
        items: [
          { index: 0, groupId: 'dairy' }, // known from history already
          { index: 1, groupId: 'dairy' },
          { index: 2, groupId: 'made-up' },
          { index: 9, groupId: 'dairy' },
        ],
      }),
    });
    const service = new ItemGrouperService(repository, client);

    const result = await service.suggest(
      'user',
      ['  coca cola 1,75l ', 'TEJ 2,8% 1L', 'Mystery'],
      groups,
    );

    expect(result).toEqual(['soda', 'dairy', null]);
    const [[request]] = create.mock.calls as [[{ input: string }]];
    expect(request.input).toContain('1 | TEJ 2,8% 1L');
    expect(request.input).not.toContain('0 | ');
    expect(request.input).toContain('coca cola 1,75l → Soft drinks');
  });

  it('falls back to history only when the model fails or is not set up', async () => {
    create.mockRejectedValue(new Error('quota'));
    const items = ['Coca Cola 1,75L', 'Bread'];

    expect(
      await new ItemGrouperService(repository, client).suggest(
        'user',
        items,
        groups,
      ),
    ).toEqual(['soda', null]);
    expect(
      await new ItemGrouperService(repository, null).suggest(
        'user',
        items,
        groups,
      ),
    ).toEqual(['soda', null]);
  });
});
