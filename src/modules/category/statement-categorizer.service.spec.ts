import { GoogleGenAI } from '@google/genai';
import { CategoryKind } from 'src/database/enums/category-kind.enum';
import { CategoryService } from './category.service';
import { StatementCategorizerService } from './statement-categorizer.service';

describe('StatementCategorizerService', () => {
  const create = jest.fn();
  const client = { interactions: { create } } as unknown as GoogleGenAI;
  const node = (id: string, kind: CategoryKind, children: string[] = []) => ({
    id,
    name: id,
    icon: '',
    color: '',
    kind,
    parentId: null,
    children: children.map((child) => ({
      id: child,
      name: child,
      icon: '',
      color: '',
      kind,
      parentId: id,
    })),
  });
  const categoryService = {
    findTree: jest
      .fn()
      .mockResolvedValue([
        node('food', CategoryKind.EXPENSE, ['groceries']),
        node('salary', CategoryKind.INCOME),
      ]),
    categoriesByVendor: jest.fn().mockResolvedValue(
      new Map<string, string | null>([
        ['lidl', 'groceries'],
        ['uber eats', null],
      ]),
    ),
  } as unknown as CategoryService;

  beforeEach(() => create.mockReset());

  it('uses history first, asks the model only for the rest, and drops invalid answers', async () => {
    create.mockResolvedValue({
      output_text: JSON.stringify({
        items: [
          { index: 0, categoryId: 'salary' }, // already known from history
          { index: 1, categoryId: 'groceries' },
          { index: 2, categoryId: 'salary' }, // income category for money out
          { index: 3, categoryId: 'made-up' },
          { index: 4, categoryId: 'salary' },
        ],
      }),
    });
    const service = new StatementCategorizerService(categoryService, client);

    const result = await service.suggest('user', [
      { description: ' LIDL ', amount: -10 },
      { description: 'POS 1234 SPAR BUDAPEST', amount: -5 },
      { description: 'Netflix', amount: -9 },
      { description: 'Something', amount: -1 },
      { description: 'ACME PAYROLL', amount: 2000 },
    ]);

    expect(result).toEqual([
      { categoryId: 'groceries', source: 'history' },
      { categoryId: 'groceries', source: 'model' },
      null,
      null,
      { categoryId: 'salary', source: 'model' },
    ]);
    const [[request]] = create.mock.calls as [[{ input: string }]];
    const content = request.input;
    expect(content).not.toContain('0 | -10 | ');
    expect(content).toContain('1 | -5 | POS 1234 SPAR BUDAPEST');
    expect(content).toContain('lidl → food > groceries');
  });

  it('guesses nothing for a merchant filed under several categories, and does not ask the model', async () => {
    const service = new StatementCategorizerService(categoryService, client);

    await expect(
      service.suggest('user', [{ description: 'Uber Eats', amount: -20 }]),
    ).resolves.toEqual([{ categoryId: null, source: 'varies' }]);
    expect(create).not.toHaveBeenCalled();
  });

  it('returns history only when the model fails or is not set up', async () => {
    create.mockRejectedValue(new Error('overloaded'));
    const items = [
      { description: 'Lidl', amount: -3 },
      { description: 'Unknown', amount: -3 },
    ];
    const expected = [{ categoryId: 'groceries', source: 'history' }, null];

    expect(
      await new StatementCategorizerService(categoryService, client).suggest(
        'user',
        items,
      ),
    ).toEqual(expected);
    expect(
      await new StatementCategorizerService(categoryService, null).suggest(
        'user',
        items,
      ),
    ).toEqual(expected);
  });
});
