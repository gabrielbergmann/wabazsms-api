import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';

/** Cliente supertest sobre a instância Express (não precisa de `listen`). */
export function http(app: NestExpressApplication): ReturnType<typeof request> {
  return request(app.getHttpAdapter().getInstance());
}
