import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import type { Ambiente } from '../config/ambiente.esquema';
import { PrismaClient } from './gerado/client';

/** Cliente Prisma da API (driver adapter `pg`). Só a infraestrutura o usa (ADR-003). */
@Injectable()
export class PrismaServico extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService<Ambiente, true>) {
    super({
      adapter: new PrismaPg({ connectionString: config.get('BANCO_URL', { infer: true }) }),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
