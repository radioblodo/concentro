import { appSchema, tableSchema } from "@nozbe/watermelondb";

export default appSchema({
  version: 2,
  tables: [
    tableSchema({
      name: "sessions",
      columns: [
        { name: "duration_minutes", type: "number" },
        { name: "points_earned", type: "number" },
        { name: "created_at", type: "number" },
      ],
    }),
    tableSchema({
      name: "rewards",
      columns: [
        { name: "name", type: "string" },
        { name: "cost", type: "number" },
        { name: "icon", type: "string" },
        { name: "is_purchased", type: "boolean" },
      ],
    }),
    tableSchema({
      name: "reward_redemptions",
      columns: [
        { name: "reward_id", type: "string", isIndexed: true },
        { name: "cost", type: "number" },
        { name: "created_at", type: "number" },
      ],
    }),
  ],
});
