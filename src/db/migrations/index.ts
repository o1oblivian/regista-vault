import { MIGRATION_V1 } from './v1';
import { MIGRATION_V2 } from './v2';
import { MIGRATION_V3 } from './v3';
import { MIGRATION_V4 } from './v4';
import { MIGRATION_V5 } from './v5';
import { MIGRATION_V6 } from './v6';
import { MIGRATION_V7 } from './v7';
import { MIGRATION_V8 } from './v8';
import { MIGRATION_V9 } from './v9';
import { MIGRATION_V10 } from './v10';
import { MIGRATION_V11 } from './v11';
import { MIGRATION_V12 } from './v12';
import { MIGRATION_V13 } from './v13';
import { MIGRATION_V14 } from './v14';
import { MIGRATION_V15 } from './v15';
import { MIGRATION_V16 } from './v16';
import { MIGRATION_V17 } from './v17';
import { MIGRATION_V18 } from './v18';
import { MIGRATION_V19 } from './v19';
import { MIGRATION_V20 } from './v20';
import { MIGRATION_V21 } from './v21';
import { MIGRATION_V22 } from './v22';
import { MIGRATION_V23 } from './v23';
import { MIGRATION_V24 } from './v24';
import { MIGRATION_V25 } from './v25';
import { MIGRATION_V26 } from './v26';
import { MIGRATION_V27 } from './v27';
import { MIGRATION_V28 } from './v28';
import { MIGRATION_V29 } from './v29';
import { MIGRATION_V30 } from './v30';
import { MIGRATION_V31 } from './v31';
import { MIGRATION_V32 } from './v32';
import { MIGRATION_V33 } from './v33';
import { MIGRATION_V34 } from './v34';
import { MIGRATION_V35 } from './v35';

/**
 * Ordered migrations. Index 0 upgrades user_version 0 -> 1, and so on.
 * Never edit a shipped migration; append a new one instead.
 */
export const MIGRATIONS: readonly string[] = [
  MIGRATION_V1,
  MIGRATION_V2,
  MIGRATION_V3,
  MIGRATION_V4,
  MIGRATION_V5,
  MIGRATION_V6,
  MIGRATION_V7,
  MIGRATION_V8,
  MIGRATION_V9,
  MIGRATION_V10,
  MIGRATION_V11,
  MIGRATION_V12,
  MIGRATION_V13,
  MIGRATION_V14,
  MIGRATION_V15,
  MIGRATION_V16,
  MIGRATION_V17,
  MIGRATION_V18,
  MIGRATION_V19,
  MIGRATION_V20,
  MIGRATION_V21,
  MIGRATION_V22,
  MIGRATION_V23,
  MIGRATION_V24,
  MIGRATION_V25,
  MIGRATION_V26,
  MIGRATION_V27,
  MIGRATION_V28,
  MIGRATION_V29,
  MIGRATION_V30,
  MIGRATION_V31,
  MIGRATION_V32,
  MIGRATION_V33,
  MIGRATION_V34,
  MIGRATION_V35,
];

export const DATABASE_VERSION = MIGRATIONS.length;
