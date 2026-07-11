// db/models/RewardRedemption.ts
import { Model } from "@nozbe/watermelondb";
import {
  date,
  field,
  readonly,
  relation,
} from "@nozbe/watermelondb/decorators";
import Reward from "./Reward";

export default class RewardRedemption extends Model {
  static table = "reward_redemptions";

  static associations = {
    rewards: { type: "belongs_to", key: "reward_id" },
  } as const;

  @field("cost") cost!: number;

  @relation("rewards", "reward_id") reward!: Reward;

  @readonly @date("created_at") createdAt!: Date;
}
