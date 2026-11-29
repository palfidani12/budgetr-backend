import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RecurringTransaction } from 'src/database/typeorm-entities/recurring-transaction.entity';
import { RecurrenceFrequency } from 'src/database/enums/recurrence-frequency.enum';
import { MoneyPocket } from 'src/database/typeorm-entities/money-pocket.entity';
import { CategoryService } from 'src/modules/category/category.service';
import { CreateRecurringDto } from './dto/create-recurring.dto';
import { UpdateRecurringDto } from './dto/update-recurring.dto';
import { RecurringRunnerService } from './recurring-runner.service';
import { isValidDate, occurrenceDate, todayUtc } from './recurrence';

export type RecurringView = {
  id: string;
  name: string;
  vendorName: string;
  amount: number;
  currency: string;
  frequency: RecurringTransaction['frequency'];
  interval: number;
  startDate: string;
  endDate: string | null;
  nextRunDate: string | null;
  active: boolean;
  occurrencesCreated: number;
  moneyPocket: { id: string; name: string };
  category: { id: string; name: string; icon: string; color: string } | null;
};

export type UpcomingOccurrence = {
  recurringId: string;
  date: string;
  name: string;
  amount: number;
  currency: string;
  moneyPocketName: string;
  category: RecurringView['category'];
};

const toView = (r: RecurringTransaction): RecurringView => ({
  id: r.id,
  name: r.name,
  vendorName: r.vendorName,
  amount: r.amount,
  currency: r.currency,
  frequency: r.frequency,
  interval: r.interval,
  startDate: r.startDate,
  endDate: r.endDate,
  nextRunDate: r.nextRunDate,
  active: r.active,
  occurrencesCreated: r.occurrencesCreated,
  moneyPocket: { id: r.moneyPocket.id, name: r.moneyPocket.name },
  category: r.category
    ? {
        id: r.category.id,
        name: r.category.name,
        icon: r.category.icon,
        color: r.category.color,
      }
    : null,
});

@Injectable()
export class RecurringService {
  constructor(
    @InjectRepository(RecurringTransaction)
    private recurringRepository: Repository<RecurringTransaction>,
    @InjectRepository(MoneyPocket)
    private moneyPocketRepository: Repository<MoneyPocket>,
    private categoryService: CategoryService,
    private runner: RecurringRunnerService,
  ) {}

  private findOwnedEntity(userId: string, id: string) {
    return this.recurringRepository.findOne({
      where: { id, moneyPocket: { user: { id: userId } } },
      relations: ['moneyPocket', 'category'],
    });
  }

  async findOne(userId: string, id: string) {
    const recurring = await this.findOwnedEntity(userId, id);
    if (!recurring) {
      throw new NotFoundException('Recurring transaction not found');
    }
    return toView(recurring);
  }

  async findAll(userId: string) {
    const all = await this.recurringRepository.find({
      where: { moneyPocket: { user: { id: userId } } },
      relations: ['moneyPocket', 'category'],
      order: { nextRunDate: { direction: 'ASC', nulls: 'LAST' }, name: 'ASC' },
    });
    return all.map(toView);
  }

  async create(userId: string, dto: CreateRecurringDto) {
    if (!isValidDate(dto.startDate)) {
      throw new BadRequestException(
        'startDate must be a valid YYYY-MM-DD date',
      );
    }
    if (
      dto.endDate &&
      (!isValidDate(dto.endDate) || dto.endDate < dto.startDate)
    ) {
      throw new BadRequestException(
        'endDate must be a valid date on or after startDate',
      );
    }
    const pocket = await this.moneyPocketRepository.findOneBy({
      id: dto.moneyPocketId,
      user: { id: userId },
    });
    if (!pocket) {
      throw new BadRequestException('Money pocket not found with given id');
    }
    const category = await this.categoryService.resolveForTransaction(
      userId,
      dto.categoryId,
    );

    const saved = await this.recurringRepository.save(
      this.recurringRepository.create({
        amount: dto.amount,
        name: dto.name.trim(),
        vendorName: dto.vendorName?.trim() ?? '',
        currency: pocket.currency,
        startDate: dto.startDate,
        endDate: dto.endDate ?? null,
        frequency: dto.frequency,
        interval: dto.interval ?? 1,
        nextRunDate: dto.startDate,
        moneyPocket: { id: pocket.id },
        category: category ? { id: category.id } : null,
      }),
    );

    // A start date of today or earlier is created right away
    await this.runner.processOne(saved.id);
    return this.findOne(userId, saved.id);
  }

  async update(userId: string, id: string, dto: UpdateRecurringDto) {
    const recurring = await this.findOwnedEntity(userId, id);
    if (!recurring) {
      throw new NotFoundException('Recurring transaction not found');
    }

    if (dto.amount !== undefined) recurring.amount = dto.amount;
    if (dto.name !== undefined) recurring.name = dto.name.trim();
    if (dto.vendorName !== undefined)
      recurring.vendorName = dto.vendorName.trim();
    if (dto.active !== undefined) recurring.active = dto.active;
    const category = await this.categoryService.resolveForTransaction(
      userId,
      dto.categoryId,
    );
    if (category !== undefined) recurring.category = category;

    if (dto.endDate !== undefined) {
      if (
        dto.endDate &&
        (!isValidDate(dto.endDate) || dto.endDate < recurring.startDate)
      ) {
        throw new BadRequestException(
          'endDate must be a valid date on or after startDate',
        );
      }
      recurring.endDate = dto.endDate ?? null;
      // Re-derive the next date: an earlier end can finish the schedule,
      // a later (or removed) end can restart one that had finished
      const next = occurrenceDate(
        recurring.startDate,
        recurring.frequency,
        recurring.interval,
        recurring.occurrencesCreated,
      );
      recurring.nextRunDate =
        recurring.endDate && next > recurring.endDate ? null : next;
    }

    // Only the schedule's own fields change; the account is never re-saved
    await this.recurringRepository.save({
      ...recurring,
      moneyPocket: { id: recurring.moneyPocket.id },
    } as RecurringTransaction);
    // Resuming a paused schedule fills in what it missed
    await this.runner.processOne(id);
    return this.findOne(userId, id);
  }

  /** Stops the schedule. Transactions it already created are kept. */
  async remove(userId: string, id: string) {
    const recurring = await this.findOwnedEntity(userId, id);
    if (!recurring) {
      throw new NotFoundException('Recurring transaction not found');
    }
    await this.recurringRepository.softRemove(recurring);
    return { id };
  }

  /** Occurrences due within the next `days` days, soonest first. */
  async upcoming(userId: string, days = 30, today = todayUtc()) {
    const until = occurrenceDate(today, RecurrenceFrequency.DAILY, 1, days);
    const schedules = (await this.findAll(userId)).filter(
      (r) => r.active && r.nextRunDate,
    );

    const occurrences: UpcomingOccurrence[] = [];
    for (const schedule of schedules) {
      for (
        let n = schedule.occurrencesCreated;
        n < schedule.occurrencesCreated + 60;
        n++
      ) {
        const date = occurrenceDate(
          schedule.startDate,
          schedule.frequency,
          schedule.interval,
          n,
        );
        if (date > until || (schedule.endDate && date > schedule.endDate))
          break;
        occurrences.push({
          recurringId: schedule.id,
          date,
          name: schedule.name,
          amount: schedule.amount,
          currency: schedule.currency,
          moneyPocketName: schedule.moneyPocket.name,
          category: schedule.category,
        });
      }
    }
    return occurrences.sort((a, b) => a.date.localeCompare(b.date));
  }
}
