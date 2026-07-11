import { Database } from "@nozbe/watermelondb";
import { adapter } from "./adapter";

import Reward from "./models/Reward";
import RewardRedemption from "./models/RewardRedemption";
import Session from "./models/Session";

const database = new Database({
  adapter,
  modelClasses: [Reward, Session, RewardRedemption],
});

export default database;

