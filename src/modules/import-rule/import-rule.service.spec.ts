import { DataSource, Repository } from 'typeorm';
import { ImportRule } from 'src/database/typeorm-entities/import-rule.entity';
import { Transaction } from 'src/database/typeorm-entities/transaction.entity';
import { TransactionKind } from 'src/database/enums/transaction-kind.enum';
import { CategoryService } from 'src/modules/category/category.service';
import { ImportRuleService } from './import-rule.service';

describe('ImportRuleService', () => {
  const ruleRepository = { find: jest.fn(), findOne: jest.fn() };
  const where = jest.fn();
  const query = {
    innerJoin: () => query,
    select: () => query,
    where: () => query,
    andWhere: (sql: string, params?: object) => {
      where(sql, params);
      return query;
    },
    getRawMany: jest.fn(),
  };
  const transactionRepository = { createQueryBuilder: () => query };
  const manager = { update: jest.fn() };
  const dataSource = {
    transaction: (work: (m: typeof manager) => Promise<unknown>) =>
      work(manager),
  };
  const service = new ImportRuleService(
    ruleRepository as unknown as Repository<ImportRule>,
    transactionRepository as unknown as Repository<Transaction>,
    dataSource as unknown as DataSource,
    {} as CategoryService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('leaves out category rules whose category is gone', async () => {
    ruleRepository.find.mockResolvedValue([
      {
        id: 'a',
        pattern: 'netflix',
        action: 'category',
        category: { id: 'subs' },
      },
      { id: 'b', pattern: 'old', action: 'category', category: null },
      { id: 'c', pattern: 'apple pay', action: 'transfer', category: null },
    ]);
    expect((await service.findAll('user')).map((r) => r.id)).toEqual([
      'a',
      'c',
    ]);
  });

  it('matches the pattern literally and turns matches into lone transfer sides', async () => {
    ruleRepository.findOne.mockResolvedValue({
      id: 'r',
      pattern: ' 100%_off ',
      action: 'transfer',
      category: null,
    });
    query.getRawMany.mockResolvedValue([{ id: 't1' }, { id: 't2' }]);

    await expect(service.apply('user', 'r')).resolves.toEqual({ updated: 2 });

    expect(where).toHaveBeenCalledWith(expect.stringContaining('ILIKE'), {
      like: '%100\\%\\_off%',
    });
    const changes = manager.update.mock.calls.map(
      ([, , fields]) => fields as { kind: string; transferId: string },
    );
    expect(changes.map((c) => c.kind)).toEqual([
      TransactionKind.TRANSFER,
      TransactionKind.TRANSFER,
    ]);
    expect(changes[0].transferId).not.toBe(changes[1].transferId);
  });
});
