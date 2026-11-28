// Entry point for the TypeORM CLI (see the migration:* scripts in package.json)
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildTypeOrmOptions } from './typeorm.config';

export default new DataSource(buildTypeOrmOptions());
