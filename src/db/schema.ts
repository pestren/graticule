/**
 * Graticule database schema. Source of truth for tables; see docs/DATA_MODEL.md for the reasons.
 * IDs are UUIDv7 made in the app (lib/ids.ts), so they sort by time.
 * Rules the database must enforce itself (limits, "source before ready", karma once) live in CHECKs here
 * and in the hand-written SQL migration drizzle/0001_rules.sql.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  jsonb,
  vector,
  bit,
} from "drizzle-orm/pg-core";
import { bytea, citext, daterange, geographyPolygon, tsvector } from "./types";

const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const MAP_TYPES = [
  "historic",
  "orbit",
  "planet",
  "ai_assisted",
  "artisanal",
  "3d",
  "professional",
  "state",
  "illustration",
  "farm",
  "animal",
  "niche",
] as const;
export type MapType = (typeof MAP_TYPES)[number];

/* ---------- People ---------- */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey(),
    clerkUserId: text("clerk_user_id").notNull().unique(),
    handle: citext("handle").unique(), // null until sign-up step 3 is done
    handleFold: text("handle_fold").unique(), // look-alike key (lib/handles.ts foldHandle): blocks "rnapfolk" vs "mapfolk"
    handleChangedAt: timestamp("handle_changed_at", { withTimezone: true }),
    displayName: text("display_name"),
    bio: text("bio"),
    linkUrl: text("link_url"),
    avatarKey: text("avatar_key"),
    avatarUrl: text("avatar_url"), // from Google/Clerk until someone uploads their own (avatar_key)
    email: text("email"), // primary verified email, copied from Clerk; never shown publicly
    karma: integer("karma").notNull().default(0), // cached sum of karma_events
    level: text("level").notNull().default("explorer"),
    interests: text("interests")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    aiPref: text("ai_pref").notNull().default("blur"),
    showLevel: boolean("show_level").notNull().default(true),
    invitedBy: uuid("invited_by"),
    onboardingStep: smallint("onboarding_step").notNull().default(1), // 1 sign-in … 5 AI setting, 6 done
    status: text("status").notNull().default("active"),
    role: text("role").notNull().default("member"), // member | moderator | admin
    canPost: boolean("can_post").notNull().default(false), // joined with a poster invite: may post before reaching 100 karma
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    check("users_bio_len", sql`char_length(${t.bio}) <= 160`),
    check("users_interests_max3", sql`cardinality(${t.interests}) <= 3`),
    check("users_ai_pref", sql`${t.aiPref} in ('show','blur','hide')`),
    check(
      "users_level",
      sql`${t.level} in ('explorer','contributor','cartographer','curator','steward')`,
    ),
    check("users_status", sql`${t.status} in ('active','limited','suspended','deleted')`),
    check("users_role", sql`${t.role} in ('member','moderator','admin')`),
    check(
      "users_handle_shape",
      sql`${t.handle} is null or ${t.handle} ~ '^[a-z][a-z0-9._]{2,19}$'`,
    ),
  ],
);

export const reservedHandles = pgTable("reserved_handles", {
  handle: citext("handle").primaryKey(),
  reason: text("reason").notNull(), // brand | staff | offensive | short | held | released (old handle held 30 days)
  heldUntil: timestamp("held_until", { withTimezone: true }), // null = forever
});

/* ---------- Invites ---------- */

export const invites = pgTable(
  "invites",
  {
    id: uuid("id").primaryKey(),
    inviterId: uuid("inviter_id")
      .notNull()
      .references(() => users.id),
    codeHash: bytea("code_hash").notNull().unique(), // HMAC-SHA256(secret, code); the code itself is never stored
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedBy: uuid("used_by").references(() => users.id),
    usedAt: timestamp("used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    canPost: boolean("can_post").notNull().default(false), // poster invite (admins only): the new member may post right away
    createdAt: created(),
  },
  (t) => [index("invites_inviter_created").on(t.inviterId, t.createdAt)],
);

/* ---------- Maps ---------- */

export const maps = pgTable(
  "maps",
  {
    id: uuid("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id),
    status: text("status").notNull().default("pending"),
    statusReason: text("status_reason"),
    kind: text("kind").notNull(), // image | geotiff | geojson | link
    type: text("type").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    linkUrl: text("link_url"),
    originalKey: text("original_key"),
    mediaKey: text("media_key"), // re-encoded public image
    width: integer("width"),
    height: integer("height"),
    bytes: bigint("bytes", { mode: "number" }),
    mime: text("mime"),
    bbox: geographyPolygon("bbox"),
    mapDate: daterange("map_date"),
    phash: bit("phash", { dimensions: 64 }),
    embedding: vector("embedding", { dimensions: 512 }),
    aiLabel: text("ai_label").notNull().default("none"),
    // Up to 3 topic slugs from src/lib/topics.ts (what the map is about, next to its type)
    topics: text("topics")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    searchDoc: tsvector("search_doc"),
    saveCount: integer("save_count").notNull().default(0),
    likeCount: integer("like_count").notNull().default(0),
    commentCount: integer("comment_count").notNull().default(0),
    duplicateOf: uuid("duplicate_of"),
    createdAt: created(),
    updatedAt: updated(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    check(
      "maps_status",
      sql`${t.status} in ('pending','processing','ready','in_review','rejected','deleted')`,
    ),
    check("maps_kind", sql`${t.kind} in ('image','geotiff','geojson','link')`),
    check("maps_type", sql.raw(`type in (${MAP_TYPES.map((m) => `'${m}'`).join(",")})`)),
    check("maps_title_len", sql`char_length(${t.title}) between 1 and 80`),
    check("maps_description_len", sql`char_length(${t.description}) <= 500`),
    check(
      "maps_description_one_link",
      sql`coalesce(array_length(regexp_split_to_array(${t.description}, 'https?://'), 1), 1) <= 2`,
    ),
    check("maps_ai_label", sql`${t.aiLabel} in ('none','assisted')`),
    check("maps_topics_max3", sql`cardinality(${t.topics}) <= 3`),
    index("maps_owner_created").on(t.ownerId, t.createdAt.desc().nullsFirst()),
    // Explore pages by (created_at, id) newest first, so the index carries both (keyset paging)
    index("maps_type_created_ready")
      .on(t.type, t.createdAt.desc().nullsFirst(), t.id.desc().nullsFirst())
      .where(sql`${t.status} = 'ready' and ${t.deletedAt} is null`),
    index("maps_created_ready")
      .on(t.createdAt.desc().nullsFirst(), t.id.desc().nullsFirst())
      .where(sql`${t.status} = 'ready' and ${t.deletedAt} is null`),
    index("maps_search").using("gin", t.searchDoc),
    index("maps_topics").using("gin", t.topics),
    index("maps_title_trgm").using("gin", sql`${t.title} gin_trgm_ops`),
    index("maps_embedding").using("hnsw", t.embedding.op("vector_cosine_ops")),
    index("maps_bbox").using("gist", t.bbox),
  ],
);

export const mapSources = pgTable(
  "map_sources",
  {
    mapId: uuid("map_id")
      .primaryKey()
      .references(() => maps.id, { onDelete: "cascade" }),
    origin: text("origin").notNull(), // found | made
    sourceUrl: text("source_url"),
    maker: text("maker"),
    license: text("license").notNull(),
    dataUsed: text("data_used"),
    rightsAttestedAt: timestamp("rights_attested_at", { withTimezone: true }),
    confirmedBy: uuid("confirmed_by").references(() => users.id),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  },
  (t) => [
    check("map_sources_origin", sql`${t.origin} in ('found','made')`),
    check(
      "map_sources_license",
      sql`${t.license} in ('public_domain','cc_by','cc_by_nc','all_rights','unknown')`,
    ),
    check(
      "map_sources_found_needs_link",
      sql`${t.origin} <> 'found' or (${t.sourceUrl} is not null and ${t.maker} is not null)`,
    ),
    check(
      "map_sources_made_needs_attest",
      sql`${t.origin} <> 'made' or ${t.rightsAttestedAt} is not null`,
    ),
  ],
);

/* ---------- Collections and saves ---------- */

export const collections = pgTable(
  "collections",
  {
    id: uuid("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id),
    name: text("name").notNull(),
    description: text("description"),
    visibility: text("visibility").notNull().default("public"),
    isProfile: boolean("is_profile").notNull().default(false), // the default "Profile" collection
    itemCount: integer("item_count").notNull().default(0),
    followerCount: integer("follower_count").notNull().default(0),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    check("collections_visibility", sql`${t.visibility} in ('public','private')`),
    check("collections_name_len", sql`char_length(${t.name}) between 1 and 60`),
    index("collections_owner").on(t.ownerId, t.createdAt.desc().nullsFirst()),
    uniqueIndex("collections_one_profile")
      .on(t.ownerId)
      .where(sql`${t.isProfile}`),
  ],
);

export const collectionMembers = pgTable(
  "collection_members",
  {
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    role: text("role").notNull().default("editor"),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.userId] })],
);

export const saves = pgTable(
  "saves",
  {
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    mapId: uuid("map_id")
      .notNull()
      .references(() => maps.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.collectionId, t.mapId] }),
    index("saves_map_created").on(t.mapId, t.createdAt.desc().nullsFirst()),
    index("saves_user_created").on(t.userId, t.createdAt.desc().nullsFirst()),
  ],
);

/* ---------- Social ---------- */

export const follows = pgTable(
  "follows",
  {
    followerId: uuid("follower_id")
      .notNull()
      .references(() => users.id),
    followeeId: uuid("followee_id")
      .notNull()
      .references(() => users.id),
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.followerId, t.followeeId] }),
    index("follows_followee").on(t.followeeId),
    check("follows_not_self", sql`${t.followerId} <> ${t.followeeId}`),
  ],
);

export const activity = pgTable(
  "activity",
  {
    id: uuid("id").primaryKey(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    verb: text("verb").notNull(), // posted | saved | created_collection
    mapId: uuid("map_id").references(() => maps.id, { onDelete: "cascade" }),
    collectionId: uuid("collection_id").references(() => collections.id, { onDelete: "cascade" }),
    createdAt: created(),
  },
  (t) => [index("activity_actor_created").on(t.actorId, t.createdAt.desc().nullsFirst())],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    kind: text("kind").notNull(), // followed | followed_back | saved_your_map | report_outcome | invite_joined | map_removed
    actorId: uuid("actor_id").references(() => users.id),
    mapId: uuid("map_id"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [index("notifications_user_created").on(t.userId, t.createdAt.desc().nullsFirst())],
);

export const likes = pgTable(
  "likes",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    mapId: uuid("map_id")
      .notNull()
      .references(() => maps.id, { onDelete: "cascade" }),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.mapId] })],
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").primaryKey(),
    mapId: uuid("map_id")
      .notNull()
      .references(() => maps.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id),
    parentId: uuid("parent_id"),
    body: text("body").notNull(),
    status: text("status").notNull().default("visible"),
    score: integer("score").notNull().default(0),
    createdAt: created(),
  },
  (t) => [
    check("comments_body_len", sql`char_length(${t.body}) between 1 and 1000`),
    check("comments_status", sql`${t.status} in ('visible','hidden','deleted')`),
    index("comments_map_created").on(t.mapId, t.createdAt),
  ],
);

/* ---------- Karma: append-only ledger ---------- */

/** One upvote per person per comment (F3). comments.score is the cached count. */
export const commentVotes = pgTable(
  "comment_votes",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    commentId: uuid("comment_id")
      .notNull()
      .references(() => comments.id, { onDelete: "cascade" }),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.commentId] })],
);

/** Following a collection: one row per person per collection; collections.followerCount caches it. */
export const collectionFollows = pgTable(
  "collection_follows",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.collectionId] }),
    index("collection_follows_collection").on(t.collectionId),
  ],
);

export const karmaEvents = pgTable(
  "karma_events",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    delta: integer("delta").notNull(),
    reason: text("reason").notNull(),
    refType: text("ref_type").notNull().default(""),
    refId: uuid("ref_id"),
    day: date("day").notNull().defaultNow(),
    createdAt: created(),
  },
  (t) => [
    check(
      "karma_reason",
      sql`${t.reason} in ('comment_upvote','collection_follow','source_confirmed','daily_streak','mod_adjust','seed')`,
    ),
    uniqueIndex("karma_once").on(t.userId, t.reason, t.refType, t.refId),
    index("karma_user_day").on(t.userId, t.day),
  ],
);

/* ---------- Trust and safety ---------- */

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id),
    targetType: text("target_type").notNull(), // map | comment | user | collection
    targetId: uuid("target_id").notNull(),
    reason: text("reason").notNull(),
    note: text("note"),
    status: text("status").notNull().default("open"),
    handledBy: uuid("handled_by").references(() => users.id),
    handledAt: timestamp("handled_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [
    check(
      "reports_reason",
      sql`${t.reason} in ('copyright','source','ai','fake','privacy','sensitive','spam','hate','adult','other')`,
    ),
    check("reports_status", sql`${t.status} in ('open','actioned','dismissed')`),
    uniqueIndex("reports_once").on(t.reporterId, t.targetType, t.targetId),
    index("reports_open")
      .on(t.createdAt)
      .where(sql`${t.status} = 'open'`),
  ],
);

export const takedowns = pgTable("takedowns", {
  id: uuid("id").primaryKey(),
  mapId: uuid("map_id").references(() => maps.id),
  claimantName: text("claimant_name").notNull(),
  claimantEmail: text("claimant_email").notNull(),
  workUrl: text("work_url").notNull(),
  statement: text("statement").notNull(),
  signature: text("signature").notNull(),
  status: text("status").notNull().default("open"),
  createdAt: created(),
});

export const modActions = pgTable("mod_actions", {
  id: uuid("id").primaryKey(),
  moderatorId: uuid("moderator_id")
    .notNull()
    .references(() => users.id),
  action: text("action").notNull(),
  targetType: text("target_type").notNull(),
  targetId: uuid("target_id").notNull(),
  reason: text("reason"),
  createdAt: created(),
});

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey(),
    actorId: uuid("actor_id"),
    action: text("action").notNull(),
    ipHash: text("ip_hash"),
    userAgentHash: text("user_agent_hash"),
    meta: jsonb("meta"),
    createdAt: created(),
  },
  (t) => [index("audit_actor_created").on(t.actorId, t.createdAt.desc().nullsFirst())],
);

/* ---------- What a cache server would hold (no Redis, DECISIONS D-22) ---------- */

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    bucket: timestamp("bucket", { withTimezone: true }).notNull(),
    hits: integer("hits").notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.key, t.bucket] })],
);

export const feedCandidates = pgTable("feed_candidates", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  mapIds: uuid("map_ids").array().notNull(),
  builtAt: timestamp("built_at", { withTimezone: true }).notNull().defaultNow(),
});

export const searchCounts = pgTable(
  "search_counts",
  {
    term: text("term").notNull(),
    hour: timestamp("hour", { withTimezone: true }).notNull(),
    n: integer("n").notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.term, t.hour] })],
);

/** Who searched what, by hour, so a term trends only when several different people search it. */
export const searchPeople = pgTable(
  "search_people",
  {
    term: text("term").notNull(),
    hour: timestamp("hour", { withTimezone: true }).notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.term, t.hour, t.userId] }),
    index("search_people_hour").on(t.hour),
  ],
);

/* ---------- File store used when R2 isn't configured (small files only) ---------- */

export const mediaObjects = pgTable("media_objects", {
  key: text("key").primaryKey(),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  bytes: integer("bytes").notNull(),
  createdAt: created(),
});

/* ---------- Webhook idempotency ---------- */

export const webhookEvents = pgTable(
  "webhook_events",
  {
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.eventId] })],
);
