import { Model } from "@nozbe/watermelondb";
import { field } from "@nozbe/watermelondb/decorators";

export default class Reward extends Model {
  static table = "rewards";

  @field("name") name!: string;
  @field("cost") cost!: number;
  @field("icon") icon!: string;
  @field("is_purchased") isPurchased!: boolean;

  async markPurchased() {
    await this.update((reward) => {
      reward.isPurchased = true;
    });
  }
}
