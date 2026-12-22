import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'

const time = (name: string) => timestamp(name, { withTimezone: true })

// Tables that Better Auth needs. Its documentation defines the columns.

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull(),
  image: text('image'),
  isAnonymous: boolean('is_anonymous'),
  createdAt: time('created_at').notNull(),
  updatedAt: time('updated_at').notNull(),
})

const userId = () => text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' })

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  userId: userId(),
  expiresAt: time('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: time('created_at').notNull(),
  updatedAt: time('updated_at').notNull(),
}, (table) => [index().on(table.userId)])

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: userId(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: time('access_token_expires_at'),
  refreshTokenExpiresAt: time('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: time('created_at').notNull(),
  updatedAt: time('updated_at').notNull(),
}, (table) => [index().on(table.userId)])

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: time('expires_at').notNull(),
  createdAt: time('created_at').notNull(),
  updatedAt: time('updated_at').notNull(),
}, (table) => [index().on(table.identifier)])

// Our own tables.

export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  currentRevision: integer('current_revision').notNull(),
  savedAt: time('saved_at').notNull().defaultNow(),
}, (table) => [index().on(table.ownerId, table.savedAt)])

/** Revisions are only ever added. */
export const revisions = pgTable('revisions', {
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  number: integer('number').notNull(),
  circuit: jsonb('circuit').notNull(),
  placement: jsonb('placement').notNull(),
  restoredFrom: integer('restored_from'),
  savedAt: time('saved_at').notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.projectId, table.number] })])

/** The conversation with the AI that belongs to a project, in order. */
export const chatMessages = pgTable('chat_messages', {
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  role: text('role', { enum: ['user', 'assistant'] }).notNull(),
  text: text('text').notNull(),
}, (table) => [primaryKey({ columns: [table.projectId, table.position] })])

/** Requests to the AI, for limits and spending. `cost` is what was reserved until `finishedAt` is set. */
export const aiRequests = pgTable('ai_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  // Deleting an account must not free its spending.
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  /** A keyed hash, removed after 7 days. */
  address: text('address'),
  cost: integer('cost').notNull(),
  startedAt: time('started_at').notNull().defaultNow(),
  finishedAt: time('finished_at'),
}, (table) => [index().on(table.startedAt)])

/** One row for each guest account made, to limit how many an address can make. Kept for 7 days. */
export const newGuests = pgTable('new_guests', {
  id: uuid('id').primaryKey().defaultRandom(),
  address: text('address').notNull(),
  createdAt: time('created_at').notNull().defaultNow(),
}, (table) => [index().on(table.address, table.createdAt)])
