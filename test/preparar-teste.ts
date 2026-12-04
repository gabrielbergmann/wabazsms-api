// Carregado antes de cada arquivo de teste (setupFiles do Jest).
import 'reflect-metadata';

process.env['NODE_ENV'] = 'test';
process.env['LOG_NIVEL'] ??= 'silent';
