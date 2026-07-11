import { Model } from "@nozbe/watermelondb";
import { date, field, readonly } from "@nozbe/watermelondb/decorators";

export default class Session extends Model {
  static table = "sessions";

  @field("duration_minutes") durationMinutes!: number;
  @field("points_earned") pointsEarned!: number;
  @readonly @date("created_at") createdAt!: Date;
}
