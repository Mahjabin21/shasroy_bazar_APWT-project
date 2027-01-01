import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';

import { databaseSsl } from '../common/deploy-settings.js';

// Used only by the migration commands in package.json (the app itself connects in app.module.ts)
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  ssl: databaseSsl(),
  entities: ['dist/**/*.entity.js'],
  migrations: ['dist/database/migrations/*.js'],
  synchronize: false,
});
