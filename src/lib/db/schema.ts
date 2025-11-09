import { sql } from 'drizzle-orm'
import { sqliteTable, text, integer, primaryKey } from 'drizzle-orm/sqlite-core'
import type { AdapterAccountType } from 'next-auth/adapters'

// ============== Auth Tables (NextAuth.js) ==============

export const users = sqliteTable('user', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text('name'),
  email: text('email').unique().notNull(),
  emailVerified: integer('emailVerified', { mode: 'timestamp_ms' }),
  image: text('image'),
  password: text('password'),
  createdAt: integer('createdAt', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const accounts = sqliteTable(
  'account',
  {
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').$type<AdapterAccountType>().notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('providerAccountId').notNull(),
    refresh_token: text('refresh_token'),
    access_token: text('access_token'),
    expires_at: integer('expires_at'),
    token_type: text('token_type'),
    scope: text('scope'),
    id_token: text('id_token'),
    session_state: text('session_state'),
  },
  (account) => ({
    compoundKey: primaryKey({
      columns: [account.provider, account.providerAccountId],
    }),
  })
)

export const sessions = sqliteTable('session', {
  sessionToken: text('sessionToken').primaryKey(),
  userId: text('userId')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expires: integer('expires', { mode: 'timestamp_ms' }).notNull(),
})

export const verificationTokens = sqliteTable(
  'verificationToken',
  {
    identifier: text('identifier').notNull(),
    token: text('token').notNull(),
    expires: integer('expires', { mode: 'timestamp_ms' }).notNull(),
  },
  (verificationToken) => ({
    compositePk: primaryKey({
      columns: [verificationToken.identifier, verificationToken.token],
    }),
  })
)

export const authenticators = sqliteTable(
  'authenticator',
  {
    credentialID: text('credentialID').notNull().unique(),
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    providerAccountId: text('providerAccountId').notNull(),
    credentialPublicKey: text('credentialPublicKey').notNull(),
    counter: integer('counter').notNull(),
    credentialDeviceType: text('credentialDeviceType').notNull(),
    credentialBackedUp: integer('credentialBackedUp', {
      mode: 'boolean',
    }).notNull(),
    transports: text('transports'),
  },
  (authenticator) => ({
    compositePK: primaryKey({
      columns: [authenticator.userId, authenticator.credentialID],
    }),
  })
)

// ============== App Tables ==============

export const groups = sqliteTable('groups', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text('name').notNull(),
  description: text('description'),
  ownerId: text('ownerId')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: integer('createdAt', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const groupMembers = sqliteTable('group_members', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  groupId: text('groupId')
    .notNull()
    .references(() => groups.id, { onDelete: 'cascade' }),
  userId: text('userId')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['owner', 'admin', 'member'] })
    .notNull()
    .default('member'),
  joinedAt: integer('joinedAt', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const players = sqliteTable('players', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  groupId: text('groupId')
    .notNull()
    .references(() => groups.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  avatar: text('avatar'),
  isGuest: integer('isGuest', { mode: 'boolean' }).notNull().default(false),
  userId: text('userId').references(() => users.id, { onDelete: 'set null' }),
  color: text('color'),
  createdAt: integer('createdAt', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const seasons = sqliteTable('seasons', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  groupId: text('groupId')
    .notNull()
    .references(() => groups.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  startDate: integer('startDate', { mode: 'timestamp' }).notNull(),
  endDate: integer('endDate', { mode: 'timestamp' }),
  isActive: integer('isActive', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('createdAt', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const games = sqliteTable('games', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  groupId: text('groupId')
    .notNull()
    .references(() => groups.id, { onDelete: 'cascade' }),
  seasonId: text('seasonId').references(() => seasons.id, {
    onDelete: 'set null',
  }),
  date: integer('date', { mode: 'timestamp' }).notNull(),
  duration: integer('duration'), // in minutes
  expansions: text('expansions'), // JSON array
  notes: text('notes'),
  photoUrl: text('photoUrl'),
  createdById: text('createdById')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: integer('createdAt', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const gameParticipants = sqliteTable('game_participants', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  gameId: text('gameId')
    .notNull()
    .references(() => games.id, { onDelete: 'cascade' }),
  playerId: text('playerId')
    .notNull()
    .references(() => players.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(), // 1st, 2nd, 3rd, etc.
  victoryPoints: integer('victoryPoints').notNull(),
  longestRoad: integer('longestRoad', { mode: 'boolean' })
    .notNull()
    .default(false),
  largestArmy: integer('largestArmy', { mode: 'boolean' })
    .notNull()
    .default(false),
  cities: integer('cities').notNull().default(0),
  settlements: integer('settlements').notNull().default(0),
  devCards: integer('devCards').notNull().default(0),
})

export const eloRatings = sqliteTable('elo_ratings', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  playerId: text('playerId')
    .notNull()
    .references(() => players.id, { onDelete: 'cascade' }),
  gameId: text('gameId')
    .notNull()
    .references(() => games.id, { onDelete: 'cascade' }),
  ratingBefore: integer('ratingBefore').notNull(),
  ratingAfter: integer('ratingAfter').notNull(),
  change: integer('change').notNull(),
  createdAt: integer('createdAt', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const playerStats = sqliteTable('player_stats', {
  playerId: text('playerId')
    .primaryKey()
    .references(() => players.id, { onDelete: 'cascade' }),
  totalGames: integer('totalGames').notNull().default(0),
  wins: integer('wins').notNull().default(0),
  secondPlace: integer('secondPlace').notNull().default(0),
  thirdPlace: integer('thirdPlace').notNull().default(0),
  totalVictoryPoints: integer('totalVictoryPoints').notNull().default(0),
  longestRoadCount: integer('longestRoadCount').notNull().default(0),
  largestArmyCount: integer('largestArmyCount').notNull().default(0),
  currentElo: integer('currentElo').notNull().default(1200),
  peakElo: integer('peakElo').notNull().default(1200),
  updatedAt: integer('updatedAt', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

// ============== Types ==============

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert

export type Group = typeof groups.$inferSelect
export type NewGroup = typeof groups.$inferInsert

export type GroupMember = typeof groupMembers.$inferSelect
export type NewGroupMember = typeof groupMembers.$inferInsert

export type Player = typeof players.$inferSelect
export type NewPlayer = typeof players.$inferInsert

export type Season = typeof seasons.$inferSelect
export type NewSeason = typeof seasons.$inferInsert

export type Game = typeof games.$inferSelect
export type NewGame = typeof games.$inferInsert

export type GameParticipant = typeof gameParticipants.$inferSelect
export type NewGameParticipant = typeof gameParticipants.$inferInsert

export type EloRating = typeof eloRatings.$inferSelect
export type NewEloRating = typeof eloRatings.$inferInsert

export type PlayerStats = typeof playerStats.$inferSelect
export type NewPlayerStats = typeof playerStats.$inferInsert
